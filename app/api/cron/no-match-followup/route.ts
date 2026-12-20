import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { constantTimeEqual } from '@/lib/security/otp-tokens';
import { addWorkingDays } from '@/lib/leads/working-days';
import { sendNoSolicitorFoundEmail } from '@/lib/leads/lead-ingestion-service';
import { buildTrackedUrl } from '@/lib/utm';

export const dynamic = 'force-dynamic';

// Before they accept, firms only ever see a summary with client details withheld (lib/leads/dossier-preview.ts),
// so "we have not given your name, email address or phone number to any firm" is true for every lead
// no firm accepted, EXCEPT partner-referred leads (skipped below). A lead passed to a firm by hand is
// skipped only once recorded with `npm run lead:handoff` (it writes an accepted 'claimed' row).
// Keep NO_MATCH_EMAIL_ENABLED off until every manual hand-off is recorded that way.
// A lead gets the day-5 email only if every lead_claims row it has is in one of these closed or
// unaccepted states. Anything else is skipped: an accepted matter ('claimed', 'dispatched_pms',
// 'contacted'), a hold a firm still has ('locked'), or a status this route does not recognise.
const NO_FIRM_ACCEPTED_STATUSES = ['offered', 'released', 'expired'];
const ACCEPTED_STATUSES = new Set(['claimed', 'dispatched_pms', 'contacted']);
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
}

async function handleNoMatchFollowup(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET;

    if (!cronSecret || !authHeader || !constantTimeEqual(authHeader, `Bearer ${cronSecret}`)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Valid cron authorization required.' },
        { status: 401 }
      );
    }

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
      // A firm accepted in the moments before sending: email not sent (correctly).
      acceptedBeforeSendLeadIds: [] as string[],
    };

    // Keyset pagination on created_at: sent leads leave the filter, so offset paging would skip rows.
    let cursor = '1970-01-01T00:00:00.000Z';

    for (;;) {
      const { data: rows, error: leadsError } = await supabase
        .from('leads')
        .select('id, first_name, email, created_at, benchmark_data, partner_id')
        .eq('consent', true)
        .eq('email_verified', true)
        .is('no_match_email_sent_at', null)
        .lte('created_at', cutoffIso)
        .gt('created_at', cursor)
        .order('created_at', { ascending: true })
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

      cursor = leads[leads.length - 1].created_at;
      summary.scanned += leads.length;

      // Test/canary leads never receive real email.
      const nonTestLeads = leads.filter((l) => l.benchmark_data?.is_test !== true && Boolean(l.email));
      // Partner-referred leads: the referring firm was emailed full contact details at intake
      // (sendSolicitorDossierEmail), which lead_claims does not record. Skip them all.
      const realLeads = nonTestLeads.filter((l) => !String(l.partner_id || '').trim());
      summary.partnerReferredSkipped += nonTestLeads.length - realLeads.length;

      // Leads with any claim row outside the closed or unaccepted states, and whether a firm accepted.
      const skippedLeadIds = new Set<string>();
      const acceptedLeadIds = new Set<string>();
      if (realLeads.length > 0) {
        const { data: claimRows, error: claimError } = await supabase
          .from('lead_claims')
          .select('lead_id, status')
          .in('lead_id', realLeads.map((l) => l.id))
          .not('status', 'in', `(${NO_FIRM_ACCEPTED_STATUSES.join(',')})`);

        if (claimError) {
          console.error('No-match follow-up: lead_claims query failed:', claimError);
          return NextResponse.json(
            { success: false, error: `Claims query failed: ${claimError.message}`, report: summary },
            { status: 500 }
          );
        }
        for (const row of claimRows ?? []) {
          const leadId = row.lead_id as string;
          skippedLeadIds.add(leadId);
          if (ACCEPTED_STATUSES.has(row.status as string)) acceptedLeadIds.add(leadId);
        }
      }
      for (const leadId of Array.from(skippedLeadIds)) {
        if (!acceptedLeadIds.has(leadId)) summary.waitingOnHoldLeadIds.push(leadId);
      }
      const eligible = realLeads.filter((l) => !skippedLeadIds.has(l.id));
      summary.eligible += eligible.length;

      if (!enabled) {
        summary.dryRunLeadIds.push(...eligible.map((l) => l.id));
        continue;
      }

      for (const lead of eligible) {
        // 1. Close open offers and holds BEFORE emailing. The claim route only accepts rows that are
        //    still 'offered' or 'locked', so from here no firm can accept this lead.
        const { data: expiredRows, error: expireError } = await supabase
          .from('lead_claims')
          .update({ status: 'expired' })
          .eq('lead_id', lead.id)
          .in('status', ['offered', 'locked'])
          .select('id');
        if (expireError) {
          summary.failed += 1;
          summary.failures.push(`${lead.id}: open offers or holds not closed, email not sent (${expireError.message})`);
          console.error('No-match follow-up: failed to close offers or holds:', lead.id, expireError);
          continue;
        }
        summary.offersExpired += expiredRows?.length ?? 0;

        // 2. A firm may have accepted between the eligibility check and step 1. Check again.
        const { data: acceptedRows, error: acceptedError } = await supabase
          .from('lead_claims')
          .select('id')
          .eq('lead_id', lead.id)
          .in('status', Array.from(ACCEPTED_STATUSES))
          .limit(1);
        if (acceptedError) {
          summary.failed += 1;
          summary.failures.push(`${lead.id}: accepted-claim re-check failed, email not sent (${acceptedError.message})`);
          console.error('No-match follow-up: accepted-claim re-check failed:', lead.id, acceptedError);
          continue;
        }
        if (acceptedRows && acceptedRows.length > 0) {
          summary.acceptedBeforeSendLeadIds.push(lead.id);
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
          const message = sendErr instanceof Error ? sendErr.message : String(sendErr);
          summary.failures.push(`${lead.id}: ${message}`);
          console.error('No-match follow-up send failed:', lead.id, sendErr);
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
          summary.failures.push(`${lead.id}: sent, but marker not saved (${markError.message})`);
          console.error('No-match follow-up marker update failed (possible duplicate next run):', lead.id, markError);
        }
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
