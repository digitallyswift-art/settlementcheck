import { INTRODUCTIONS_OPEN, introductionsClosedResponse } from '@/lib/introductions'
import { NextRequest, NextResponse } from 'next/server';
import { getEmailFigures, getLeadFigures } from '@/lib/leads/calc-inputs';
import { supabase } from '@/lib/supabase';
import { resend } from '@/lib/resend';
import { rateLimitRequest, getRateLimitHeaders } from '@/lib/security/rate-limiter';
import { sendSolicitorDossierEmail } from '@/lib/leads/lead-ingestion-service';
import { evaluateSraLeadTriage } from '@/lib/leads/triage-contract';

const ALLOWED_EMPLOYMENT_STATUS = new Set(['still_employed', 'ended']);
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Accepts YYYY-MM-DD within 2 years before and 1 year after today; otherwise undefined. */
function parseTerminationDate(value: unknown): string | undefined {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return undefined;
  const diffDays = (date.getTime() - Date.now()) / MS_PER_DAY;
  if (diffDays < -731 || diffDays > 366) return undefined;
  return value;
}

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
    const employmentStatus =
      typeof body.employmentStatus === 'string' && ALLOWED_EMPLOYMENT_STATUS.has(body.employmentStatus)
        ? (body.employmentStatus as 'still_employed' | 'ended')
        : undefined;
    const terminationDate =
      employmentStatus === 'ended' ? parseTerminationDate(body.terminationDate) : undefined;

    if (employmentStatus === 'ended' && !terminationDate) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid leaving date within the last 2 years or the next 12 months.' },
        { status: 400 }
      );
    }

    if (!email) {
      return NextResponse.json(
        { success: false, error: 'Email is required to match your enquiry.' },
        { status: 400 }
      );
    }

    if (!skipped && !employerName && !signingDeadline && hasDraftAgreement === undefined && !employmentStatus) {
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

    // Employment status feeds the limitation check only; kept apart from the conflict-check payload.
    const limitationInput =
      !skipped && employmentStatus
        ? {
            employment_status: employmentStatus,
            ...(terminationDate ? { termination_date: terminationDate } : {}),
            provided_at: new Date().toISOString(),
          }
        : null;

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
        'id, first_name, email, phone, contact_time, verdict, offer_amount, salary, months_service, postcode, postcode_region, benchmark_data, source_url'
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
    const figures = getLeadFigures(existing);
    const savedPreFlight = currentBenchmark.pre_flight_dossier || snapshot?.preFlightSummary || null;
    const preFlightSummary = savedPreFlight ? { ...savedPreFlight, ...getEmailFigures(figures) } : null;

    // Answers arrive in separate saves (leaving date first, employer details later), so every
    // email is built from everything saved so far, not just this request.
    const storedConflict =
      currentBenchmark.conflict_check && typeof currentBenchmark.conflict_check === 'object'
        ? (currentBenchmark.conflict_check as Record<string, unknown>)
        : {};
    const mergedConflict = skipped ? storedConflict : { ...storedConflict, ...conflictPayload };
    const conflictForEmail =
      mergedConflict.employer_name || mergedConflict.signing_deadline || mergedConflict.has_draft_agreement !== undefined
        ? mergedConflict
        : null;
    const storedLimitation =
      currentBenchmark.limitation_check && typeof currentBenchmark.limitation_check === 'object'
        ? (currentBenchmark.limitation_check as { employment_status?: 'still_employed' | 'ended'; termination_date?: string })
        : null;
    const effectiveLimitation = limitationInput ?? storedLimitation;

    let dispatchedNow = alreadyDispatched;

    if (resend && !currentBenchmark.is_test) {
      const displayName = snapshot?.displayName || existing.first_name || 'Employee';
      // Rebuilt from the lead every time. A saved copy may hold figures from before a correction.
      const triage = {
        ...evaluateSraLeadTriage({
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
          disputeReason: figures.reason,
          hasDiscrimination: figures.isDiscrimination,
          jurisdiction: figures.jurisdiction,
          documentReadiness: snapshot?.triage?.documentReadiness ?? 'EXPLORATORY',
          ...(effectiveLimitation?.employment_status
            ? {
                isStillEmployed: effectiveLimitation.employment_status === 'still_employed',
                terminationDate: effectiveLimitation.termination_date ?? null,
              }
            : {}),
        }),
        // Same reference as the first email
        ...(snapshot?.triage?.triageId ? { triageId: snapshot.triage.triageId as string } : {}),
      };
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
          conflictCheck: conflictForEmail,
          limitationCheck: effectiveLimitation,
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
          conflictCheck: conflictForEmail,
          limitationCheck: effectiveLimitation,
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
      ...(limitationInput ? { limitation_check: limitationInput } : {}),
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
  if (!INTRODUCTIONS_OPEN) return introductionsClosedResponse()
  return handleEnrich(req);
}

export async function PATCH(req: NextRequest) {
  if (!INTRODUCTIONS_OPEN) return introductionsClosedResponse()
  return handleEnrich(req);
}
