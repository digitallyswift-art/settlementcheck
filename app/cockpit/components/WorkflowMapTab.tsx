'use client';

import React, { useState } from 'react';
import type { LangGraphRunTelemetry } from '@/lib/agentic-engine/langgraph/state';
import type { LearnedStrategyProfile, OutcomesLedgerEntry } from '@/lib/agentic-engine/types';
import type {
  ApiErrorState,
  CockpitTab,
  CooldownRouteEntry,
  RecentRunSummary,
  WorkflowMapApiResponse,
} from '../types';
import { AlertTriangleIcon, ExternalLinkIcon, RefreshIcon, ShieldIcon } from './CockpitIcons';

type SelectedNodeId = 'graph3' | 'graph1' | 'graph2' | 'hub' | 'graph4';

interface WorkflowMapTabProps {
  workflowData: WorkflowMapApiResponse | null;
  isLoading: boolean;
  error: ApiErrorState | null;
  latestTelemetry: LangGraphRunTelemetry | null;
  recentRuns: RecentRunSummary[];
  cooldownRoutes: CooldownRouteEntry[];
  outcomesLedger: OutcomesLedgerEntry[];
  learnedProfile: LearnedStrategyProfile | null;
  pendingDecisionsCount: number;
  dataSource: 'supabase' | 'staging_fallback' | null;
  onRetry: () => void;
  onNavigateTab: (tab: CockpitTab) => void;
  onOpenPolicies: () => void;
}

const QUEUE_STATUS_LABELS: Record<string, { label: string; style: string }> = {
  QUEUED: {
    label: 'Queued',
    style: 'bg-[#FDF2EE] text-[#D9603B] border-[#F3C4B5]',
  },
  IN_PROGRESS: {
    label: 'In Progress',
    style: 'bg-[#0B1F3A] text-white border-[#0B1F3A]',
  },
  AWAITING_SIGN_OFF: {
    label: 'Awaiting PR Sign-Off',
    style: 'bg-[#FDF2EE] text-[#0B1F3A] border-[#D9603B]',
  },
  DUPLICATE_REDIRECT_G1: {
    label: 'Redirected to G1',
    style: 'bg-[#F7F4EE] text-[#475569] border-[#E5DFD3]',
  },
  PUBLISHED: {
    label: 'Published',
    style: 'bg-[#0B1F3A]/10 text-[#0B1F3A] border-[#0B1F3A]/20',
  },
  HUMAN_REJECTED: {
    label: 'Rejected (90d)',
    style: 'bg-[#F4E1DC] text-[#A8341F] border-[#A8341F]/30',
  },
};

