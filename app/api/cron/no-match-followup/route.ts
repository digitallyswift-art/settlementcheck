import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { constantTimeEqual } from '@/lib/security/otp-tokens';
import { addWorkingDays } from '@/lib/leads/working-days';
import { sendNoSolicitorFoundEmail } from '@/lib/leads/lead-ingestion-service';
import { buildTrackedUrl } from '@/lib/utm';

export const dynamic = 'force-dynamic';

// A lead with any of these statuses has a firm, so it never gets the day-5 email.
const CLAIMED_STATUSES = ['claimed', 'dispatched_pms', 'contacted'];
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
    };

    // Keyset pagination on created_at: sent leads leave the filter, so offset paging would skip rows.
    let cursor = '1970-01-01T00:00:00.000Z';

    for (;;) {
      const { data: rows, error: leadsError } = await supabase
        .from('leads')
        .select('id, first_name, email, created_at, benchmark_data')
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
      const realLeads = leads.filter((l) => l.benchmark_data?.is_test !== true && Boolean(l.email));

      let claimedLeadIds = new Set<string>();
      if (realLeads.length > 0) {
        const { data: claimRows, error: claimError } = await supabase
          .from('lead_claims')
          .select('lead_id')
          .in('lead_id', realLeads.map((l) => l.id))
          .in('status', CLAIMED_STATUSES);

        if (claimError) {
          console.error('No-match follow-up: lead_claims query failed:', claimError);
          return NextResponse.json(
            { success: false, error: `Claims query failed: ${claimError.message}`, report: summary },
            { status: 500 }
          );
        }
        claimedLeadIds = new Set((claimRows ?? []).map((c) => c.lead_id as string));
      }
      const eligible = realLeads.filter((l) => !claimedLeadIds.has(l.id));
      summary.eligible += eligible.length;

      if (!enabled) {
        summary.dryRunLeadIds.push(...eligible.map((l) => l.id));
        continue;
      }

      for (const lead of eligible) {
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

        // Close open nationwide offers so a late accept is rejected by the claim route.
        const { data: expiredRows, error: expireError } = await supabase
          .from('lead_claims')
          .update({ status: 'expired' })
          .eq('lead_id', lead.id)
          .eq('status', 'offered')
          .select('id');
        if (expireError) {
          console.error('No-match follow-up: failed to expire offers:', lead.id, expireError);
        } else {
          summary.offersExpired += expiredRows?.length ?? 0;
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
