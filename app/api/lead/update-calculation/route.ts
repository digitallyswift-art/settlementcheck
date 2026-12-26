import { INTRODUCTIONS_OPEN, introductionsClosedResponse } from '@/lib/introductions'
import { NextRequest, NextResponse } from 'next/server'
import { addCalcInputsToParams, calcInputsChanged, getEmailFigures, getLeadFigures, parseCalcInputs } from '@/lib/leads/calc-inputs'
import { supabase } from '@/lib/supabase'
import { resend } from '@/lib/resend'
import { rateLimitRequest, getRateLimitHeaders } from '@/lib/security/rate-limiter'
import { verifyLeadRevisitToken, generateLeadRevisitToken } from '@/lib/security/otp-tokens'
import { evaluateSraLeadTriage } from '@/lib/leads/triage-contract'
import {
  sendSolicitorDossierEmail,
  buildEmployeeCalculationUpdatedEmail,
} from '@/lib/leads/lead-ingestion-service'
import { buildTrackedUrl } from '@/lib/utm'

const ALLOWED_VERDICTS = new Set([
  'BELOW_MINIMUM',
  'BELOW_TYPICAL',
  'WITHIN_RANGE',
  'ABOVE_TYPICAL',
  'unknown',
])

const MAX_RECALC_UPDATES_PER_LEAD = 5

