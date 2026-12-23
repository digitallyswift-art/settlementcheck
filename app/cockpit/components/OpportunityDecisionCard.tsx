'use client';

import React, { useState } from 'react';
import {
  calculateSerpPixelWidth,
  SERP_PIXEL_BUDGETS,
} from '@/lib/agentic-engine/tools/serp-pixel-calculator';
import type { LearnedStrategyProfile } from '@/lib/agentic-engine/types';
import type { CockpitSeoPackage } from '../types';
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  EditIcon,
  EyeIcon,
  RotateCcwIcon,
  ShieldIcon,
  XIcon,
} from './CockpitIcons';

interface OpportunityDecisionCardProps {
  pkg: CockpitSeoPackage;
  learnedProfile: LearnedStrategyProfile | null;
  actionLoadingId: string | null;
  adversarialLoadingId: string | null;
  onDeployCanary: (pkg: CockpitSeoPackage) => void;
  onEdit: (pkg: CockpitSeoPackage) => void;
  onInspectDiff: (pkg: CockpitSeoPackage) => void;
  onReject: (pkg: CockpitSeoPackage) => void;
  onRollback: (pkg: CockpitSeoPackage) => void;
  onDismissAlert: (packageId: string) => void;
  onRunCritic: (pkg: CockpitSeoPackage) => void;
  onApplyCounterPlan: (pkg: CockpitSeoPackage) => void;
}

function plainEnglishReason(
  diagnosis: string | undefined,
  pos: number,
  impr: number,
  ctr: number,
): string {
  const imprText = impr > 0 ? `${impr.toLocaleString('en-GB')} monthly searches` : 'active UK searches';
  const posText = pos > 0 ? `position #${Math.round(pos)}` : 'near page 1';

  switch (diagnosis) {
    case 'EDGE_OF_PAGE_1':
      return `Sitting at ${posText} on Google with ${imprText}. A clearer title can push it higher on page 1.`;
    case 'SNIPPET_UNDERPERFORMER':
      return `People see this page (${imprText}), but only ${ctr}% click it. A stronger headline can lift clicks.`;
    case 'STRIKING_DISTANCE':
      return `Close to the top results (${posText}, ${imprText}). Small improvements can bring noticeable extra visits.`;
    case 'ZERO_CLICK_SERP':
      return `Searchers often get quick answers on Google (${imprText}). Adding a clear FAQ helps win the click.`;
    default:
      if (pos > 0 && impr > 0) {
        return `Currently around ${posText} on Google with ${imprText} and a ${ctr}% click rate.`;
      }
      return 'Suggested title and page improvements based on recent Google Search Console data.';
  }
}

function plainRiskBadge(riskTier: string, isProtected: boolean): { label: string; tone: string } {
  if (isProtected) {
    return {
      label: 'Core money page',
      tone: 'bg-[#FDF2EE] text-[#A64120] border-[#F3C4B5]',
    };
  }
  if (riskTier === 'HIGH_RISK' || riskTier === 'CRITICAL_RISK') {
    return {
      label: 'Review carefully',
      tone: 'bg-[#F4E1DC] text-[#A8341F] border-[#A8341F]/30',
    };
  }
  if (riskTier === 'MEDIUM_RISK') {
    return {
      label: 'Standard review',
      tone: 'bg-[#F4ECD7] text-[#8A5F16] border-[#B5802A]/40',
    };
  }
  return {
    label: 'Safe change',
    tone: 'bg-[#F7F4EE] text-[#0B1F3A] border-[#E5DFD3]',
  };
}

function plainStatusLabel(status: string, canaryDaysLeft: number | null): string {
  switch (status) {
    case 'CANARY':
      return canaryDaysLeft !== null ? `14-day trial (${canaryDaysLeft}d left)` : '14-day trial';
    case 'APPLIED':
    case 'PERMANENT':
      return 'Live on site';
    case 'REJECTED':
      return 'Declined';
    case 'ROLLED_BACK':
      return 'Reverted';
    default:
      return 'Awaiting approval';
  }
}

