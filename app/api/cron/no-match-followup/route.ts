import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { constantTimeEqual } from '@/lib/security/otp-tokens';
import { cleanEnv } from '@/lib/security/admin-auth';
import { addWorkingDays } from '@/lib/leads/working-days';
import { sendNoSolicitorFoundEmail } from '@/lib/leads/lead-ingestion-service';
import { buildTrackedUrl } from '@/lib/utm';
import { selectNoMatchRecipients, NO_FIRM_ACCEPTED_STATUSES, DAY5_ACCEPTED_STATUSES } from '@/lib/leads/no-match-selection';
import { extractOutwardCode } from '@/lib/agentic-engine/tools/territorial-tools';
import { emitHandshake } from '@/lib/cockpit/handshakes';

export const dynamic = 'force-dynamic';

// Before they accept, firms only ever see a summary with client details withheld (lib/leads/dossier-preview.ts),
// so "we have not given your name, email address or phone number to any firm" is true for every lead
// no firm accepted, EXCEPT partner-referred leads (skipped below). A lead passed to a firm by hand is
// skipped only once recorded with `npm run lead:handoff` (it writes an accepted 'claimed' row).
// Keep NO_MATCH_EMAIL_ENABLED off until every manual hand-off is recorded that way.
// A lead gets the day-5 email only if every lead_claims row it has is in one of these closed or
// unaccepted states. Anything else is skipped: an accepted matter ('claimed', 'dispatched_pms',
// 'contacted'), a hold a firm still has ('locked'), or a status this route does not recognise.
const ACCEPTED_STATUSES = DAY5_ACCEPTED_STATUSES;
const PAGE_SIZE = 200;

export async function GET(req: NextRequest) {
  return handleNoMatchFollowup(req);
}

export async function POST(req: NextRequest) {
  return handleNoMatchFollowup(req);
}

interface FollowupLeadRow {
  id: string;
  first_name: string | null;
  email: string | null;
  created_at: string;
  benchmark_data: Record<string, unknown> | null;
  partner_id: string | null;
  closed_at: string | null;
  postcode: string | null;
  reason: string | null;
}

