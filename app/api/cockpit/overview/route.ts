/**
 * GET /api/cockpit/overview/
 *
 * Returns per-segment action counts for the cockpit Overview inbox.
 * Each segment's count is computed by this endpoint reading the segment's
 * own tables; segments do NOT compute Overview state themselves.
 *
 * Admin-only (enforced by middleware.ts on /api/cockpit/**).
 * Missing tables return 0 with a warning; this endpoint never 500s so the
 * Overview is always renderable.
 */

import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

interface SegmentActionCount {
  segment: 'seo' | 'content' | 'leads' | 'crm' | 'outreach' | 'system';
  label: string;
  count: number;
  detail: string;
  href: string;
}

async function safeCount(
  label: string,
  run: () => PromiseLike<{ count: number | null; error: unknown }>
): Promise<number> {
  try {
    const { count, error } = await run();
    if (error) {
      console.warn(`[overview] ${label} count error`, error);
      return 0;
    }
    return count ?? 0;
  } catch (err) {
    console.warn(`[overview] ${label} threw`, err);
    return 0;
  }
}

export async function GET() {
  const twentyFourHoursFromNow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  const [
    seoOpportunities,
    contentAwaitingSignOff,
    leadsNeedingAction,
    crmHoldsExpiring,
    outreachAwaiting,
    handshakesFailed,
  ] = await Promise.all([
    safeCount('seo_opportunities', () =>
      supabase
        .from('seo_opportunities')
        .select('*', { count: 'exact', head: true })
        .in('status', ['pending_review', 'ready_to_apply'])
    ),
    safeCount('guides_queue', () =>
      supabase
        .from('guides_queue')
        .select('*', { count: 'exact', head: true })
        .eq('stage', 'awaiting_sign_off')
    ),
    safeCount('leads_needing_action', () =>
      supabase
        .from('leads')
        .select('*', { count: 'exact', head: true })
        .eq('needs_action', true)
    ),
    safeCount('crm_holds_expiring', () =>
      supabase
        .from('lead_claims')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'held')
        .lte('hold_expires_at', twentyFourHoursFromNow)
    ),
    safeCount('outreach_awaiting_approval', () =>
      supabase
        .from('outreach_prospects')
        .select('*', { count: 'exact', head: true })
        .eq('stage', 'awaiting_approval')
    ),
    safeCount('handshakes_failed', () =>
      supabase
        .from('segment_handshakes')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'failed')
    ),
  ]);

  const cards: SegmentActionCount[] = [
    {
      segment: 'seo',
      label: 'SEO opportunities to approve',
      count: seoOpportunities,
      detail: 'Striking-distance changes staged by the SEO graph.',
      href: '/cockpit/seo/opportunities/',
    },
    {
      segment: 'content',
      label: 'Guides awaiting sign-off',
      count: contentAwaitingSignOff,
      detail: 'Drafts through compliance, awaiting human approval.',
      href: '/cockpit/content/',
    },
    {
      segment: 'leads',
      label: 'Leads needing action',
      count: leadsNeedingAction,
      detail: 'Verified employee enquiries flagged needs_action.',
      href: '/cockpit/leads/',
    },
    {
      segment: 'crm',
      label: 'Holds expiring in 24h',
      count: crmHoldsExpiring,
      detail: 'Firm claim holds about to lapse.',
      href: '/cockpit/crm/',
    },
    {
      segment: 'outreach',
      label: 'Outreach emails awaiting approval',
      count: outreachAwaiting,
      detail: 'Drafted and compliance-passed prospect emails.',
      href: '/cockpit/outreach/',
    },
    {
      segment: 'system',
      label: 'Failed handshakes',
      count: handshakesFailed,
      detail: 'Cross-segment messages that rejected validation.',
      href: '/cockpit/system/handshakes/',
    },
  ];

  return NextResponse.json({
    cards,
    generatedAt: new Date().toISOString(),
  });
}
