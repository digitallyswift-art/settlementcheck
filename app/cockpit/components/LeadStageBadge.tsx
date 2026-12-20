'use client';

import React from 'react';
import { LEAD_STAGE_LABELS, NEEDS_ACTION_LABELS } from '@/lib/leads/crm-types';
import type { LeadStage, NeedsActionReason } from '@/lib/leads/crm-types';

const STAGE_CLASSES: Record<LeadStage, string> = {
  not_ready: 'bg-paper-2 text-muted',
  test: 'bg-paper-2 text-muted',
  closed: 'bg-paper-2 text-muted',
  completed: 'bg-navy text-white',
  instructed: 'bg-info-tint text-info',
  contacted: 'bg-info-tint text-info',
  accepted: 'bg-info-tint text-info',
  waiting: 'bg-amber-tint text-amber',
  partner_referral: 'bg-info-tint text-info',
  available: 'bg-paper-2 text-ink',
};

const BADGE_BASE = 'inline-flex items-center rounded-pill px-2.5 py-0.5 text-xs font-semibold';

export function LeadStageBadge({ stage, isTest }: { stage: LeadStage; isTest?: boolean }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className={`${BADGE_BASE} ${STAGE_CLASSES[stage]}`}>{LEAD_STAGE_LABELS[stage]}</span>
      {isTest ? (
        <span className={`${BADGE_BASE} border border-dashed border-rule-strong text-ink`}>Test</span>
      ) : null}
    </span>
  );
}

export function NeedsActionList({ reasons }: { reasons: NeedsActionReason[] }) {
  if (reasons.length === 0) return null;
  return (
    <ul className="space-y-1">
      {reasons.map((reason) => (
        <li key={reason} className={`${BADGE_BASE} bg-crimson-tint text-crimson block w-fit rounded-md`}>
          {NEEDS_ACTION_LABELS[reason]}
        </li>
      ))}
    </ul>
  );
}
