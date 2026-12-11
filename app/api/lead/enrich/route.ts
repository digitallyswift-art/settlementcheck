import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { resend } from '@/lib/resend';
import { rateLimitRequest, getRateLimitHeaders } from '@/lib/security/rate-limiter';
import { sendSolicitorDossierEmail } from '@/lib/leads/lead-ingestion-service';
import { evaluateSraLeadTriage } from '@/lib/leads/triage-contract';

const ALLOWED_DEADLINES = new Set([
  'within_48h',
  'this_week',
  'ten_plus_days',
  'no_deadline',
]);

async function handleEnrich(req: NextRequest) {
  try {
    const rateCheck = rateLimitRequest(req, {
      endpoint: 'lead-enrich',
      limit: 15,
      windowMs: 60 * 60 * 1000,
    });

    if (!rateCheck.allowed) {
      return NextResponse.json(
        { success: false, error: 'Too many requests. Please try again later.' },
        {
          status: 429,
          headers: getRateLimitHeaders(15, rateCheck.remaining, rateCheck.resetMs),
        }
      );
    }

    const body = await req.json();
    const leadId = typeof body.leadId === 'string' ? body.leadId.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const skipped = Boolean(body.skipped);
    const employerName =
      typeof body.employerName === 'string' ? body.employerName.trim().slice(0, 140) : '';
    const signingDeadline =
      typeof body.signingDeadline === 'string' && ALLOWED_DEADLINES.has(body.signingDeadline)
        ? body.signingDeadline
        : undefined;
    const hasDraftAgreement =
      typeof body.hasDraftAgreement === 'boolean' ? body.hasDraftAgreement : undefined;

    if (!email) {
      return NextResponse.json(
        { success: false, error: 'Email is required to match your enquiry.' },
        { status: 400 }
      );
    }

    if (!skipped && !employerName && !signingDeadline && hasDraftAgreement === undefined) {
      return NextResponse.json(
        { success: false, error: 'Please provide at least one optional detail to save.' },
        { status: 400 }
      );
    }

    const conflictPayload = skipped
      ? { skipped: true, provided_at: new Date().toISOString() }
      : {
          ...(employerName ? { employer_name: employerName } : {}),
          ...(signingDeadline ? { signing_deadline: signingDeadline } : {}),
          ...(hasDraftAgreement !== undefined ? { has_draft_agreement: hasDraftAgreement } : {}),
          purpose: 'sra_code_6_2_conflict_check',
          provided_at: new Date().toISOString(),
        };

    // Offline / dev fallback IDs succeed gracefully without DB mutation
    if (!leadId || leadId.startsWith('lead_offline_')) {
      return NextResponse.json({
        success: true,
        enriched: !skipped,
        skipped,
        conflictCheck: conflictPayload,
      });
    }

    // Require BOTH leadId AND matching email to prevent BOLA/ID enumeration
    const { data: existing, error: fetchErr } = await supabase
      .from('leads')
      .select(
        'id, first_name, email, phone, contact_time, verdict, offer_amount, salary, months_service, postcode, postcode_region, benchmark_data'
      )
      .eq('id', leadId)
      .eq('email', email)
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json(
        { success: false, error: 'Matching enquiry not found.' },
        { status: 404 }
      );
    }

    const currentBenchmark =
      existing.benchmark_data && typeof existing.benchmark_data === 'object'
        ? existing.benchmark_data
        : {};

    const dossierEmailId =
      typeof currentBenchmark.dossier_email_id === 'string' ? currentBenchmark.dossier_email_id : null;
    const dossierMessageId =
      typeof currentBenchmark.dossier_message_id === 'string' ? currentBenchmark.dossier_message_id : undefined;
    const alreadyDispatched = Boolean(currentBenchmark.dossier_dispatched);
    const snapshot = currentBenchmark.dossier_snapshot as
      | {
          displayName?: string
          triage?: any
          partnerCheck?: any
          preFlightSummary?: any
          disputeReason?: string | null
          hasDiscrimination?: boolean
        }
      | undefined;
    const preFlightSummary = currentBenchmark.pre_flight_dossier || snapshot?.preFlightSummary || null;

    let dispatchedNow = alreadyDispatched;

    if (resend && !currentBenchmark.is_test) {
      const displayName = snapshot?.displayName || existing.first_name || 'Employee';
      const triage =
        snapshot?.triage ||
        evaluateSraLeadTriage({
          firstName: existing.first_name || 'Employee',
          email: existing.email,
          phone: existing.phone || '',
          preferredContactTime: existing.contact_time || 'Morning',
          postcode: existing.postcode || undefined,
          postcodeRegion: existing.postcode_region || undefined,
          salary: existing.salary ?? null,
          monthsService: existing.months_service ?? null,
          offerAmount: existing.offer_amount ?? null,
          verdict: existing.verdict || 'unknown',
        });
      const partnerCheck = snapshot?.partnerCheck || { verified: false };

      let cancelledScheduled = false;
      if (dossierEmailId && !alreadyDispatched) {
        try {
          const cancelRes = await resend.emails.cancel(dossierEmailId);
          if (!cancelRes?.error) {
            cancelledScheduled = true;
          }
        } catch {
          cancelledScheduled = false;
        }
      }

      if (cancelledScheduled || !dossierEmailId) {
        // Scheduled email cancelled before send — dispatch single complete email now
        await sendSolicitorDossierEmail({
          leadId: existing.id,
          displayName,
          normalizedEmail: existing.email,
          rawPhone: existing.phone || '',
          safeContactTime: existing.contact_time || 'Morning',
          postcode: existing.postcode || null,
          postcodeRegion: existing.postcode_region || null,
          salaryNum: existing.salary ?? null,
          offerNum: existing.offer_amount ?? null,
          monthsNum: existing.months_service ?? null,
          triage,
          partnerCheck,
          conflictCheck: skipped ? null : conflictPayload,
          preFlightSummary,
          messageId: dossierMessageId,
          disputeReason: snapshot?.disputeReason ?? null,
          hasDiscrimination: Boolean(snapshot?.hasDiscrimination),
        });
        dispatchedNow = true;
      } else if (!skipped) {
        // Grace window already elapsed (> 2 mins) — send threaded Re: update with full dossier
        await sendSolicitorDossierEmail({
          leadId: existing.id,
          displayName,
          normalizedEmail: existing.email,
          rawPhone: existing.phone || '',
          safeContactTime: existing.contact_time || 'Morning',
          postcode: existing.postcode || null,
          postcodeRegion: existing.postcode_region || null,
          salaryNum: existing.salary ?? null,
          offerNum: existing.offer_amount ?? null,
          monthsNum: existing.months_service ?? null,
          triage,
          partnerCheck,
          conflictCheck: conflictPayload,
          preFlightSummary,
          inReplyToMessageId: dossierMessageId,
          isUpdateReply: true,
          disputeReason: snapshot?.disputeReason ?? null,
          hasDiscrimination: Boolean(snapshot?.hasDiscrimination),
        });
        dispatchedNow = true;
      }
    }

    const updatedBenchmark = {
      ...currentBenchmark,
      dossier_dispatched: dispatchedNow,
      conflict_check: {
        ...(currentBenchmark.conflict_check && typeof currentBenchmark.conflict_check === 'object'
          ? currentBenchmark.conflict_check
          : {}),
        ...conflictPayload,
      },
      ...(signingDeadline ? { signing_urgency: signingDeadline } : {}),
    };

    const { error: updateErr } = await supabase
      .from('leads')
      .update({ benchmark_data: updatedBenchmark })
      .eq('id', leadId)
      .eq('email', email);

    if (updateErr) {
      console.warn('Lead enrich update warning:', updateErr);
    }

    return NextResponse.json({
      success: true,
      enriched: !skipped,
      skipped,
      conflictCheck: conflictPayload,
    });
  } catch (err) {
    console.error('Lead enrich error:', err);
    return NextResponse.json(
      { success: false, error: 'Could not save optional details right now.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  return handleEnrich(req);
}

export async function PATCH(req: NextRequest) {
  return handleEnrich(req);
}