async function handleNoMatchFollowup(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    const cronSecret = cleanEnv(process.env.CRON_SECRET);

    if (!cronSecret || !authHeader || !constantTimeEqual(authHeader, `Bearer ${cronSecret}`)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Valid cron authorization required.' },
        { status: 401 }
      );
    }

    // ?dryRun=1 reports what would be sent and never sends or writes, whatever the flag says.
    const dryRun = req.nextUrl.searchParams.get('dryRun') === '1';

    // Flag is off by default. While off, the route only reports what it would send.
    const enabled = process.env.NO_MATCH_EMAIL_ENABLED === 'true';
    // Day 5 = five working days after the lead was created.
    const cutoffIso = addWorkingDays(new Date(), -5).toISOString();
    const calculationUrl = buildTrackedUrl('/calculator/', {
      utm_source: 'email',
      utm_medium: 'email',
      utm_campaign: 'no_match_followup',
      utm_content: 'figures_link',
    });

    const summary = {
      mode: (dryRun ? 'dry_run' : enabled ? 'live' : 'disabled') as 'dry_run' | 'live' | 'disabled',
      enabled,
      cutoffIso,
      scanned: 0,
      eligible: 0,
      sent: 0,
      failed: 0,
      offersExpired: 0,
      failures: [] as string[],
      dryRunLeadIds: [] as string[],
      // Not accepted, but a firm still holds the lead (or its status is unrecognised).
      // Retried on a later run once the hold ends. Check by hand if a lead stays here for days.
      waitingOnHoldLeadIds: [] as string[],
      // Came in through a partner firm's referral link: that firm already received full details,
      // so "we have not given your name..." would be untrue. Never emailed.
      partnerReferredSkipped: 0,
      // Closed in the cockpit (closed_at set): never emailed.
      closedSkipped: 0,
      // A firm accepted in the moments before sending: email not sent (correctly).
      acceptedBeforeSendLeadIds: [] as string[],
      // Count of leads.supply_gap handshakes emitted (grouped by postcode area × case type × day).
      supplyGapEmitted: 0,
      supplyGapFailed: 0,
    };

    // Aggregates supply-gap counts across all pages for a single idempotent emit per
    // (postcodeArea, caseType, windowEnd). Outreach receives no PII — counts only.
    const supplyGapBuckets = new Map<string, { postcodeArea: string; caseType: string; count: number }>();
    const windowEnd = new Date().toISOString().slice(0, 10);
    const windowStart = windowEnd;

    // Keyset pagination on (created_at, id): sent leads leave the filter, so offset paging would skip rows,
    // and an id tie-breaker guarantees two leads with identical created_at at a page boundary are never skipped.
    let cursorCreatedAt = '1970-01-01T00:00:00.000Z';
    let cursorId = '00000000-0000-0000-0000-000000000000';

    for (;;) {
      const { data: rows, error: leadsError } = await supabase
        .from('leads')
        .select('id, first_name, email, created_at, benchmark_data, partner_id, closed_at, postcode, reason')
        .eq('consent', true)
        .eq('email_verified', true)
        .is('no_match_email_sent_at', null)
        .is('closed_at', null)
        .lte('created_at', cutoffIso)
        .or(`created_at.gt.${cursorCreatedAt},and(created_at.eq.${cursorCreatedAt},id.gt.${cursorId})`)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .limit(PAGE_SIZE);

      if (leadsError) {
        console.error('No-match follow-up: leads query failed:', leadsError);
        return NextResponse.json(
          { success: false, error: `Leads query failed: ${leadsError.message}`, report: summary },
          { status: 500 }
        );
      }

      const leads = (rows ?? []) as FollowupLeadRow[];
      if (leads.length === 0) break;

      const lastLead = leads[leads.length - 1];
      cursorCreatedAt = lastLead.created_at;
      cursorId = lastLead.id;
      summary.scanned += leads.length;

      // Claim rows outside the closed or unaccepted states, for the leads on this page.
      let claimRows: { lead_id: string | null; status: string }[] = [];
      const candidateIds = leads
        .filter((l) => l.benchmark_data?.is_test !== true && Boolean(l.email) && !String(l.partner_id || '').trim() && !l.closed_at)
        .map((l) => l.id);
      if (candidateIds.length > 0) {
        const { data: claimData, error: claimError } = await supabase
          .from('lead_claims')
          .select('lead_id, status')
          .in('lead_id', candidateIds)
          .not('status', 'in', `(${NO_FIRM_ACCEPTED_STATUSES.join(',')})`);

        if (claimError) {
          console.error('No-match follow-up: lead_claims query failed:', claimError);
          return NextResponse.json(
            { success: false, error: `Claims query failed: ${claimError.message}`, report: summary },
            { status: 500 }
          );
        }
        claimRows = (claimData ?? []) as { lead_id: string | null; status: string }[];
      }

      // Test/canary, partner-referred (the referring firm already has full details), closed, held
      // and accepted leads are skipped. See lib/leads/no-match-selection.ts.
      const selection = selectNoMatchRecipients(leads, claimRows);
      summary.partnerReferredSkipped += selection.partnerReferredSkipped;
      summary.closedSkipped += selection.closedSkipped;
      summary.waitingOnHoldLeadIds.push(...selection.waitingOnHoldLeadIds);
      const eligible = selection.eligible;
      summary.eligible += eligible.length;

      // Bucket by (postcode area, case type) for the supply-gap emit after the loop.
      // Counts only — no lead id, email or name leaves this scope.
      for (const lead of eligible) {
        const postcodeArea = lead.postcode ? extractOutwardCode(lead.postcode.toUpperCase()) : 'UNKNOWN';
        const caseType = (lead.reason || 'other').trim() || 'other';
        const key = `${postcodeArea}::${caseType}`;
        const entry = supplyGapBuckets.get(key);
        if (entry) entry.count += 1;
        else supplyGapBuckets.set(key, { postcodeArea, caseType, count: 1 });
      }

      if (!enabled || dryRun) {
        summary.dryRunLeadIds.push(...eligible.map((l) => l.id));
        continue;
      }

      for (const lead of eligible) {
        // 1. Close open nationwide 'offered' rows BEFORE emailing. Never expire 'locked' rows here:
        //    if an admin recorded a manual hold mid-run, step 2 detects it and skips the lead safely.
        const { data: expiredRows, error: expireError } = await supabase
          .from('lead_claims')
          .update({ status: 'expired' })
          .eq('lead_id', lead.id)
          .eq('status', 'offered')
          .select('id');
        if (expireError) {
          summary.failed += 1;
          summary.failures.push(`${lead.id}: open_offers_not_closed`);
          console.error('No-match follow-up: failed to close offers:', lead.id, expireError.message);
          continue;
        }
        summary.offersExpired += expiredRows?.length ?? 0;

        // 2. Re-check both lead_claims (any active hold or acceptance) and leads (closed_at / already sent)
        //    to prevent racing with cockpit actions or portal claims.
        const [
          { data: blockingClaims, error: blockingClaimsError },
          { data: freshLead, error: freshLeadError },
        ] = await Promise.all([
          supabase
            .from('lead_claims')
            .select('id, status')
            .eq('lead_id', lead.id)
            .not('status', 'in', `(${NO_FIRM_ACCEPTED_STATUSES.join(',')})`)
            .limit(1),
          supabase
            .from('leads')
            .select('closed_at, no_match_email_sent_at')
            .eq('id', lead.id)
            .maybeSingle(),
        ]);
        if (blockingClaimsError || freshLeadError) {
          summary.failed += 1;
          summary.failures.push(`${lead.id}: pre_send_recheck_failed`);
          console.error(
            'No-match follow-up: pre-send re-check failed:',
            lead.id,
            blockingClaimsError?.message || freshLeadError?.message
          );
          continue;
        }
        if (freshLead?.closed_at || freshLead?.no_match_email_sent_at) {
          summary.closedSkipped += 1;
          continue;
        }
        if (blockingClaims && blockingClaims.length > 0) {
          if (ACCEPTED_STATUSES.has(blockingClaims[0].status)) {
            summary.acceptedBeforeSendLeadIds.push(lead.id);
          } else {
            summary.waitingOnHoldLeadIds.push(lead.id);
          }
          continue;
        }

        // 3. Send.
        try {
          await sendNoSolicitorFoundEmail({
            to: lead.email as string,
            firstName: lead.first_name || 'there',
            calculationUrl,
          });
        } catch (sendErr) {
          summary.failed += 1;
          summary.failures.push(`${lead.id}: email_send_failed`);
          console.error('No-match follow-up send failed:', lead.id, sendErr instanceof Error ? sendErr.message : 'unknown');
          continue;
        }

        summary.sent += 1;

        // 4. Record the send, so the watchdog and claim route never offer the lead again.
        const { error: markError } = await supabase
          .from('leads')
          .update({ no_match_email_sent_at: new Date().toISOString() })
          .eq('id', lead.id);
        if (markError) {
          // Email went out but the marker did not save: the next run could send again. Surface it loudly.
          summary.failed += 1;
          summary.failures.push(`${lead.id}: sent_marker_not_saved`);
          console.error('No-match follow-up marker update failed (possible duplicate next run):', lead.id, markError.message);
        }
      }
    }

    // Emit leads.supply_gap once per (postcodeArea, caseType, day). Counts only —
    // never a lead id, name, email or phone (PII hard rule, inventory §9). Idempotent
    // on `leads.supply_gap:${postcodeArea}:${caseType}:${windowEnd}`, so repeated
    // cron runs on the same day collapse to one outbox row per bucket. The emit
    // runs even when the email is disabled or in dry-run mode: Outreach needs
    // demand signals before the no-match email is switched on.
    for (const bucket of supplyGapBuckets.values()) {
      try {
        const result = await emitHandshake({
          kind: 'leads.supply_gap',
          payload: {
            postcodeArea: bucket.postcodeArea,
            caseType: bucket.caseType,
            count: bucket.count,
            windowStart,
            windowEnd,
          },
          idempotencyKey: `leads.supply_gap:${bucket.postcodeArea}:${bucket.caseType}:${windowEnd}`,
        });
        if (result.ok) {
          summary.supplyGapEmitted += 1;
        } else {
          summary.supplyGapFailed += 1;
          console.warn('No-match follow-up: leads.supply_gap validation failed:', result.error);
        }
      } catch (emitErr) {
        summary.supplyGapFailed += 1;
        console.error(
          'No-match follow-up: leads.supply_gap emit failed:',
          emitErr instanceof Error ? emitErr.message : 'unknown'
        );
      }
    }

    const status = summary.failed > 0 ? 500 : 200;
    return NextResponse.json({ success: summary.failed === 0, report: summary }, { status });
  } catch (error: any) {
    console.error('No-match follow-up cron execution failed:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'No-match follow-up execution failed' },
      { status: 500 }
    );
  }
}