export default function WorkflowMapTab({
  workflowData,
  isLoading,
  error,
  latestTelemetry,
  recentRuns,
  cooldownRoutes,
  outcomesLedger,
  learnedProfile,
  pendingDecisionsCount,
  dataSource,
  onRetry,
  onNavigateTab,
  onOpenPolicies,
}: WorkflowMapTabProps) {
  const [selectedNode, setSelectedNode] = useState<SelectedNodeId>('graph2');

  if (isLoading && !workflowData) {
    return (
      <div className="space-y-4">
        <div className="h-32 rounded-xl bg-white border border-[#E5DFD3] animate-pulse" />
        <div className="h-80 rounded-xl bg-white border border-[#E5DFD3] animate-pulse" />
        <div className="h-56 rounded-xl bg-white border border-[#E5DFD3] animate-pulse" />
      </div>
    );
  }

  const totalLiveRoutes = workflowData?.siteIndex.totalLiveRoutes ?? 0;
  const totalGuideRoutes = workflowData?.siteIndex.totalGuideRoutes ?? 0;

  const qCounts = workflowData?.topicQueue.byStatus ?? {
    QUEUED: 0,
    IN_PROGRESS: 0,
    DUPLICATE_REDIRECT_G1: 0,
    AWAITING_SIGN_OFF: 0,
    PUBLISHED: 0,
    HUMAN_REJECTED: 0,
  };
  const activeQueueCount = qCounts.QUEUED + qCounts.IN_PROGRESS + qCounts.AWAITING_SIGN_OFF;

  const cohortCounts = workflowData?.launchCohorts.byStatus ?? {
    INCUBATING: 0,
    INDEX_ALERT: 0,
    GRADUATED_TO_G1: 0,
    ARCHIVED: 0,
  };

  const g1Validated = latestTelemetry?.execution?.validatedCount ?? recentRuns[0]?.validatedCount ?? 0;
  const g1LivePagesRead = latestTelemetry?.execution?.livePagesRead ?? recentRuns[0]?.livePagesRead ?? 0;
  const strategyWeightsCount = Object.keys(learnedProfile?.strategyWeights || {}).length;

  const nodeCardRing = (id: SelectedNodeId) =>
    selectedNode === id
      ? 'ring-2 ring-offset-2 ring-[#D9603B] shadow-md'
      : 'hover:shadow-sm transition-shadow';

  return (
    <div className="space-y-6">
      {/* Error Banner */}
      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-[#F4E1DC] border border-[#A8341F]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-xs">
            <AlertTriangleIcon className="w-4 h-4 text-[#A8341F] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-[#A8341F]">
                Workflow Map telemetry error (HTTP {error.statusCode})
              </p>
              <p className="text-[#1E293B] mt-0.5">{error.message}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="px-3 py-1.5 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
          >
            <RefreshIcon className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* 1. System Map Canvas (Page 9 Architecture) */}
      <section className="rounded-2xl bg-white border border-[#E5DFD3] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#EFEAE0] pb-4">
          <div className="space-y-1">
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
              The Complete System Map · 4 Named Graphs + Shared Memory Hub
            </span>
            <h1 className="font-serif text-xl sm:text-2xl font-bold text-[#0B1F3A]">
              How all 4 named graphs work together
            </h1>
            <p className="text-xs sm:text-sm text-[#475569] max-w-3xl">
              Each SEO job runs in its own bounded LangGraph and coordinates through the Shared Memory Hub
              (Supabase) and living Markdown memory. Click any node below to inspect its live state, handoffs, and
              governance rules.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono text-[11px] px-2.5 py-1 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A]">
              {totalLiveRoutes} live routes · {totalGuideRoutes} guides
            </span>
          </div>
        </div>

        {/* Visual Topology Grid */}
        <div className="rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] p-4 sm:p-6 space-y-4">
          {/* Top Row: Graph 3 -> Graph 1 -> Graph 2 */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr_auto_1fr] gap-3 items-stretch">
            {/* GRAPH 3 */}
            <button
              type="button"
              onClick={() => setSelectedNode('graph3')}
              className={`text-left rounded-xl bg-[#0B1F3A] text-white p-4 flex flex-col justify-between gap-3 ${nodeCardRing(
                'graph3'
              )}`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#F08A68]">
                    Graph 3 · On Deploy / Weekly
                  </span>
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-white">
                    ACTIVE
                  </span>
                </div>
                <h2 className="font-serif text-base font-bold leading-snug">
                  Technical SEO &amp; Health Guard
                </h2>
                <p className="text-xs text-[#CBD5E1] leading-relaxed">
                  Checks broken links, trailing-slash redirects, noindex tags, sitemap &amp; schema integrity.
                </p>
              </div>
              <div className="pt-2 border-t border-white/10 flex items-center justify-between font-mono text-[11px] text-[#E2E8F0]">
                <span>{totalLiveRoutes} routes indexed</span>
                <span className="text-[#F08A68]">Light guard</span>
              </div>
            </button>

            {/* Arrow: Graph 3 -> Graph 1 */}
            <div className="flex lg:flex-col items-center justify-center gap-1 py-1 lg:px-1">
              <span className="font-mono text-[10px] font-semibold text-[#0B1F3A] bg-white px-2 py-0.5 rounded border border-[#E5DFD3] whitespace-nowrap">
                Skip broken
              </span>
              <svg
                aria-hidden="true"
                className="w-5 h-5 lg:w-8 lg:h-4 text-[#0B1F3A] rotate-90 lg:rotate-0 shrink-0"
                viewBox="0 0 32 16"
                fill="none"
              >
                <path d="M1 8H28" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <path
                  d="M23 3L29 8L23 13"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            {/* GRAPH 1 */}
            <button
              type="button"
              onClick={() => setSelectedNode('graph1')}
              className={`text-left rounded-xl bg-[#D9603B] text-white p-4 flex flex-col justify-between gap-3 ${nodeCardRing(
                'graph1'
              )}`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#FFE8DF]">
                    Graph 1 · Daily (03:30 UTC)
                  </span>
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#0B1F3A]/25 text-white">
                    CORE LIVE
                  </span>
                </div>
                <h2 className="font-serif text-base font-bold leading-snug">
                  Existing Page Optimiser
                </h2>
                <p className="text-xs text-[#FFF1EC] leading-relaxed">
                  Tunes titles, FAQs &amp; internal links on existing pages using Search Console + live-page reads.
                </p>
              </div>
              <div className="pt-2 border-t border-white/20 flex items-center justify-between font-mono text-[11px] text-white">
                <span>{pendingDecisionsCount} pending</span>
                <span>{g1Validated} validated · {cooldownRoutes.length} cooldown</span>
              </div>
            </button>

            {/* Arrow: Graph 1 -> Graph 2 */}
            <div className="flex lg:flex-col items-center justify-center gap-1 py-1 lg:px-1">
              <span className="font-mono text-[10px] font-semibold text-[#D9603B] bg-[#FDF2EE] px-2 py-0.5 rounded border border-[#F3C4B5] whitespace-nowrap">
                Missing topic ({qCounts.QUEUED})
              </span>
              <svg
                aria-hidden="true"
                className="w-5 h-5 lg:w-8 lg:h-4 text-[#D9603B] rotate-90 lg:rotate-0 shrink-0"
                viewBox="0 0 32 16"
                fill="none"
              >
                <path d="M1 8H28" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <path
                  d="M23 3L29 8L23 13"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            {/* GRAPH 2 */}
            <button
              type="button"
              onClick={() => setSelectedNode('graph2')}
              className={`text-left rounded-xl bg-white text-[#0B1F3A] border-2 border-[#D9603B] p-4 flex flex-col justify-between gap-3 ${nodeCardRing(
                'graph2'
              )}`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
                    Graph 2 · 1–2x / Week
                  </span>
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#FDF2EE] text-[#D9603B] border border-[#F3C4B5]">
                    PHASE 2A LIVE
                  </span>
                </div>
                <h2 className="font-serif text-base font-bold leading-snug text-[#0B1F3A]">
                  Research &amp; New Page Publisher
                </h2>
                <p className="text-xs text-[#475569] leading-relaxed">
                  Researches missing UK topics (GSC + GOV.UK), checks duplicates, drafts guides + human PR sign-off.
                </p>
              </div>
              <div className="pt-2 border-t border-[#EFEAE0] flex items-center justify-between font-mono text-[11px] text-[#0B1F3A]">
                <span>{activeQueueCount} active queue</span>
                <span className="text-[#D9603B]">{qCounts.AWAITING_SIGN_OFF} awaiting PR</span>
              </div>
            </button>
          </div>

          {/* Vertical Handoff Connectors Row */}
          <div className="hidden lg:grid grid-cols-3 gap-6 px-4 py-1 text-[10px] font-mono">
            {/* Under Graph 3 */}
            <div className="flex items-center justify-center gap-2 text-[#0B1F3A]">
              <svg aria-hidden="true" className="w-4 h-7 text-[#0B1F3A]" viewBox="0 0 16 28" fill="none">
                <path d="M8 1V24" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                <path d="M3 19L8 25L13 19" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="bg-white px-2 py-0.5 rounded border border-[#E5DFD3]">Health flags</span>
            </div>

            {/* Under Graph 1 */}
            <div className="flex items-center justify-center gap-4">
              <div className="flex items-center gap-1.5 text-[#D9603B]">
                <svg aria-hidden="true" className="w-4 h-7 text-[#D9603B]" viewBox="0 0 16 28" fill="none">
                  <path d="M8 26V4" stroke="currentColor" strokeWidth="1.75" strokeDasharray="3 3" strokeLinecap="round" />
                  <path d="M3 9L8 3L13 9" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="bg-[#FDF2EE] px-2 py-0.5 rounded border border-[#F3C4B5]">
                  Cooldowns &amp; weights
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[#0B1F3A]">
                <svg aria-hidden="true" className="w-4 h-7 text-[#0B1F3A]" viewBox="0 0 16 28" fill="none">
                  <path d="M8 1V24" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                  <path d="M3 19L8 25L13 19" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="bg-white px-2 py-0.5 rounded border border-[#E5DFD3]">Outcomes</span>
              </div>
            </div>

            {/* Under Graph 2 */}
            <div className="flex items-center justify-center gap-3">
              <div className="flex items-center gap-1.5 text-[#0B1F3A]">
                <svg aria-hidden="true" className="w-4 h-7 text-[#0B1F3A]" viewBox="0 0 16 28" fill="none">
                  <path d="M8 1V24" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                  <path d="M3 19L8 25L13 19" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="bg-white px-2 py-0.5 rounded border border-[#E5DFD3]">
                  Day 0 cohort ({cohortCounts.INCUBATING})
                </span>
              </div>
              <span className="text-[#64748B] bg-white/70 px-2 py-0.5 rounded border border-dashed border-[#CBD5E1]">
                PR brief → G4
              </span>
            </div>
          </div>

          {/* Bottom Row: Shared Memory Hub (2 cols) + Graph 4 (1 col) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
            {/* SHARED MEMORY HUB */}
            <button
              type="button"
              onClick={() => setSelectedNode('hub')}
              className={`lg:col-span-2 text-left rounded-xl bg-[#0B1F3A] text-white p-5 flex flex-col justify-between gap-4 ${nodeCardRing(
                'hub'
              )}`}
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#F08A68]">
                    Shared Memory Hub (Supabase) · Continuous
                  </span>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white/10 text-white">
                    {dataSource === 'supabase' ? 'SUPABASE LIVE' : 'LOCAL FALLBACK'}
                  </span>
                </div>
                <h2 className="font-serif text-lg font-bold">SEO Learning &amp; Safety Hub</h2>
                <p className="text-xs text-[#CBD5E1] leading-relaxed">
                  Single source of truth coordinating existing-page outcomes, 28-day cooldowns, Graph 2 topic queue,
                  new-page Day 0–28 launch cohorts, and strategy learner weights (0.4x to 2.4x).
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                <div className="rounded-lg bg-white/5 border border-white/10 p-2.5">
                  <span className="block font-mono text-[10px] uppercase text-[#94A3B8]">Outcomes Ledger</span>
                  <span className="block font-mono tabular-nums text-base font-bold text-white mt-0.5">
                    {outcomesLedger.length}
                  </span>
                </div>
                <div className="rounded-lg bg-white/5 border border-white/10 p-2.5">
                  <span className="block font-mono text-[10px] uppercase text-[#94A3B8]">28d Cooldowns</span>
                  <span className="block font-mono tabular-nums text-base font-bold text-white mt-0.5">
                    {cooldownRoutes.length}
                  </span>
                </div>
                <div className="rounded-lg bg-white/5 border border-white/10 p-2.5">
                  <span className="block font-mono text-[10px] uppercase text-[#94A3B8]">Topic Queue</span>
                  <span className="block font-mono tabular-nums text-base font-bold text-[#F08A68] mt-0.5">
                    {workflowData?.topicQueue.total ?? 0}
                  </span>
                </div>
                <div className="rounded-lg bg-white/5 border border-white/10 p-2.5">
                  <span className="block font-mono text-[10px] uppercase text-[#94A3B8]">Launch Cohorts</span>
                  <span className="block font-mono tabular-nums text-base font-bold text-white mt-0.5">
                    {workflowData?.launchCohorts.total ?? 0}
                  </span>
                </div>
              </div>
            </button>

            {/* GRAPH 4 */}
            <button
              type="button"
              onClick={() => setSelectedNode('graph4')}
              className={`text-left rounded-xl bg-[#F7F4EE] text-[#0B1F3A] border-2 border-dashed border-[#94A3B8] p-5 flex flex-col justify-between gap-3 ${nodeCardRing(
                'graph4'
              )}`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#64748B]">
                    Graph 4 · Monthly Campaigns
                  </span>
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white border border-[#CBD5E1] text-[#475569]">
                    PHASE 3
                  </span>
                </div>
                <h2 className="font-serif text-base font-bold text-[#0B1F3A]">
                  Digital PR &amp; Link Outreach
                </h2>
                <p className="text-xs text-[#475569] leading-relaxed">
                  Turns anonymised UK statutory data studies into journalist pitches for legal/HR publications
                  (human always hits Send).
                </p>
              </div>
              <div className="pt-2 border-t border-[#E5DFD3] flex items-center justify-between font-mono text-[11px] text-[#64748B]">
                <span>Scheduled after Graph 2</span>
                <span>Human send</span>
              </div>
            </button>
          </div>
        </div>

        {/* Selected Node Inspector */}
        <div className="rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] p-4 sm:p-5">
          {selectedNode === 'graph3' && (
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5 max-w-3xl">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
                  Node Inspector · Graph 3
                </span>
                <h3 className="font-serif text-lg font-bold text-[#0B1F3A]">
                  Technical SEO &amp; Health Guard
                </h3>
                <p className="text-xs text-[#475569] leading-relaxed">
                  Audits all <strong className="text-[#0B1F3A]">{totalLiveRoutes} live routes</strong> (including{' '}
                  <strong className="text-[#0B1F3A]">{totalGuideRoutes} published guides</strong>) for broken links,
                  trailing-slash compliance, canonical consistency, and noindex flags. Broken routes are flagged so
                  Graph 1 skips them rather than wasting optimisation cycles.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenPolicies}
                className="px-3.5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 self-start md:self-center"
              >
                <ShieldIcon className="w-3.5 h-3.5" />
                <span>Inspect Guardrail Policies</span>
              </button>
            </div>
          )}

          {selectedNode === 'graph1' && (
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5 max-w-3xl">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
                  Node Inspector · Graph 1
                </span>
                <h3 className="font-serif text-lg font-bold text-[#0B1F3A]">
                  Existing Page Optimiser (Daily 03:30 UTC)
                </h3>
                <p className="text-xs text-[#475569] leading-relaxed">
                  Reads live page source ({g1LivePagesRead} read in latest run), validates titles/FAQs/links through
                  the 2-agent + Deterministic Gate, and automatically hands off high-impression GSC queries with no
                  matching page into Graph 2&apos;s <code className="font-mono text-[#0B1F3A]">seo_topic_queue</code>.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigateTab('pipeline')}
                  className="px-3.5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold"
                >
                  Open Pipeline Trace
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('decisions')}
                  className="px-3.5 py-2 rounded-lg bg-[#D9603B] text-white text-xs font-semibold"
                >
                  Review Decisions ({pendingDecisionsCount})
                </button>
              </div>
            </div>
          )}

          {selectedNode === 'graph2' && (
            <div className="space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-1 max-w-3xl">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
                    Node Inspector · Graph 2 (V2 Architecture)
                  </span>
                  <h3 className="font-serif text-lg font-bold text-[#0B1F3A]">
                    Research &amp; New Page Publisher
                  </h3>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    Free grounding stack (GSC + official <code className="font-mono text-[#0B1F3A]">gov.uk/api/search.json</code>),
                    deterministic statutory rates (<code className="font-mono text-[#0B1F3A]">lib/statutory-rates.ts</code>),
                    Karpathy living <code className="font-mono text-[#0B1F3A]">.md</code> memory, targeted compliance
                    retries, and mandatory human PR sign-off (<code className="font-mono text-[#0B1F3A]">needs-human-signoff</code>).
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 font-mono text-[11px] shrink-0">
                  <span className="px-2.5 py-1 rounded-lg bg-white border border-[#E5DFD3] text-[#0B1F3A]">
                    Queued: {qCounts.QUEUED}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-[#FDF2EE] border border-[#F3C4B5] text-[#D9603B]">
                    Awaiting PR: {qCounts.AWAITING_SIGN_OFF}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-white border border-[#E5DFD3] text-[#0B1F3A]">
                    Published: {qCounts.PUBLISHED}
                  </span>
                </div>
              </div>

              {/* Phase Build Progress Strip */}
              {workflowData?.graph2Phases && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                  {workflowData.graph2Phases.map((phase) => (
                    <div
                      key={phase.id}
                      className={`rounded-lg p-3 border text-xs space-y-1 ${
                        phase.status === 'COMPLETE'
                          ? 'bg-white border-[#0B1F3A]/25'
                          : phase.status === 'NEXT'
                          ? 'bg-[#FDF2EE] border-[#D9603B]'
                          : 'bg-white/60 border-[#E5DFD3]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-[10px] font-bold text-[#0B1F3A]">
                          {phase.id}
                        </span>
                        <span
                          className={`font-mono text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${
                            phase.status === 'COMPLETE'
                              ? 'bg-[#0B1F3A] text-white'
                              : phase.status === 'NEXT'
                              ? 'bg-[#D9603B] text-white'
                              : 'bg-[#EFEAE0] text-[#64748B]'
                          }`}
                        >
                          {phase.status}
                        </span>
                      </div>
                      <p className="font-semibold text-[#0B1F3A] leading-snug">
                        {phase.label.replace(/^Phase [^·]+·\s*/, '')}
                      </p>
                      <p className="text-[11px] text-[#475569] leading-relaxed">{phase.detail}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {selectedNode === 'hub' && (
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5 max-w-3xl">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
                  Node Inspector · Shared Memory Hub
                </span>
                <h3 className="font-serif text-lg font-bold text-[#0B1F3A]">
                  Supabase Hub + Isolated Launch Cohorts
                </h3>
                <p className="text-xs text-[#475569] leading-relaxed">
                  Existing pages are tracked in <code className="font-mono text-[#0B1F3A]">seo_outcomes_ledger</code>{' '}
                  ({outcomesLedger.length} entries, {strategyWeightsCount} learned strategy weights). Brand-new Graph 2
                  guides are isolated in <code className="font-mono text-[#0B1F3A]">seo_launch_cohorts</code> (
                  {cohortCounts.INCUBATING} incubating, {cohortCounts.GRADUATED_TO_G1} graduated to Graph 1 at Day 28)
                  so Day 0 unindexed guides never trigger false regression rollbacks.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('outcomes')}
                className="px-3.5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold shrink-0 self-start md:self-center"
              >
                Open Outcomes &amp; Ledger
              </button>
            </div>
          )}

          {selectedNode === 'graph4' && (
            <div className="space-y-1.5 max-w-3xl">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#64748B]">
                Node Inspector · Graph 4 (Phase 3)
              </span>
              <h3 className="font-serif text-lg font-bold text-[#0B1F3A]">
                Digital PR &amp; Link Outreach
              </h3>
              <p className="text-xs text-[#475569] leading-relaxed">
                Planned for Phase 3 once Graph 2 is publishing regularly. Receives authority-gap PR briefs from Graph 1
                and packages anonymised UK statutory calculator trends for legal/HR journalists with strict human-in-the-loop
                sending.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* 2. Karpathy Living Markdown Memory & 3 Feedback Loops */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Living .md Memory Panel */}
        <section className="lg:col-span-7 rounded-2xl bg-white border border-[#E5DFD3] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#EFEAE0] pb-3">
            <div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
                Karpathy-Style Living Memory · data/agent-memory/graph2/
              </span>
              <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">
                Bounded Markdown Memory Files
              </h2>
            </div>
            <span className="font-mono tabular-nums text-xs px-2.5 py-1 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A] self-start sm:self-auto">
              {workflowData?.memory.totalTokens ?? 0} / {workflowData?.memory.totalBudget ?? 0} tok
            </span>
          </div>

          {workflowData?.memory.budgetWarnings && workflowData.memory.budgetWarnings.length > 0 && (
            <div className="p-3 rounded-lg bg-[#FDF2EE] border border-[#F3C4B5] text-xs text-[#A8341F]">
              {workflowData.memory.budgetWarnings.join(' · ')}
            </div>
          )}

          <div className="space-y-2.5">
            {(workflowData?.memory.files || []).map((file) => (
              <div
                key={file.key}
                className="p-3 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-xs font-bold text-[#0B1F3A]">{file.filename}</span>
                    <span className="text-xs text-[#64748B] ml-2">{file.title}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded border ${
                        file.governance === 'HUMAN_ONLY'
                          ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                          : 'bg-white text-[#D9603B] border-[#F3C4B5]'
                      }`}
                    >
                      {file.governance === 'HUMAN_ONLY' ? 'Human-Owned Lock' : 'Auto-Digest PR'}
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-[#475569]">
                      {file.tokens}/{file.maxTokens} tok
                    </span>
                  </div>
                </div>
                <div className="h-1.5 rounded-full bg-[#E5DFD3] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      file.utilizationPct > 85 ? 'bg-[#D9603B]' : 'bg-[#0B1F3A]'
                    }`}
                    style={{ width: `${Math.max(4, file.utilizationPct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 3 Closed Learning Loops + Live Topic Queue */}
        <div className="lg:col-span-5 space-y-6">
          {/* 3 Learning Loops */}
          <section className="rounded-2xl bg-white border border-[#E5DFD3] p-5 space-y-3">
            <div className="border-b border-[#EFEAE0] pb-3">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
                Continuous Improvement Governance
              </span>
              <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">
                3 Closed Learning Loops
              </h2>
            </div>

            <ol className="space-y-2.5 text-xs">
              <li className="p-3 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#0B1F3A]">Loop 1 · Inner Run Patch Loop</span>
                  <span className="font-mono text-[10px] text-[#D9603B]">Per-Draft</span>
                </div>
                <p className="text-[#475569] leading-relaxed">
                  Deterministic Legal/Tax/Anti-AI Gate + Adversarial Critic patch only failing JSON fields (max 2
                  retries) instead of full rewrites.
                </p>
              </li>

              <li className="p-3 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#0B1F3A]">Loop 2 · Human PR Diff Learner</span>
                  <span className="font-mono text-[10px] text-[#D9603B]">On PR Merge/Close</span>
                </div>
                <p className="text-[#475569] leading-relaxed">
                  Reads human edits or rejection reasons on Graph 2 PRs and opens a lightweight{' '}
                  <code className="font-mono text-[#0B1F3A]">graph-2-memory-digest</code> PR to update{' '}
                  <code className="font-mono text-[#0B1F3A]">.md</code> memory for your approval.
                </p>
              </li>

              <li className="p-3 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#0B1F3A]">Loop 3 · Day 0–60 Cohort Learner</span>
                  <span className="font-mono text-[10px] text-[#D9603B]">Weekly Cron</span>
                </div>
                <p className="text-[#475569] leading-relaxed">
                  Tracks new guides from Day 0 indexing through Day 28 graduation into Graph 1, distilling winning
                  and losing patterns into memory.
                </p>
              </li>
            </ol>
          </section>

          {/* Live Graph 2 Topic Queue */}
          <section className="rounded-2xl bg-white border border-[#E5DFD3] p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-[#EFEAE0] pb-3">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
                  Graph 1 → Graph 2 Handoff
                </span>
                <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">
                  Live Topic Queue
                </h2>
              </div>
              <span className="font-mono tabular-nums text-xs px-2 py-0.5 rounded bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A]">
                {workflowData?.topicQueue.total ?? 0} total
              </span>
            </div>

            {!workflowData || workflowData.topicQueue.items.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#F7F4EE] border border-dashed border-[#CBD5E1] text-xs text-[#475569] space-y-1">
                <p className="font-semibold text-[#0B1F3A]">No missing topics queued yet</p>
                <p className="leading-relaxed">
                  When Graph 1 runs and discovers high-impression GSC queries with no dedicated UK guide, they will
                  appear here automatically with priority scores and dedupe status.
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {workflowData.topicQueue.items.map((item) => {
                  const badge = QUEUE_STATUS_LABELS[item.status] || {
                    label: item.status,
                    style: 'bg-[#F7F4EE] text-[#475569] border-[#E5DFD3]',
                  };
                  return (
                    <div
                      key={item.slug}
                      className="p-3 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#0B1F3A] truncate">{item.primary_query}</p>
                          <p className="font-mono text-[10px] text-[#64748B] truncate">
                            /guides/{item.slug}/
                          </p>
                        </div>
                        <span
                          className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded border shrink-0 ${badge.style}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-[#475569]">
                        <span>
                          Score {item.priority_score} · {item.impressions_28d} impr · {item.clicks_28d} clicks
                        </span>
                        {item.pr_url && (
                          <a
                            href={item.pr_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#D9603B] hover:underline inline-flex items-center gap-1 font-semibold"
                          >
                            <span>View PR</span>
                            <ExternalLinkIcon className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
