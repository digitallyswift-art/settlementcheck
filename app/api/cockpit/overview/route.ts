/**
 * GET /api/cockpit/overview/
 *
 * Returns per-segment action counts for the cockpit Action Inbox.
 * Every count delegates to the segment's own data layer (zero direct
 * `supabase.from(...)` queries here) so Overview never drifts from the
 * segment views.
 *
 * Admins and viewers: counts only, no records.
 * Failures return 0 AND populate `warnings[]` so degraded sources are
 * surfaced cleanly rather than masked as an empty inbox.
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { SeoActuatorService } from '@/lib/agentic-engine/services/seo-actuator-service';
import { countContentAwaitingSignOff } from '@/lib/content/awaiting-signoff';
import { countClaimsExpiringIn24h, countLeadsNeedingAction } from '@/lib/crm/crm-loader';
import { countOutreachAwaitingApproval } from '@/lib/outreach/counts';
import { countFailedHandshakes } from '@/lib/cockpit/handshakes';
import { INTRODUCTIONS_OPEN } from '@/lib/introductions';
import { verifyCockpitReader } from '@/lib/security/admin-auth';

export const dynamic = 'force-dynamic';

export interface SegmentActionCount {
  segment: 'seo' | 'content' | 'leads' | 'crm' | 'outreach' | 'system';
  label: string;
  count: number;
  detail: string;
  href: string;
}

async function safeCount(
  segmentLabel: string,
  run: () => Promise<number>,
  warnings: string[],
): Promise<number> {
  try {
    const value = await run();
    return Number.isFinite(value) && value >= 0 ? value : 0;
  } catch (err) {
    console.warn(`[overview] ${segmentLabel} count error`, err);
    warnings.push(segmentLabel);
    return 0;
  }
}

export async function GET(req: NextRequest) {
  const { error } = await verifyCockpitReader(req);
  if (error) return error;

  const warnings: string[] = [];

  const [
    seoOpportunities,
    contentAwaitingSignOff,
    leadsNeedingAction,
    crmHoldsExpiring,
    outreachAwaiting,
    handshakesFailed,
  ] = await Promise.all([
    safeCount('SEO', () => SeoActuatorService.countAwaitingApproval(), warnings),
    safeCount('Content', () => countContentAwaitingSignOff(), warnings),
    safeCount('Leads', () => countLeadsNeedingAction(supabase), warnings),
    safeCount('CRM', async () => (INTRODUCTIONS_OPEN ? countClaimsExpiringIn24h(supabase) : 0), warnings),
    safeCount('Outreach', async () => (INTRODUCTIONS_OPEN ? countOutreachAwaitingApproval() : 0), warnings),
    safeCount('System', () => countFailedHandshakes(), warnings),
  ]);

  const cards: SegmentActionCount[] = [
    {
      segment: 'seo',
      label: 'SEO changes awaiting approval',
      count: seoOpportunities,
      detail: 'Staged title, meta and FAQ improvements ready for review.',
      href: '/cockpit/seo/',
    },
    {
      segment: 'content',
      label: 'Guides awaiting sign-off',
      count: contentAwaitingSignOff,
      detail: 'Open guide drafts ready for preview and approval.',
      href: '/cockpit/content/',
    },
    {
      segment: 'leads',
      label: 'Leads needing action',
      count: leadsNeedingAction,
      detail: INTRODUCTIONS_OPEN
        ? 'Verified employee enquiries waiting for follow-up or matching.'
        : 'Past enquiries with something left to do. No new enquiries are taken.',
      href: '/cockpit/leads/',
    },
    {
      segment: 'crm',
      label: 'Open holds and offers expiring in 24h',
      count: crmHoldsExpiring,
      detail: 'Firm claim holds and offers nearing their expiry window.',
      href: '/cockpit/crm/',
    },
    {
      segment: 'outreach',
      label: 'Outreach emails awaiting approval',
      count: outreachAwaiting,
      detail: 'Drafted prospect emails ready for sign-off before sending.',
      href: '/cockpit/outreach/',
    },
    {
      segment: 'system',
      label: 'Failed handshakes',
      count: handshakesFailed,
      detail: 'Cross-segment messages that failed validation checks.',
      href: '/cockpit/system/handshakes/',
    },
  ];

  // Paused parts have nothing to decide, so they leave the inbox.
  const active = INTRODUCTIONS_OPEN
    ? cards
    : cards.filter((card) => card.segment !== 'crm' && card.segment !== 'outreach');

  return NextResponse.json({
    cards: active,
    warnings,
    generatedAt: new Date().toISOString(),
  });
}
