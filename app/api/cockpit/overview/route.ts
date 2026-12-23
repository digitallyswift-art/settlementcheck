/**
 * GET /api/cockpit/overview/
 *
 * Returns per-segment action counts for the cockpit Action Inbox.
 * Every count delegates to the segment's own data layer (zero direct
 * `supabase.from(...)` queries here) so Overview never drifts from the
 * segment views.
 *
 * Admin-only (enforced by middleware.ts on /api/cockpit/**).
 * Failures return 0 AND populate `warnings[]` so degraded sources are
 * surfaced cleanly rather than masked as an empty inbox.
 */

import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { SeoActuatorService } from '@/lib/agentic-engine/services/seo-actuator-service';
import { countContentAwaitingSignOff } from '@/lib/content/awaiting-signoff';
import { countClaimsExpiringIn24h, countLeadsNeedingAction } from '@/lib/crm/crm-loader';
import { countOutreachAwaitingApproval } from '@/lib/outreach/counts';
import { countFailedHandshakes } from '@/lib/cockpit/handshakes';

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

export async function GET() {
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
    safeCount('CRM', () => countClaimsExpiringIn24h(supabase), warnings),
    safeCount('Outreach', () => countOutreachAwaitingApproval(), warnings),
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
      detail: 'Verified employee enquiries waiting for follow-up or matching.',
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

  return NextResponse.json({
    cards,
    warnings,
    generatedAt: new Date().toISOString(),
  });
}
