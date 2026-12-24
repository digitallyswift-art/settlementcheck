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

/**
 * Decides whether the critic's counter-proposal is genuinely safer from an
 * SEO / AEO perspective, not merely a cosmetic reword of the primary rec.
 *
 * The Safer version strip is only surfaced to the user when at least one of
 * these concrete, measurable safety wins applies. Otherwise we suppress it,
 * because a false "Safer version available" costs the user trust and
 * approval time for no real protection.
 */
function evaluateCounterProposalSafety(
  primaryTitle: string,
  primaryMeta: string,
  primaryFaqQ: string,
  counter: NonNullable<CockpitSeoPackage['adversarialReview']>['counterProposal'],
  pkg: CockpitSeoPackage,
): { isSafer: boolean; reasons: string[] } {
  if (!counter) return { isSafer: false, reasons: [] };

  const reasons: string[] = [];
  const saferTitle = (counter.calibratedTitle || '').trim();
  const saferMeta = (counter.calibratedMetaDescription || '').trim();
  const saferFaqQ = (counter.faqQuestion || '').trim();
  const primary = {
    title: (primaryTitle || '').trim(),
    meta: (primaryMeta || '').trim(),
    faqQ: (primaryFaqQ || '').trim(),
  };

  // 1. Scope de-escalation on a protected or high-traffic route.
  //    FULL_META_AND_FAQ -> ADDITIVE_CONTENT_AND_LINKS preserves the existing
  //    title and meta while still adding the information-gain FAQ.
  const primaryScope = pkg.actuationScope || 'FULL_META_AND_FAQ';
  const counterScope = counter.actuationScope;
  if (
    counterScope === 'ADDITIVE_CONTENT_AND_LINKS' &&
    primaryScope !== 'ADDITIVE_CONTENT_AND_LINKS'
  ) {
    reasons.push(
      pkg.isProtectedRoute
        ? 'Leaves the core money page title and meta untouched; adds the FAQ only.'
        : 'Keeps the live title and meta untouched; adds the FAQ and internal link only.',
    );
  }

  // 2. Title preservation when the primary would overwrite the live H1.
  //    Protects existing anchor equity on pages already ranking in the top 20.
  const pos = pkg.selectionDetail?.weightedPosition ?? pkg.position ?? 0;
  const liveH1 = (pkg.livePageSnapshot?.h1 || pkg.targetPageExistingH1 || '').trim();
  const primaryRewritesTitle =
    Boolean(primary.title) && liveH1 && primary.title.toLowerCase() !== liveH1.toLowerCase();
  const saferKeepsTitle =
    !saferTitle ||
    saferTitle.toLowerCase() === liveH1.toLowerCase() ||
    saferTitle.toLowerCase() === primary.title.toLowerCase();
  if (primaryRewritesTitle && saferKeepsTitle && pos > 0 && pos <= 20) {
    reasons.push(
      `Keeps the existing page title at rank #${Math.round(pos)}; the primary rewrite risks anchor drift.`,
    );
  }

  // 3. Statutory citation anchor present in safer, missing from primary.
  //    AEO engines cite answers that lead with a legislative reference.
  const STAT_CITES = /(ERA 1996|ITEPA 2003|TULRCA 1992|PIDA 1998|Equality Act 2010|Section 203|s\.?162|s\.?402D|s\.?403|SI 2026\/310)/i;
  if (STAT_CITES.test(saferMeta) && !STAT_CITES.test(primary.meta)) {
    reasons.push('Anchors a statutory citation (ERA / ITEPA / TULRCA) in the meta description for AEO citation.');
  }

  // 4. AEO-ready FAQ that leads with a statute reference in sentence 1.
  const saferFaqA = (counter.faqAnswer || '').trim();
  const primaryFaqA = (pkg.faqAnswer || '').trim();
  const leadsWithStatute = (ans: string) => STAT_CITES.test(ans.split(/[.!?]/)[0] || '');
  if (saferFaqA && leadsWithStatute(saferFaqA) && !leadsWithStatute(primaryFaqA)) {
    reasons.push('Opens the FAQ answer with a statute citation so AI Overviews can lift it.');
  }

  // 5. Counter-proposal materially differs (not a cosmetic reword).
  //    If none of the above fired and the copy is near-identical to the primary,
  //    this is not a real counter-proposal; drop it to avoid decision fatigue.
  const nearIdenticalMeta =
    primary.meta.length > 0 &&
    saferMeta.length > 0 &&
    Math.abs(primary.meta.length - saferMeta.length) < 10 &&
    primary.meta.slice(0, 40).toLowerCase() === saferMeta.slice(0, 40).toLowerCase();
  const nearIdenticalFaq =
    primary.faqQ.length > 0 && saferFaqQ.toLowerCase() === primary.faqQ.toLowerCase();
  if (reasons.length === 0 && (nearIdenticalMeta || nearIdenticalFaq)) {
    return { isSafer: false, reasons: [] };
  }

  return { isSafer: reasons.length > 0, reasons };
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
  const [showSaferReason, setShowSaferReason] = useState(false);
  const [showSaferPreview, setShowSaferPreview] = useState(false);
  const [showSaferFaqAnswer, setShowSaferFaqAnswer] = useState(false);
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
  const titleChanged =
    Boolean(title.trim()) &&
    !pkg.tradeOffSummary?.preservesLiveTitle &&
    title.trim().toLowerCase() !== baselineTitle.trim().toLowerCase();
  const hasNewMeta = Boolean(metaDesc.trim());
  const hasNewFaq = Boolean(pkg.faqQuestion?.trim());

  const changeItems: string[] = [];
  if (titleChanged) changeItems.push('Title');
  if (hasNewMeta) changeItems.push('Google description');
  if (hasNewFaq) changeItems.push('New FAQ');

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

      {/* 1. HEADER — Route, Search Phrase & Inline Metrics */}
      <div className="space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-semibold text-[#0B1F3A] bg-[#F7F4EE] px-2 py-0.5 rounded-md border border-[#E5DFD3]">
              {route}
            </span>
            <span
              className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border inline-flex items-center gap-1 ${riskBadge.tone}`}
            >
              {isProtected && <ShieldIcon className="w-3 h-3" />}
              <span>{riskBadge.label}</span>
            </span>
            {!isPending && (
              <span
                className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                  isLiveOrCanary
                    ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                    : 'bg-[#F4E1DC] text-[#A8341F] border-[#A8341F]/30'
                }`}
              >
                {plainStatusLabel(pkg.status, canaryDaysLeft)}
              </span>
            )}
          </div>

          {(pos > 0 || impr > 0) && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#64748B] tabular-nums shrink-0">
              <span>
                Rank <strong className="text-[#0B1F3A] font-semibold">#{pos > 0 ? pos.toFixed(0) : '–'}</strong>
              </span>
              <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
              <span>
                <strong className="text-[#0B1F3A] font-semibold">{impr.toLocaleString('en-GB')}</strong> views/mo
              </span>
              <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
              <span>
                <strong className="text-[#0B1F3A] font-semibold">{ctr}%</strong> clicks
              </span>
            </div>
          )}
        </div>

        <h3 className="font-serif text-lg sm:text-xl font-bold tracking-[-0.01em] text-[#0B1F3A] leading-snug">
          &ldquo;{pkg.query}&rdquo;
        </h3>

        <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
          {plainEnglishReason(pkg.selectionDetail?.diagnosis, pos, impr, ctr)}
        </p>
      </div>

      {/* 2. WHAT'S CHANGING — Single Scannable Preview with Coral Highlights */}
      <div className="rounded-xl border border-[#E5DFD3] bg-[#FBF9F5] p-4 space-y-3">
        {/* Legend strip so the user knows in 1 second what is changing vs untouched */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E5DFD3]/80">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-semibold text-[#0B1F3A]">What changes:</span>
            {changeItems.length > 0 ? (
              changeItems.map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#FDF2EE] text-[#A64120] border border-[#F3C4B5]"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#D9603B]" aria-hidden="true" />
                  {item}
                </span>
              ))
            ) : (
              <span className="text-[#64748B]">Minor page metadata update</span>
            )}
          </div>
          <span
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
              titleFitsGoogle
                ? 'bg-white text-[#475569] border border-[#E5DFD3]'
                : 'bg-[#F4ECD7] text-[#8A5F16] border border-[#B5802A]/40'
            }`}
          >
            <CheckCircleIcon className="w-3 h-3" />
            <span>{titleFitsGoogle ? 'Fits Google' : 'Check length'}</span>
          </span>
        </div>

        {/* Google Search Preview — Changed parts highlighted in Coral Ink (#A64120) */}
        <div className="rounded-xl bg-white border border-[#E5DFD3] p-4 space-y-2">
          <span className="block text-[11px] text-[#64748B] truncate">
            settlementcheck.co.uk{route}
          </span>

          {/* Title row: if changed, show muted Before + Coral After; if unchanged, label as unchanged */}
          {titleChanged ? (
            <div className="space-y-1.5">
              <div className="flex items-baseline gap-2 text-xs text-[#64748B]">
                <span className="font-mono text-[10px] uppercase tracking-[0.06em] shrink-0">
                  Before
                </span>
                <span className="line-through decoration-[#94A3B8]">{baselineTitle}</span>
              </div>
              <div className="rounded-lg bg-[#FDF2EE] border-l-[3px] border-[#D9603B] px-3 py-1.5">
                <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.06em] text-[#A64120] mb-0.5">
                  New title
                </span>
                <p className="text-sm sm:text-[15px] font-semibold text-[#A64120] leading-snug">
                  {title}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm sm:text-[15px] font-semibold text-[#475569] leading-snug">
                {title || baselineTitle}
              </p>
              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#F7F4EE] text-[#64748B] border border-[#E5DFD3]">
                Title unchanged
              </span>
            </div>
          )}

          {/* Description row: highlighted in Coral Ink so it stands out immediately */}
          {hasNewMeta && (
            <div className="rounded-lg bg-[#FDF2EE] border-l-[3px] border-[#D9603B] px-3 py-2">
              <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.06em] text-[#A64120] mb-0.5">
                New Google description
              </span>
              <p className="text-xs sm:text-sm font-medium text-[#A64120] leading-relaxed">
                {metaDesc}
              </p>
            </div>
          )}
        </div>

        {/* Optional New FAQ Preview — matching Coral highlight */}
        {hasNewFaq && (
          <div className="rounded-xl bg-[#FDF2EE]/70 border border-[#F3C4B5] px-4 py-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#A64120]">
                New FAQ added to page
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
            <p className="text-xs sm:text-sm font-semibold text-[#A64120]">{pkg.faqQuestion}</p>
            {showFaqAnswer && pkg.faqAnswer && (
              <p className="text-xs text-[#475569] leading-relaxed bg-white p-3 rounded-lg border border-[#E5DFD3]">
                {pkg.faqAnswer}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Safer Alternative — surfaced only when the counter-proposal is
          genuinely safer from an SEO/AEO perspective (scope de-escalation,
          anchor preservation, statutory citation anchor, AEO lead, etc.).
          If the critic produced a cosmetic reword only, we suppress it. */}
      {pkg.adversarialReview?.counterProposal && isPending && (() => {
        const counter = pkg.adversarialReview.counterProposal;
        const safety = evaluateCounterProposalSafety(
          title,
          metaDesc,
          pkg.faqQuestion || '',
          counter,
          pkg,
        );
        if (!safety.isSafer) return null;
        const saferTitle = counter.calibratedTitle || '';
        const saferMeta = counter.calibratedMetaDescription || '';
        const saferFaqQ = counter.faqQuestion || '';
        const saferFaqA = counter.faqAnswer || '';
        const saferSnippet = counter.contextualLinkSnippet || '';
        const saferTitleChanged =
          Boolean(saferTitle.trim()) &&
          saferTitle.trim().toLowerCase() !== (title || '').trim().toLowerCase();
        const saferMetaChanged =
          Boolean(saferMeta.trim()) && saferMeta.trim() !== metaDesc.trim();
        const saferFaqChanged =
          Boolean(saferFaqQ.trim()) && saferFaqQ.trim() !== (pkg.faqQuestion || '').trim();
        const saferScopeLabel =
          counter.actuationScope === 'ADDITIVE_CONTENT_AND_LINKS'
            ? 'Adds new content and links only'
            : counter.actuationScope === 'FULL_META_AND_FAQ'
            ? 'Rewrites meta and adds FAQ'
            : counter.actuationScope === 'INTERNAL_LINK_ONLY'
            ? 'Only adds internal links'
            : counter.actuationScope || 'Scope unchanged';

        return (
          <div className="rounded-xl border border-[#E5DFD3] bg-[#F7F4EE] px-4 py-3 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="text-xs text-[#0B1F3A] flex flex-wrap items-center gap-x-2 gap-y-1">
                <strong className="text-[#0B1F3A]">Safer version available</strong>
                <span className="text-[#475569]">{safety.reasons[0]}</span>
                {(safety.reasons.length > 1 || criticSummary) && (
                  <button
                    type="button"
                    onClick={() => setShowSaferReason((v) => !v)}
                    className="font-semibold text-[#A64120] hover:underline"
                  >
                    {showSaferReason ? 'Hide note' : 'Why?'}
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowSaferPreview((v) => !v)}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#0B1F3A]/20 bg-white text-[#0B1F3A] text-xs font-semibold inline-flex items-center gap-1 hover:bg-[#F7F4EE] transition-colors"
                >
                  <EyeIcon className="w-3.5 h-3.5" />
                  <span>{showSaferPreview ? 'Hide preview' : 'Preview safer version'}</span>
                  {showSaferPreview ? (
                    <ChevronUpIcon className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDownIcon className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onApplyCounterPlan(pkg)}
                  disabled={isBusy}
                  className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#0B1F3A] hover:bg-[#1A2F4E] text-white text-xs font-semibold shrink-0 transition-colors disabled:opacity-50"
                >
                  Approve safer version
                </button>
              </div>
            </div>

            {showSaferReason && (
              <div className="pt-1 border-t border-[#E5DFD3] space-y-1">
                {safety.reasons.length > 1 && (
                  <ul className="text-xs text-[#475569] leading-relaxed list-disc pl-4 space-y-0.5">
                    {safety.reasons.slice(1).map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                )}
                {criticSummary && (
                  <p className="text-xs text-[#475569] leading-relaxed italic">
                    Critic note: {criticSummary}
                  </p>
                )}
              </div>
            )}

            {showSaferPreview && (
              <div className="rounded-xl border border-[#E5DFD3] bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E5DFD3]/80">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-semibold text-[#0B1F3A]">Safer version changes:</span>
                    {[
                      saferTitleChanged ? 'Title' : null,
                      saferMetaChanged ? 'Google description' : null,
                      saferFaqChanged ? 'FAQ question' : null,
                    ]
                      .filter(Boolean)
                      .map((item) => (
                        <span
                          key={String(item)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#F7F4EE] text-[#0B1F3A] border border-[#E5DFD3]"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-[#0B1F3A]" aria-hidden="true" />
                          {item}
                        </span>
                      ))}
                  </div>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#F7F4EE] text-[#475569] border border-[#E5DFD3]">
                    {saferScopeLabel}
                  </span>
                </div>

                <span className="block text-[11px] text-[#64748B] truncate">
                  settlementcheck.co.uk{route}
                </span>

                {/* Title: before (primary recommendation) vs after (safer) */}
                {saferTitleChanged && saferTitle ? (
                  <div className="space-y-1.5">
                    <div className="flex items-baseline gap-2 text-xs text-[#64748B]">
                      <span className="font-mono text-[10px] uppercase tracking-[0.06em] shrink-0">
                        Primary rec
                      </span>
                      <span className="line-through decoration-[#94A3B8]">{title || baselineTitle}</span>
                    </div>
                    <div className="rounded-lg bg-[#F7F4EE] border-l-[3px] border-[#0B1F3A] px-3 py-1.5">
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.06em] text-[#0B1F3A] mb-0.5">
                        Safer title
                      </span>
                      <p className="text-sm sm:text-[15px] font-semibold text-[#0B1F3A] leading-snug">
                        {saferTitle}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm sm:text-[15px] font-semibold text-[#475569] leading-snug">
                      {title || baselineTitle}
                    </p>
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#F7F4EE] text-[#64748B] border border-[#E5DFD3]">
                      Title unchanged
                    </span>
                  </div>
                )}

                {/* Meta: safer alternative */}
                {saferMeta && (
                  <div className="rounded-lg bg-[#F7F4EE] border-l-[3px] border-[#0B1F3A] px-3 py-2">
                    <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.06em] text-[#0B1F3A] mb-0.5">
                      Safer Google description
                    </span>
                    <p className="text-xs sm:text-sm font-medium text-[#0B1F3A] leading-relaxed">
                      {saferMeta}
                    </p>
                  </div>
                )}

                {/* FAQ: safer alternative with expandable answer */}
                {saferFaqQ && (
                  <div className="rounded-lg bg-[#F7F4EE] border border-[#E5DFD3] px-3 py-2 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#0B1F3A]">
                        Safer FAQ
                      </span>
                      {saferFaqA && (
                        <button
                          type="button"
                          onClick={() => setShowSaferFaqAnswer((v) => !v)}
                          className="text-xs font-semibold text-[#0B1F3A] hover:text-[#A64120] inline-flex items-center gap-1"
                        >
                          <span>{showSaferFaqAnswer ? 'Hide answer' : 'Read answer'}</span>
                          {showSaferFaqAnswer ? (
                            <ChevronUpIcon className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDownIcon className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-[#0B1F3A]">{saferFaqQ}</p>
                    {showSaferFaqAnswer && saferFaqA && (
                      <p className="text-xs text-[#475569] leading-relaxed bg-white p-3 rounded-lg border border-[#E5DFD3]">
                        {saferFaqA}
                      </p>
                    )}
                  </div>
                )}

                {saferSnippet && (
                  <div className="rounded-lg bg-white border border-[#E5DFD3] px-3 py-2">
                    <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.06em] text-[#64748B] mb-0.5">
                      In-prose link
                    </span>
                    <p className="text-xs text-[#475569] leading-relaxed">{saferSnippet}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })()}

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
