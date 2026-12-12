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

function formatDiagnosisLabel(diagnosis?: string): string {
  switch (diagnosis) {
    case 'EDGE_OF_PAGE_1':
      return 'EDGE OF PAGE 1';
    case 'SNIPPET_UNDERPERFORMER':
      return 'LOW CTR SNIPPET';
    case 'STRIKING_DISTANCE':
      return 'STRIKING DISTANCE';
    case 'ZERO_CLICK_SERP':
      return 'ZERO-CLICK SERP';
    default:
      return diagnosis ? diagnosis.replace(/_/g, ' ') : 'OPPORTUNITY';
  }
}

function formatNodeName(node: string): string {
  const map: Record<string, string> = {
    seo_strategist_writer: 'Writer',
    deterministic_safety_gate: 'Gate',
    adversarial_seo_critic: 'Critic',
    hitl_risk_gate: 'HITL',
    finalize_package: 'Finalise',
  };
  return map[node] || node.replace(/_/g, ' ');
}

function formatGraphPath(pkg: CockpitSeoPackage): string {
  const trace = pkg.langGraphTrace;
  if (trace?.steps && trace.steps.length > 0) {
    const parts = trace.steps.map(s => formatNodeName(s));
    if (trace.revisions > 0) {
      return `${parts.join(' -> ')} (${trace.revisions} self-correction${trace.revisions === 1 ? '' : 's'})`;
    }
    return parts.join(' -> ');
  }
  const verdict = pkg.adversarialReview?.verdict;
  if (verdict === 'COUNTER_PLAN_RECOMMENDED') {
    return 'Writer -> Gate -> Critic (Counter-Plan) -> Finalise';
  }
  if (verdict === 'VETO_DESTRUCTIVE') {
    return 'Writer -> Gate -> Critic (Vetoed) -> Finalise';
  }
  return 'Writer -> Gate -> Critic -> Finalise';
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

  const scopeLabel =
    pkg.actuationScope === 'FULL_META_AND_FAQ' ? 'FULL META + FAQ' : 'ADDITIVE';
  const riskTier = pkg.deploymentRisk || 'MEDIUM_RISK';
  const riskLabel = riskTier.replace(/_/g, ' ');
  const diagnosisLabel = formatDiagnosisLabel(pkg.selectionDetail?.diagnosis);

  const pos = pkg.selectionDetail?.weightedPosition ?? pkg.position ?? 0;
  const impr = pkg.selectionDetail?.totalImpressions ?? pkg.impressions ?? 0;
  const ctr = pkg.selectionDetail?.observedCtrPct ?? pkg.ctr ?? 0;
  const expCtr = pkg.selectionDetail?.expectedCtrPct;

  const h1 = pkg.livePageSnapshot?.h1 || pkg.targetPageExistingH1 || null;
  const h2Count = pkg.langGraphTrace?.livePageH2Count ?? pkg.livePageSnapshot?.h2Count ?? 0;
  const faqCount =
    pkg.langGraphTrace?.livePageFaqCount ?? pkg.livePageSnapshot?.existingFaqCount ?? 0;
  const hasLiveRead = Boolean(pkg.livePageSnapshot?.exists || h2Count > 0 || faqCount > 0);

  const title = pkg.calibratedTitle || '';
  const titlePixels = calculateSerpPixelWidth(title, 'title');
  const titleWithinBudget =
    titlePixels <= SERP_PIXEL_BUDGETS.DESKTOP_TITLE_MAX_PX && title.length >= 35;

  const baselineTitle = pkg.tradeOffSummary?.baselineLiveTitle || h1 || 'Canonical metadata baseline';
  const criticVerdict =
    pkg.langGraphTrace?.criticVerdict || pkg.adversarialReview?.verdict || 'NOT_RUN';
  const criticSummary =
    pkg.langGraphTrace?.criticSummary ||
    pkg.adversarialReview?.executiveSummary ||
    pkg.tradeOffSummary?.whyTriggered ||
    'Passed deterministic statutory and blast-radius gates.';

  const actType = pkg.actionType || 'META_RECALIBRATION';
  const strategyStats = learnedProfile?.strategies?.[actType];
  const hasEmpiricalSamples = Boolean(strategyStats && strategyStats.sampleCount > 0);
  const empiricalWinLabel = hasEmpiricalSamples
    ? `${Math.round(strategyStats!.winRatePct)}% win rate (${strategyStats!.sampleCount} tracked)`
    : 'Insufficient data (0 tracked)';

  let canaryDaysLeft: number | null = null;
  if (pkg.status === 'CANARY' && pkg.canaryExpiresAt) {
    const diffMs = new Date(pkg.canaryExpiresAt).getTime() - Date.now();
    canaryDaysLeft = Math.max(0, Math.ceil(diffMs / (24 * 60 * 60 * 1000)));
  }

  const isBusy = actionLoadingId === pkg.id;
  const isCriticBusy = adversarialLoadingId === pkg.id;

  return (
    <article className="bg-white rounded-xl border border-[#E5DFD3] p-4 sm:p-5 space-y-4">
      {/* Regression Alert Banner (if present) */}
      {pkg.regressionAlert && (
        <div className="p-3 rounded-lg bg-[#F4E1DC] border border-[#A8341F]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-start gap-2 text-[#A8341F]">
            <AlertTriangleIcon className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong className="block">Degradation Watchdog Alert</strong>
              <span className="text-[#1E293B]">{pkg.regressionAlert}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onDismissAlert(pkg.id)}
            disabled={actionLoadingId === `DISMISS_${pkg.id}`}
            className="px-2.5 py-1.5 rounded border border-[#A8341F]/30 bg-white text-[#A8341F] font-semibold shrink-0 self-start sm:self-auto"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Header: Query + Route + Badges */}
      <div className="space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-serif text-lg font-bold text-[#0B1F3A] leading-snug">
              &ldquo;{pkg.query}&rdquo;
            </h3>
            <span className="font-mono text-xs text-[#D9603B] break-all block mt-0.5">
              {route}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <span
              className={`font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                isLiveOrCanary
                  ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                  : isRejectedOrRolledBack
                  ? 'bg-[#F4E1DC] text-[#A8341F] border-[#A8341F]/30'
                  : 'bg-[#F7F4EE] text-[#0B1F3A] border-[#E5DFD3]'
              }`}
            >
              {pkg.status}
              {canaryDaysLeft !== null ? ` (${canaryDaysLeft}d left)` : ''}
            </span>
            {isProtected && (
              <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#FDF2EE] text-[#D9603B] border border-[#F3C4B5] inline-flex items-center gap-1">
                <ShieldIcon className="w-3 h-3" />
                <span>Protected Core</span>
              </span>
            )}
          </div>
        </div>

        {/* Metadata Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A]">
            {diagnosisLabel}
          </span>
          <span
            className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded border ${
              riskTier === 'HIGH_RISK' || riskTier === 'CRITICAL_RISK'
                ? 'bg-[#F4E1DC] border-[#A8341F]/30 text-[#A8341F]'
                : riskTier === 'MEDIUM_RISK'
                ? 'bg-[#F4ECD7] border-[#B5802A]/40 text-[#8A5F16]'
                : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155]'
            }`}
          >
            {riskLabel} · {scopeLabel}
          </span>
          {pkg.antiAiQuality && (
            <span className="font-mono tabular-nums text-[10px] font-semibold px-2 py-0.5 rounded bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A]">
              {pkg.antiAiQuality.authenticityScore}% Anti-AI
            </span>
          )}
          <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#F7F4EE] border border-[#E5DFD3] text-[#475569]">
            {empiricalWinLabel}
          </span>
        </div>

        {/* Search & Live Page Reader Context */}
        <div className="text-xs text-[#475569] flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums">
          <span>
            Pos <strong className="text-[#0B1F3A]">{pos.toFixed(1)}</strong>
          </span>
          <span>
            <strong className="text-[#0B1F3A]">{impr.toLocaleString('en-GB')}</strong> impr
          </span>
          <span>
            CTR <strong className="text-[#0B1F3A]">{ctr}%</strong>
            {expCtr !== undefined ? ` (exp ${expCtr}%)` : ''}
          </span>
          <span className="font-sans text-[#475569]">
            {hasLiveRead
              ? `Live page read: ${h2Count} H2s, ${faqCount} existing FAQs`
              : 'Live page context: canonical fallback'}
            {h1 ? ` · H1: "${h1.length > 52 ? `${h1.slice(0, 52)}...` : h1}"` : ''}
          </span>
        </div>
      </div>

      {/* Before vs After Preview Inset */}
      <div className="rounded-lg bg-[#F7F4EE] border border-[#E5DFD3] p-3.5 sm:p-4 space-y-3">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="space-y-1">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
              Current Baseline Title / H1
            </span>
            <p className="text-xs text-[#475569] leading-relaxed">{baselineTitle}</p>
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                Proposed Calibrated Title
              </span>
              <span
                className={`font-mono tabular-nums text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                  titleWithinBudget
                    ? 'bg-white border-[#E5DFD3] text-[#0B1F3A]'
                    : 'bg-[#F4ECD7] border-[#B5802A]/40 text-[#8A5F16]'
                }`}
              >
                {title.length} ch · {titlePixels}px/{SERP_PIXEL_BUDGETS.DESKTOP_TITLE_MAX_PX}px
              </span>
            </div>
            <p className="text-xs sm:text-[13px] font-semibold text-[#0B1F3A] leading-snug">
              {title}
            </p>
          </div>
        </div>

        {pkg.faqQuestion && (
          <div className="pt-2.5 border-t border-[#E5DFD3] space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                New Non-Duplicate FAQ
              </span>
              {pkg.faqAnswer && (
                <button
                  type="button"
                  onClick={() => setShowFaqAnswer(!showFaqAnswer)}
                  className="text-[11px] font-semibold text-[#0B1F3A] hover:text-[#D9603B] inline-flex items-center gap-1"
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
            <p className="text-xs font-medium text-[#1E293B]">{pkg.faqQuestion}</p>
            {showFaqAnswer && pkg.faqAnswer && (
              <p className="text-xs text-[#475569] leading-relaxed bg-white p-2.5 rounded border border-[#E5DFD3]">
                {pkg.faqAnswer}
              </p>
            )}
          </div>
        )}
      </div>

      {/* LangGraph Trace & Agent 2 Critic Verdict */}
      <div className="rounded-lg border border-[#E5DFD3] bg-[#F8FAFC] p-3.5 space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
            LangGraph Trace · Agent 2 Critic ({criticVerdict.replace(/_/g, ' ')})
          </span>
          <span className="font-mono text-[11px] text-[#0B1F3A] break-all">
            {formatGraphPath(pkg)}
          </span>
        </div>
        <p className="text-xs text-[#475569] leading-relaxed">{criticSummary}</p>

        {pkg.adversarialReview?.counterProposal && isPending && (
          <div className="pt-1 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onApplyCounterPlan(pkg)}
              disabled={isBusy}
              className="px-3 py-1.5 rounded-md bg-[#0B1F3A] hover:bg-[#1A2F4E] text-white text-xs font-semibold transition-colors disabled:opacity-50"
            >
              Apply Critic Counter-Plan (14d Canary)
            </button>
          </div>
        )}
      </div>

      {/* Action Footer (44px touch targets) */}
      <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5DFD3]">
        <div className="flex flex-wrap items-center gap-2">
          {isPending && (
            <button
              type="button"
              onClick={() => onDeployCanary(pkg)}
              disabled={isBusy}
              className="min-h-[42px] px-4 py-2 rounded-lg bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-semibold transition-colors disabled:opacity-50"
            >
              {isBusy ? 'Deploying' : 'Deploy (14d Canary)'}
            </button>
          )}

          {isLiveOrCanary && (
            <button
              type="button"
              onClick={() => onRollback(pkg)}
              disabled={isBusy}
              className="min-h-[42px] px-3.5 py-2 rounded-lg border border-[#A8341F]/40 bg-[#F4E1DC] hover:bg-[#F4E1DC]/80 text-[#A8341F] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <RotateCcwIcon className="w-3.5 h-3.5" />
              <span>{isBusy ? 'Rolling back' : 'Rollback'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onEdit(pkg)}
            disabled={isBusy}
            className="min-h-[42px] px-3.5 py-2 rounded-lg border border-[#E5DFD3] bg-white hover:bg-[#F7F4EE] text-[#0B1F3A] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <EditIcon className="w-3.5 h-3.5" />
            <span>Edit</span>
          </button>

          <button
            type="button"
            onClick={() => onInspectDiff(pkg)}
            className="min-h-[42px] px-3.5 py-2 rounded-lg border border-[#E5DFD3] bg-white hover:bg-[#F7F4EE] text-[#0B1F3A] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <EyeIcon className="w-3.5 h-3.5" />
            <span>Inspect Full Diff</span>
          </button>

          {!pkg.adversarialReview && isPending && (
            <button
              type="button"
              onClick={() => onRunCritic(pkg)}
              disabled={isCriticBusy}
              className="min-h-[42px] px-3 py-2 rounded-lg border border-[#E5DFD3] bg-[#F7F4EE] hover:bg-[#EFEAE0] text-[#0B1F3A] text-xs font-semibold disabled:opacity-50"
            >
              {isCriticBusy ? 'Checking' : 'Run Critic Check'}
            </button>
          )}
        </div>

        {!isRejectedOrRolledBack && (
          <button
            type="button"
            onClick={() => onReject(pkg)}
            disabled={isBusy}
            className="min-h-[42px] px-3.5 py-2 rounded-lg border border-[#E5DFD3] bg-white hover:bg-[#F4E1DC] hover:border-[#A8341F]/30 hover:text-[#A8341F] text-[#475569] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <XIcon className="w-3.5 h-3.5" />
            <span>Reject &amp; Policy</span>
          </button>
        )}
      </div>
    </article>
  );
}