export default function OpportunityDecisionCard({
  pkg,
  learnedProfile,
  actionLoadingId,
  adversarialLoadingId,
  onDeployCanary,
  onEdit,
  onInspectDiff,
  onReject,
  onRollback,
  onDismissAlert,
  onRunCritic,
  onApplyCounterPlan,
}: OpportunityDecisionCardProps) {
  const [showFaqAnswer, setShowFaqAnswer] = useState(false);
  const [showTechnical, setShowTechnical] = useState(false);

  const route =
    pkg.langGraphTrace?.canonicalRoute ||
    (pkg.targetCanonicalUrl || '/').replace('https://settlementcheck.co.uk', '') ||
    '/';

  const isLiveOrCanary =
    pkg.status === 'CANARY' || pkg.status === 'APPLIED' || pkg.status === 'PERMANENT';
  const isRejectedOrRolledBack =
    pkg.status === 'REJECTED' || pkg.status === 'ROLLED_BACK';
  const isPending = !isLiveOrCanary && !isRejectedOrRolledBack;
  const isProtected = Boolean(pkg.isProtectedRoute);

  const riskTier = pkg.deploymentRisk || 'MEDIUM_RISK';
  const riskBadge = plainRiskBadge(riskTier, isProtected);

  const pos = pkg.selectionDetail?.weightedPosition ?? pkg.position ?? 0;
  const impr = pkg.selectionDetail?.totalImpressions ?? pkg.impressions ?? 0;
  const ctr = pkg.selectionDetail?.observedCtrPct ?? pkg.ctr ?? 0;

  const h1 = pkg.livePageSnapshot?.h1 || pkg.targetPageExistingH1 || null;
  const title = pkg.calibratedTitle || '';
  const metaDesc = pkg.calibratedMetaDescription || '';
  const titlePixels = calculateSerpPixelWidth(title, 'title');
  const titleFitsGoogle =
    titlePixels <= SERP_PIXEL_BUDGETS.DESKTOP_TITLE_MAX_PX && title.length >= 30;

  const baselineTitle = pkg.tradeOffSummary?.baselineLiveTitle || h1 || 'Current page headline';
  const criticVerdict =
    pkg.langGraphTrace?.criticVerdict || pkg.adversarialReview?.verdict || 'NOT_RUN';
  const criticSummary =
    pkg.langGraphTrace?.criticSummary ||
    pkg.adversarialReview?.executiveSummary ||
    pkg.tradeOffSummary?.whyTriggered ||
    'Passed automated brand, legal, and page-safety checks.';

  const actType = pkg.actionType || 'META_RECALIBRATION';
  const strategyStats = learnedProfile?.strategies?.[actType];
  const hasEmpiricalSamples = Boolean(strategyStats && strategyStats.sampleCount > 0);

  let canaryDaysLeft: number | null = null;
  if (pkg.status === 'CANARY' && pkg.canaryExpiresAt) {
    const diffMs = new Date(pkg.canaryExpiresAt).getTime() - Date.now();
    canaryDaysLeft = Math.max(0, Math.ceil(diffMs / (24 * 60 * 60 * 1000)));
  }

  const isBusy = actionLoadingId === pkg.id;
  const isCriticBusy = adversarialLoadingId === pkg.id;

  return (
    <article className="bg-white rounded-2xl border border-[#E5DFD3] p-5 space-y-4 shadow-[0_1px_2px_rgba(11,31,58,0.03)]">
      {/* Regression Alert Banner (if present) */}
      {pkg.regressionAlert && (
        <div className="p-3.5 rounded-xl bg-[#F4E1DC] border border-[#A8341F]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-start gap-2 text-[#A8341F]">
            <AlertTriangleIcon className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong className="block">Performance drop detected</strong>
              <span className="text-[#1E293B]">{pkg.regressionAlert}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onDismissAlert(pkg.id)}
            disabled={actionLoadingId === `DISMISS_${pkg.id}`}
            className="px-2.5 py-1.5 rounded-lg border border-[#A8341F]/30 bg-white text-[#A8341F] font-semibold shrink-0 self-start sm:self-auto"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 1. WHAT & WHY — Scannable Header */}
      <div className="space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] font-semibold text-[#A64120] bg-[#FDF2EE] px-2 py-0.5 rounded-md border border-[#F3C4B5]/70">
                {route}
              </span>
              <span
                className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border inline-flex items-center gap-1 ${riskBadge.tone}`}
              >
                {isProtected && <ShieldIcon className="w-3 h-3" />}
                <span>{riskBadge.label}</span>
              </span>
              <span
                className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                  isLiveOrCanary
                    ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                    : isRejectedOrRolledBack
                    ? 'bg-[#F4E1DC] text-[#A8341F] border-[#A8341F]/30'
                    : 'bg-[#F7F4EE] text-[#475569] border-[#E5DFD3]'
                }`}
              >
                {plainStatusLabel(pkg.status, canaryDaysLeft)}
              </span>
            </div>
            <h3 className="font-serif text-lg sm:text-xl font-bold tracking-[-0.01em] text-[#0B1F3A] leading-snug mt-2">
              Search phrase: &ldquo;{pkg.query}&rdquo;
            </h3>
          </div>

          {/* 3 Compact Visual Search Stats */}
          {(pos > 0 || impr > 0) && (
            <div className="flex items-center gap-2 shrink-0">
              <div className="px-2.5 py-1.5 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] text-center min-w-[68px]">
                <span className="block text-[10px] text-[#64748B] font-medium">Google rank</span>
                <span className="font-serif text-sm font-bold tabular-nums text-[#0B1F3A]">
                  #{pos > 0 ? pos.toFixed(0) : '–'}
                </span>
              </div>
              <div className="px-2.5 py-1.5 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] text-center min-w-[74px]">
                <span className="block text-[10px] text-[#64748B] font-medium">Views / mo</span>
                <span className="font-serif text-sm font-bold tabular-nums text-[#0B1F3A]">
                  {impr.toLocaleString('en-GB')}
                </span>
              </div>
              <div className="px-2.5 py-1.5 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] text-center min-w-[64px]">
                <span className="block text-[10px] text-[#64748B] font-medium">Click rate</span>
                <span className="font-serif text-sm font-bold tabular-nums text-[#0B1F3A]">
                  {ctr}%
                </span>
              </div>
            </div>
          )}
        </div>

        {/* One-line plain-English why */}
        <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
          {plainEnglishReason(pkg.selectionDetail?.diagnosis, pos, impr, ctr)}
        </p>
      </div>

      {/* 2. VISUAL BEFORE -> AFTER PREVIEW */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* Before */}
        <div className="rounded-xl bg-[#F7F4EE]/80 border border-[#E5DFD3] p-4 space-y-1.5">
          <span className="inline-block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#64748B]">
            Before · Live on site now
          </span>
          <p className="text-sm text-[#475569] leading-snug">{baselineTitle}</p>
        </div>

        {/* After — Realistic Google Search Result Preview */}
        <div className="rounded-xl bg-white border-2 border-[#0B1F3A]/15 p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#A64120]">
              After · How it will look on Google
            </span>
            <span
              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                titleFitsGoogle
                  ? 'bg-[#F7F4EE] text-[#0B1F3A] border border-[#E5DFD3]'
                  : 'bg-[#F4ECD7] text-[#8A5F16] border border-[#B5802A]/40'
              }`}
            >
              <CheckCircleIcon className="w-3 h-3" />
              <span>{titleFitsGoogle ? 'Fits Google' : 'Check length'}</span>
            </span>
          </div>
          <span className="block text-[11px] text-[#475569] truncate">
            settlementcheck.co.uk{route}
          </span>
          <p className="text-sm sm:text-[15px] font-semibold text-[#0B1F3A] leading-snug">
            {title}
          </p>
          {metaDesc && (
            <p className="text-xs text-[#475569] leading-relaxed line-clamp-2">{metaDesc}</p>
          )}
        </div>
      </div>

      {/* Optional New FAQ Preview */}
      {pkg.faqQuestion && (
        <div className="rounded-xl bg-[#F7F4EE]/60 border border-[#E5DFD3] px-4 py-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#64748B]">
              Plus a new FAQ added to the page
            </span>
            {pkg.faqAnswer && (
              <button
                type="button"
                onClick={() => setShowFaqAnswer(!showFaqAnswer)}
                className="text-xs font-semibold text-[#0B1F3A] hover:text-[#A64120] inline-flex items-center gap-1"
              >
                <span>{showFaqAnswer ? 'Hide answer' : 'Read answer'}</span>
                {showFaqAnswer ? (
                  <ChevronUpIcon className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDownIcon className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>
          <p className="text-xs sm:text-sm font-semibold text-[#0B1F3A]">{pkg.faqQuestion}</p>
          {showFaqAnswer && pkg.faqAnswer && (
            <p className="text-xs text-[#475569] leading-relaxed bg-white p-3 rounded-lg border border-[#E5DFD3]">
              {pkg.faqAnswer}
            </p>
          )}
        </div>
      )}

      {/* Safer Alternative Banner (only if Critic proposed a counter-plan) */}
      {pkg.adversarialReview?.counterProposal && isPending && (
        <div className="rounded-xl border border-[#D9603B]/40 bg-[#FDF2EE] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-[#0B1F3A]">
            <strong className="block text-[#A64120]">Safer alternative suggested</strong>
            <span className="text-[#475569]">{criticSummary}</span>
          </div>
          <button
            type="button"
            onClick={() => onApplyCounterPlan(pkg)}
            disabled={isBusy}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0B1F3A] hover:bg-[#1A2F4E] text-white text-xs font-semibold shrink-0 transition-colors disabled:opacity-50"
          >
            Approve safer version
          </button>
        </div>
      )}

      {/* 3. CLEAN ACTION FOOTER + PROGRESSIVE DISCLOSURE FOR TECHNICAL DETAILS */}
      <div className="pt-2 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#E5DFD3]">
        <div className="flex flex-wrap items-center gap-2">
          {isPending && (
            <button
              type="button"
              onClick={() => onDeployCanary(pkg)}
              disabled={isBusy}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-semibold transition-[background-color,transform] duration-150 active:scale-[0.98] motion-reduce:active:scale-100 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D9603B] focus-visible:outline-offset-2"
            >
              {isBusy ? 'Applying...' : 'Approve & Test (14 days)'}
            </button>
          )}

          {isLiveOrCanary && (
            <button
              type="button"
              onClick={() => onRollback(pkg)}
              disabled={isBusy}
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#A8341F]/40 bg-[#F4E1DC] hover:bg-[#F4E1DC]/80 text-[#A8341F] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <RotateCcwIcon className="w-3.5 h-3.5" />
              <span>{isBusy ? 'Reverting...' : 'Undo change'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onEdit(pkg)}
            disabled={isBusy}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#E5DFD3] bg-white hover:bg-[#F7F4EE] text-[#0B1F3A] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <EditIcon className="w-3.5 h-3.5" />
            <span>Edit</span>
          </button>

          <button
            type="button"
            onClick={() => onInspectDiff(pkg)}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#E5DFD3] bg-white hover:bg-[#F7F4EE] text-[#0B1F3A] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <EyeIcon className="w-3.5 h-3.5" />
            <span>Full preview</span>
          </button>

          {!isRejectedOrRolledBack && (
            <button
              type="button"
              onClick={() => onReject(pkg)}
              disabled={isBusy}
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#E5DFD3] bg-white hover:bg-[#F4E1DC] hover:border-[#A8341F]/30 hover:text-[#A8341F] text-[#475569] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <XIcon className="w-3.5 h-3.5" />
              <span>Decline</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowTechnical((v) => !v)}
          className="text-xs font-semibold text-[#64748B] hover:text-[#0B1F3A] inline-flex items-center gap-1 px-2 py-1.5 rounded-lg"
        >
          <span>{showTechnical ? 'Hide safety details' : 'Safety details'}</span>
          {showTechnical ? (
            <ChevronUpIcon className="w-3.5 h-3.5" />
          ) : (
            <ChevronDownIcon className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Collapsible Technical & Safety Drawer (hidden by default) */}
      {showTechnical && (
        <div className="rounded-xl border border-[#E5DFD3] bg-[#F8FAFC] p-3.5 space-y-2 text-xs text-[#475569]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[#0B1F3A]">
              Safety check: {criticVerdict.replace(/_/g, ' ')}
            </span>
            <span className="font-mono text-[11px] tabular-nums text-[#64748B]">
              Title width: {titlePixels}px / {SERP_PIXEL_BUDGETS.DESKTOP_TITLE_MAX_PX}px
              {pkg.antiAiQuality ? ` · Naturalness ${pkg.antiAiQuality.authenticityScore}%` : ''}
            </span>
          </div>
          <p className="leading-relaxed">{criticSummary}</p>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#E5DFD3]/80">
            <span className="text-[11px] text-[#64748B]">
              {hasEmpiricalSamples
                ? `Past results for this change type: ${Math.round(strategyStats!.winRatePct)}% improved (${strategyStats!.sampleCount} tracked)`
                : 'No past results tracked for this change type yet.'}
            </span>
            {!pkg.adversarialReview && isPending && (
              <button
                type="button"
                onClick={() => onRunCritic(pkg)}
                disabled={isCriticBusy}
                className="px-2.5 py-1 rounded-lg border border-[#E5DFD3] bg-white hover:bg-[#F7F4EE] text-[#0B1F3A] text-[11px] font-semibold disabled:opacity-50"
              >
                {isCriticBusy ? 'Checking...' : 'Run extra safety check'}
              </button>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