export async function GET(req: NextRequest) {
  if (!INTRODUCTIONS_OPEN) return introductionsClosedResponse()
  try {
    const rateCheck = rateLimitRequest(req, {
      endpoint: 'lead-revisit-get',
      limit: 30,
      windowMs: 60 * 60 * 1000,
    })
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { valid: false, error: 'Too many requests' },
        { status: 429, headers: getRateLimitHeaders(30, rateCheck.remaining, rateCheck.resetMs) }
      )
    }

    const { searchParams } = new URL(req.url)
    const lid = (searchParams.get('lid') || '').trim()
    const ltok = (searchParams.get('ltok') || '').trim()

    const verified = verifyLeadRevisitToken(ltok, lid)
    if (!verified) {
      return NextResponse.json({ valid: false }, { status: 401 })
    }

    const { data: lead, error } = await supabase
      .from('leads')
      .select('id, first_name, salary, offer_amount, months_service, verdict, benchmark_data')
      .eq('id', verified.leadId)
      .eq('email', verified.email)
      .maybeSingle()

    if (error || !lead) {
      return NextResponse.json({ valid: false }, { status: 404 })
    }

    const totalMonths = Number(lead.months_service ?? 0)
    return NextResponse.json({
      valid: true,
      firstName: lead.first_name || '',
      saved: {
        salary: Number(lead.salary ?? 0),
        offer: Number(lead.offer_amount ?? 0),
        yearsNum: Math.floor(totalMonths / 12),
        monthsNum: totalMonths % 12,
        verdict: lead.verdict || 'unknown',
        calcInputs: parseCalcInputs(lead.benchmark_data?.calc_inputs),
      },
    })
  } catch {
    return NextResponse.json({ valid: false }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  if (!INTRODUCTIONS_OPEN) return introductionsClosedResponse()
  try {
    const rateCheck = rateLimitRequest(req, {
      endpoint: 'lead-revisit-post',
      limit: 5,
      windowMs: 60 * 60 * 1000,
    })
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { success: false, error: 'Too many calculation updates. Please try again later.' },
        { status: 429, headers: getRateLimitHeaders(5, rateCheck.remaining, rateCheck.resetMs) }
      )
    }

    const body = await req.json()
    const lid = typeof body.lid === 'string' ? body.lid.trim() : ''
    const ltok = typeof body.ltok === 'string' ? body.ltok.trim() : ''

    const verified = verifyLeadRevisitToken(ltok, lid)
    if (!verified) {
      return NextResponse.json(
        { success: false, error: 'Invalid or expired update link. Please submit the form again.' },
        { status: 401 }
      )
    }

    const salary = Number(body.salary)
    const offer = Number(body.offer)
    const yearsNum = Math.max(0, Math.min(60, Math.floor(Number(body.yearsNum) || 0)))
    const monthsNum = Math.max(0, Math.min(11, Math.floor(Number(body.monthsNum) || 0)))
    const totalMonths = yearsNum * 12 + monthsNum
    const verdict = typeof body.verdict === 'string' && ALLOWED_VERDICTS.has(body.verdict)
      ? body.verdict
      : 'unknown'
    const disputeReason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 64) : null
    const hasDiscrimination = Boolean(body.discrimination === 'yes' || body.hasDiscrimination === true)

    if (!Number.isFinite(salary) || salary <= 0 || salary > 10_000_000) {
      return NextResponse.json({ success: false, error: 'Invalid salary figure.' }, { status: 400 })
    }
    if (!Number.isFinite(offer) || offer < 0 || offer > 50_000_000) {
      return NextResponse.json({ success: false, error: 'Invalid offer figure.' }, { status: 400 })
    }

    const { data: existing, error: fetchErr } = await supabase
      .from('leads')
      .select(
        'id, first_name, email, phone, contact_time, verdict, offer_amount, salary, months_service, postcode, postcode_region, benchmark_data'
      )
      .eq('id', verified.leadId)
      .eq('email', verified.email)
      .maybeSingle()

    if (fetchErr || !existing) {
      return NextResponse.json({ success: false, error: 'Matching enquiry not found.' }, { status: 404 })
    }

    const currentBenchmark =
      existing.benchmark_data && typeof existing.benchmark_data === 'object'
        ? existing.benchmark_data
        : {}

    const recalcCount = Number(currentBenchmark.recalc_count || 0)
    if (recalcCount >= MAX_RECALC_UPDATES_PER_LEAD) {
      return NextResponse.json(
        { success: false, error: 'Maximum calculation updates reached for this enquiry.' },
        { status: 429 }
      )
    }

    // Keep earlier answers for anything this update does not send
    const savedInputs = parseCalcInputs(currentBenchmark.calc_inputs)
    const sentInputs = parseCalcInputs({ ...(body.calcInputs && typeof body.calcInputs === 'object' ? body.calcInputs : {}), reason: body.reason, discrimination: body.discrimination })
    const calcInputs = parseCalcInputs({
      ...savedInputs,
      ...Object.fromEntries(Object.entries(sentInputs ?? {}).filter(([, v]) => v !== null)),
    })

    // No-op diff guard: never spam emails if nothing changed
    if (
      Number(existing.salary ?? 0) === salary &&
      Number(existing.offer_amount ?? 0) === offer &&
      Number(existing.months_service ?? 0) === totalMonths &&
      (existing.verdict || 'unknown') === verdict &&
      !calcInputsChanged(savedInputs, calcInputs)
    ) {
      return NextResponse.json(
        { success: false, error: 'No changes detected in your calculation figures.' },
        { status: 400 }
      )
    }

    // Carry forward the employment status and leaving date saved by /api/lead/enrich/
    const savedLimitation =
      currentBenchmark.limitation_check && typeof currentBenchmark.limitation_check === 'object'
        ? (currentBenchmark.limitation_check as { employment_status?: 'still_employed' | 'ended'; termination_date?: string })
        : null

    const triage = evaluateSraLeadTriage({
      ...(savedLimitation?.employment_status
        ? {
            isStillEmployed: savedLimitation.employment_status === 'still_employed',
            terminationDate: savedLimitation.termination_date ?? null,
          }
        : {}),
      firstName: existing.first_name || 'Employee',
      email: existing.email,
      phone: existing.phone || '',
      preferredContactTime: existing.contact_time || 'Morning',
      postcode: existing.postcode || undefined,
      postcodeRegion: existing.postcode_region || undefined,
      salary,
      monthsService: totalMonths,
      offerAmount: offer,
      verdict,
      disputeReason,
      hasDiscrimination,
      jurisdiction: calcInputs?.jurisdiction ?? 'GB',
    })

    const figures = getLeadFigures({
      salary,
      months_service: totalMonths,
      offer_amount: offer,
      discrimination: hasDiscrimination,
      benchmark_data: { calc_inputs: calcInputs },
    })
    const preFlightSummary = currentBenchmark.pre_flight_dossier
      ? {
          ...currentBenchmark.pre_flight_dossier,
          ...getEmailFigures(figures),
        }
      : null

    const snapshot = currentBenchmark.dossier_snapshot as
      | { displayName?: string; partnerCheck?: any }
      | undefined
    const displayName = snapshot?.displayName || existing.first_name || 'Employee'
    const partnerCheck = snapshot?.partnerCheck || { verified: false }
    const conflictCheck =
      currentBenchmark.conflict_check && typeof currentBenchmark.conflict_check === 'object'
        ? currentBenchmark.conflict_check
        : null

    const dossierEmailId =
      typeof currentBenchmark.dossier_email_id === 'string' ? currentBenchmark.dossier_email_id : null
    const dossierMessageId =
      typeof currentBenchmark.dossier_message_id === 'string' ? currentBenchmark.dossier_message_id : undefined
    const alreadyDispatched = Boolean(currentBenchmark.dossier_dispatched)

    let dispatchedNow = alreadyDispatched

    if (resend && !currentBenchmark.is_test) {
      let cancelledScheduled = false
      if (dossierEmailId && !alreadyDispatched) {
        try {
          const cancelRes = await resend.emails.cancel(dossierEmailId)
          if (!cancelRes?.error) cancelledScheduled = true
        } catch {
          cancelledScheduled = false
        }
      }

      if (cancelledScheduled || !dossierEmailId) {
        await sendSolicitorDossierEmail({
          leadId: existing.id,
          displayName,
          normalizedEmail: existing.email,
          rawPhone: existing.phone || '',
          safeContactTime: existing.contact_time || 'Morning',
          postcode: existing.postcode || null,
          postcodeRegion: existing.postcode_region || null,
          salaryNum: salary,
          offerNum: offer,
          monthsNum: totalMonths,
          triage,
          partnerCheck,
          conflictCheck,
          limitationCheck: savedLimitation,
          preFlightSummary,
          messageId: dossierMessageId,
          disputeReason,
          hasDiscrimination,
        })
        dispatchedNow = true
      } else {
        await sendSolicitorDossierEmail({
          leadId: existing.id,
          displayName,
          normalizedEmail: existing.email,
          rawPhone: existing.phone || '',
          safeContactTime: existing.contact_time || 'Morning',
          postcode: existing.postcode || null,
          postcodeRegion: existing.postcode_region || null,
          salaryNum: salary,
          offerNum: offer,
          monthsNum: totalMonths,
          triage,
          partnerCheck,
          conflictCheck,
          limitationCheck: savedLimitation,
          preFlightSummary,
          inReplyToMessageId: dossierMessageId,
          isUpdateReply: true,
          disputeReason,
          hasDiscrimination,
        })
        dispatchedNow = true
      }

      // Send employee confirmation of updated calculation
      const revisitParams = new URLSearchParams({
        salary: String(salary),
        yearsNum: String(yearsNum),
        monthsNum: String(monthsNum),
        offer: String(offer),
        lid: existing.id,
        ltok: generateLeadRevisitToken(existing.id, existing.email),
      })
      if (disputeReason) revisitParams.set('reason', disputeReason)
      if (hasDiscrimination) revisitParams.set('discrimination', 'yes')
      addCalcInputsToParams(revisitParams, calcInputs)

      const calculationUrl = buildTrackedUrl(
        `https://settlementcheck.co.uk/results/?${revisitParams.toString()}`,
        {
          utm_source: 'email',
          utm_medium: 'email',
          utm_campaign: 'employee_calc_updated',
          utm_content: 'primary_cta_revisit_calc',
        }
      )

      const empEmail = buildEmployeeCalculationUpdatedEmail({
        firstName: existing.first_name || displayName,
        salaryNum: salary,
        offerNum: offer,
        monthsNum: totalMonths,
        calculationUrl,
      })

      await resend.emails.send({
        from: 'SettlementCheck <team@settlementcheck.co.uk>',
        replyTo: 'team@settlementcheck.co.uk',
        to: existing.email,
        subject: empEmail.subject,
        text: empEmail.text,
        html: empEmail.html,
      })
    }

    const updatedBenchmark = {
      ...currentBenchmark,
      ...(calcInputs ? { calc_inputs: calcInputs } : {}),
      ...(preFlightSummary ? { pre_flight_dossier: preFlightSummary } : {}),
      dossier_dispatched: dispatchedNow,
      recalc_count: recalcCount + 1,
      last_recalc_at: new Date().toISOString(),
      dossier_snapshot: {
        displayName,
        triage,
        partnerCheck,
        disputeReason,
        hasDiscrimination,
      },
    }

    await supabase
      .from('leads')
      .update({
        salary,
        offer_amount: offer,
        months_service: totalMonths,
        verdict,
        benchmark_data: updatedBenchmark,
      })
      .eq('id', existing.id)
      .eq('email', existing.email)

    return NextResponse.json({
      success: true,
      updated: { salary, offer, yearsNum, monthsNum, verdict, calcInputs },
    })
  } catch (err) {
    console.error('Lead update-calculation error:', err)
    return NextResponse.json(
      { success: false, error: 'Could not update your calculation right now.' },
      { status: 500 }
    )
  }
}
