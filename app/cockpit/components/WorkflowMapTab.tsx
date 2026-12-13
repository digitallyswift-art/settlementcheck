'use client';

import React, { useEffect, useState } from 'react';
import type { LangGraphRunTelemetry } from '@/lib/agentic-engine/langgraph/state';
import type { LearnedStrategyProfile, OutcomesLedgerEntry } from '@/lib/agentic-engine/types';
import type {
  ApiErrorState,
  CockpitTab,
  CooldownRouteEntry,
  RecentRunSummary,
  WorkflowMapApiResponse,
} from '../types';
import {
  AlertTriangleIcon,
  ExternalLinkIcon,
  PlayIcon,
  RefreshIcon,
  ShieldIcon,
} from './CockpitIcons';

type SelectedNodeId = 'graph3' | 'graph1' | 'graph2' | 'hub' | 'graph4';

interface FlowStage {
  id: SelectedNodeId;
  step: string;
  label: string;
  signalText: string;
}

const FLOW_STAGES: FlowStage[] = [
  {
    id: 'graph3',
    step: '1/4',
    label: 'Technical Health Guard',
    signalText: 'Auditing live routes, trailing slashes & schema → skipping broken pages',
  },
  {
    id: 'graph1',
    step: '2/4',
    label: 'Existing Page Optimiser',
    signalText: 'Tuning CTR & FAQs via GSC → handing off unmapped UK topics to Graph 2',
  },
  {
    id: 'graph2',
    step: '3/4',
    label: 'Research & New Page Publisher',
    signalText: 'Grounding via HMRC EIM + GOV.UK → Loop 1 patch → human PR sign-off',
  },
  {
    id: 'hub',
    step: '4/4',
    label: 'Shared Memory Hub & Learning',
    signalText: 'Recording Day 0 cohorts, 28d cooldowns & Karpathy .md Auto-Digest PRs',
  },
];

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
  onDiscoverGsc: () => Promise<{ success: boolean; message: string }>;
  onAddManualTopic: (query: string) => Promise<{ success: boolean; message: string }>;
  onDismissTopic: (slug: string) => Promise<{ success: boolean; message: string }>;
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
  onDiscoverGsc,
  onAddManualTopic,
  onDismissTopic,
}: WorkflowMapTabProps) {
  const [selectedNode, setSelectedNode] = useState<SelectedNodeId>('graph2');
  const [isFlowPlaying, setIsFlowPlaying] = useState(true);
  const [flowStepIdx, setFlowStepIdx] = useState(0);

  // Queue discovery & manual seed state
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [manualQuery, setManualQuery] = useState('');
  const [isAddingTopic, setIsAddingTopic] = useState(false);
  const [dismissingSlug, setDismissingSlug] = useState<string | null>(null);
  const [queueFeedback, setQueueFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!isFlowPlaying) return;
    const id = window.setInterval(() => {
      setFlowStepIdx((prev) => (prev + 1) % FLOW_STAGES.length);
    }, 2800);
    return () => window.clearInterval(id);
  }, [isFlowPlaying]);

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

  const activeStage = FLOW_STAGES[flowStepIdx];
  const isNodePulsing = (id: SelectedNodeId) => isFlowPlaying && activeStage.id === id;

  const handleSelectNode = (id: SelectedNodeId) => {
    setSelectedNode(id);
    const idx = FLOW_STAGES.findIndex((s) => s.id === id);
    if (idx >= 0) setFlowStepIdx(idx);
  };

  const handleRunGscDiscovery = async () => {
    setIsDiscovering(true);
    setQueueFeedback(null);
    try {
      const res = await onDiscoverGsc();
      setQueueFeedback({ ok: res.success, text: res.message });
    } finally {
      setIsDiscovering(false);
    }
  };

  const handleSubmitManualTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = manualQuery.trim();
    if (!trimmed) return;
    setIsAddingTopic(true);
    setQueueFeedback(null);
    try {
      const res = await onAddManualTopic(trimmed);
      setQueueFeedback({ ok: res.success, text: res.message });
      if (res.success) setManualQuery('');
    } finally {
      setIsAddingTopic(false);
    }
  };

  const nodeCardClasses = (id: SelectedNodeId) => {
    const isSelected = selectedNode === id;
    const pulsing = isNodePulsing(id);
    if (isSelected && pulsing) {
      return 'ring-2 ring-offset-2 ring-[#D9603B] shadow-lg wf-active-node';
    }
    if (isSelected) {
      return 'ring-2 ring-offset-2 ring-[#D9603B] shadow-md';
    }
    if (pulsing) {
      return 'ring-2 ring-[#D9603B]/70 shadow-md wf-active-node';
    }
    return 'hover:shadow-md transition-all duration-200';
  };

  const renderInspectorContent = (nodeId: SelectedNodeId) => {
    if (nodeId === 'graph3') {
      return (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
              Node Inspector · Layer 01 · Graph 3
            </span>
            <h3 className="font-serif text-base sm:text-lg font-bold text-[#0B1F3A]">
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
            className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 self-start md:self-center"
          >
            <ShieldIcon className="w-3.5 h-3.5" />
            <span>Inspect Guardrail Policies</span>
          </button>
        </div>
      );
    }

    if (nodeId === 'graph1') {
      return (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
              Node Inspector · Layer 02 · Graph 1
            </span>
            <h3 className="font-serif text-base sm:text-lg font-bold text-[#0B1F3A]">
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
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold"
            >
              Open Pipeline Trace
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('decisions')}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#D9603B] text-white text-xs font-semibold"
            >
              Review Decisions ({pendingDecisionsCount})
            </button>
          </div>
        </div>
      );
    }

    if (nodeId === 'graph2') {
      return (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="space-y-1 max-w-3xl">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
                Node Inspector · Layer 03 · Graph 2 (V2 Live)
              </span>
              <h3 className="font-serif text-base sm:text-lg font-bold text-[#0B1F3A]">
                Research &amp; New Page Publisher
              </h3>
              <p className="text-xs text-[#475569] leading-relaxed">
                Free grounding stack (GSC + HMRC Employment Income Manual + verified{' '}
                <code className="font-mono text-[#0B1F3A]">legislation.gov.uk</code> &amp; ACAS registry),
                Karpathy living <code className="font-mono text-[#0B1F3A]">.md</code> memory, Loop 1 surgical
                patching, and mandatory human PR sign-off (<code className="font-mono text-[#0B1F3A]">needs-human-signoff</code>).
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

          {workflowData?.graph2Phases && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
              {workflowData.graph2Phases.map((phase) => (
                <div
                  key={phase.id}
                  className={`rounded-lg p-2.5 border text-xs space-y-1 ${
                    phase.status === 'COMPLETE'
                      ? 'bg-white border-[#0B1F3A]/20'
                      : phase.status === 'NEXT'
                      ? 'bg-[#FDF2EE] border-[#D9603B]'
                      : 'bg-white/60 border-[#E5DFD3]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-[10px] font-bold text-[#0B1F3A]">{phase.id}</span>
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
                  <p className="font-semibold text-[#0B1F3A] text-[11px] leading-snug">{phase.label}</p>
                  <p className="text-[11px] text-[#475569] leading-relaxed">{phase.detail}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (nodeId === 'hub') {
      return (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
              Node Inspector · Shared Memory Hub (Supabase)
            </span>
            <h3 className="font-serif text-base sm:text-lg font-bold text-[#0B1F3A]">
              SEO Learning &amp; Safety Hub
            </h3>
            <p className="text-xs text-[#475569] leading-relaxed">
              Coordinates {outcomesLedger.length} tracked outcomes, {cooldownRoutes.length} active 28-day cooldown
              locks, {strategyWeightsCount} learned strategy weights, and keeps brand-new Graph 2 guides isolated
              in <code className="font-mono text-[#0B1F3A]">seo_launch_cohorts</code> ({cohortCounts.INCUBATING}{' '}
              incubating, {cohortCounts.GRADUATED_TO_G1} graduated to Graph 1).
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('outcomes')}
            className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold shrink-0 self-start md:self-center"
          >
            Inspect Outcomes Ledger
          </button>
        </div>
      );
    }

    return (
      <div className="space-y-1.5 max-w-3xl">
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#64748B]">
          Node Inspector · Graph 4 · Phase 3
        </span>
        <h3 className="font-serif text-base sm:text-lg font-bold text-[#0B1F3A]">
          Digital PR &amp; Link Outreach
        </h3>
        <p className="text-xs text-[#475569] leading-relaxed">
          Planned for Phase 3 once Graph 2 is publishing new UK settlement guides consistently. Will turn
          anonymised UK statutory data into outreach briefs for legal/HR journalists with human-in-the-loop
          sending.
        </p>
      </div>
    );
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <style jsx>{`
        @keyframes wfDashFlow {
          to {
            stroke-dashoffset: -24;
          }
        }
        @keyframes wfPacketX {
          0% {
            transform: translateX(0px);
            opacity: 0;
          }
          15% {
            opacity: 1;
          }
          85% {
            opacity: 1;
          }
          100% {
            transform: translateX(26px);
            opacity: 0;
          }
        }
        @keyframes wfPacketY {
          0% {
            transform: translateY(0px);
            opacity: 0;
          }
          15% {
            opacity: 1;
          }
          85% {
            opacity: 1;
          }
          100% {
            transform: translateY(20px);
            opacity: 0;
          }
        }
        @keyframes wfPulseGlow {
          0%,
          100% {
            box-shadow: 0 0 0 0 rgba(217, 96, 59, 0.35);
          }
          50% {
            box-shadow: 0 0 0 8px rgba(217, 96, 59, 0);
          }
        }
        .wf-dash {
          stroke-dasharray: 4 4;
          animation: wfDashFlow 1.1s linear infinite;
        }
        .wf-packet-x {
          animation: wfPacketX 1.4s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
        .wf-packet-y {
          animation: wfPacketY 1.4s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
        .wf-active-node {
          animation: wfPulseGlow 2.4s ease-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .wf-dash,
          .wf-packet-x,
          .wf-packet-y,
          .wf-active-node {
            animation: none !important;
          }
        }
      `}</style>

      {/* Mobile Quick-Jump Bar */}
      <nav
        aria-label="Workflow sections"
        className="flex lg:hidden items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1"
      >
        {[
          { href: '#wf-canvas', label: 'Flow Map' },
          { href: '#wf-queue', label: `Queue (${workflowData?.topicQueue.total ?? 0})` },
          { href: '#wf-memory', label: 'Memory (.md)' },
          { href: '#wf-loops', label: '3 Loops' },
        ].map((item) => (
          <a
            key={item.href}
            href={item.href}
            className="px-3 py-1.5 rounded-full bg-white border border-[#E5DFD3] text-[11px] font-semibold text-[#0B1F3A] whitespace-nowrap shrink-0 active:scale-[0.98] transition-transform"
          >
            {item.label}
          </a>
        ))}
      </nav>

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
            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
          >
            <RefreshIcon className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* 1. System Map Canvas (Page 9 Architecture) */}
      <section
        id="wf-canvas"
        className="rounded-2xl bg-white border border-[#E5DFD3] p-3.5 sm:p-6 space-y-4 sm:space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#EFEAE0] pb-4">
          <div className="space-y-1">
            <span className="font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
              The Complete System Map · 4 Named Graphs + Shared Memory Hub
            </span>
            <h1 className="font-serif text-xl sm:text-2xl font-bold text-[#0B1F3A]">
              How all 4 named graphs work together
            </h1>
            <p className="text-xs sm:text-sm text-[#475569] max-w-3xl">
              Watch how signals move across each bounded LangGraph layer. Tap any card to pause and inspect its
              live telemetry, handoffs, and governance rules.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsFlowPlaying((p) => !p)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                isFlowPlaying
                  ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                  : 'bg-[#F7F4EE] text-[#0B1F3A] border-[#E5DFD3] hover:bg-[#EFEAE0]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isFlowPlaying ? 'bg-[#D9603B] animate-pulse' : 'bg-[#94A3B8]'
                }`}
              />
              <span>{isFlowPlaying ? 'Live Flow: ON' : 'Play Flow'}</span>
            </button>
            <span className="font-mono text-[11px] px-2.5 py-1.5 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A]">
              {totalLiveRoutes} routes · {totalGuideRoutes} guides
            </span>
          </div>
        </div>

        {/* Live Animated Signal Ticker Bar */}
        <div className="rounded-xl bg-[#0B1F3A] text-white px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[#D9603B] text-white shrink-0">
              LAYER {activeStage.step}
            </span>
            <p className="text-xs font-medium text-[#F7F4EE] truncate">
              <strong className="text-white">{activeStage.label}:</strong>{' '}
              <span className="text-[#CBD5E1]">{activeStage.signalText}</span>
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {FLOW_STAGES.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                aria-label={`Jump to ${st.label}`}
                onClick={() => {
                  setFlowStepIdx(idx);
                  setSelectedNode(st.id);
                }}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  idx === flowStepIdx ? 'w-6 bg-[#D9603B]' : 'w-2 bg-white/30 hover:bg-white/60'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Visual Topology Grid */}
        <div className="rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] p-3 sm:p-5 space-y-3 sm:space-y-4">
          {/* Top Row: Graph 3 -> Graph 1 -> Graph 2 */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr_auto_1fr] gap-2.5 lg:gap-3 items-stretch">
            {/* GRAPH 3 */}
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => handleSelectNode('graph3')}
                className={`w-full text-left rounded-xl bg-[#0B1F3A] text-white p-4 flex flex-col justify-between gap-3 flex-1 ${nodeCardClasses(
                  'graph3'
                )}`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#F08A68]">
                      <span className="px-1.5 py-0.5 rounded bg-white/15 text-white">01</span>
                      Graph 3 · On Deploy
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
                  <span className="text-[#F08A68]">Tap to inspect</span>
                </div>
              </button>
              {selectedNode === 'graph3' && (
                <div className="lg:hidden rounded-xl bg-white border border-[#D9603B]/40 p-3.5 shadow-sm">
                  {renderInspectorContent('graph3')}
                </div>
              )}
            </div>

            {/* Animated Connector: Graph 3 -> Graph 1 */}
            <div className="flex lg:flex-col items-center justify-center gap-2 py-0.5 lg:px-1">
              <span
                className={`font-mono text-[10px] font-semibold px-2.5 py-0.5 rounded-full border whitespace-nowrap transition-colors ${
                  activeStage.id === 'graph3' && isFlowPlaying
                    ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                    : 'bg-white text-[#0B1F3A] border-[#E5DFD3]'
                }`}
              >
                Skip broken
              </span>
              {/* Desktop horizontal animated rail */}
              <svg
                aria-hidden="true"
                className="hidden lg:block w-10 h-5 text-[#0B1F3A] shrink-0"
                viewBox="0 0 40 20"
                fill="none"
              >
                <path
                  d="M2 10H34"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  className={isFlowPlaying ? 'wf-dash' : ''}
                />
                <path
                  d="M29 5L35 10L29 15"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {isFlowPlaying && (
                  <circle cx="4" cy="10" r="3" fill="#D9603B" className="wf-packet-x" />
                )}
              </svg>
              {/* Mobile vertical animated rail */}
              <svg
                aria-hidden="true"
                className="lg:hidden w-5 h-7 text-[#0B1F3A] shrink-0"
                viewBox="0 0 20 28"
                fill="none"
              >
                <path
                  d="M10 2V23"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  className={isFlowPlaying ? 'wf-dash' : ''}
                />
                <path
                  d="M5 18L10 24L15 18"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {isFlowPlaying && (
                  <circle cx="10" cy="4" r="3" fill="#D9603B" className="wf-packet-y" />
                )}
              </svg>
            </div>

            {/* GRAPH 1 */}
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => handleSelectNode('graph1')}
                className={`w-full text-left rounded-xl bg-[#D9603B] text-white p-4 flex flex-col justify-between gap-3 flex-1 ${nodeCardClasses(
                  'graph1'
                )}`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#FFE8DF]">
                      <span className="px-1.5 py-0.5 rounded bg-[#0B1F3A]/30 text-white">02</span>
                      Graph 1 · Daily 03:30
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
                  <span>
                    {g1Validated} validated · {cooldownRoutes.length} cooldown
                  </span>
                </div>
              </button>
              {selectedNode === 'graph1' && (
                <div className="lg:hidden rounded-xl bg-white border border-[#D9603B]/40 p-3.5 shadow-sm">
                  {renderInspectorContent('graph1')}
                </div>
              )}
            </div>

            {/* Animated Connector: Graph 1 -> Graph 2 */}
            <div className="flex lg:flex-col items-center justify-center gap-2 py-0.5 lg:px-1">
              <span
                className={`font-mono text-[10px] font-semibold px-2.5 py-0.5 rounded-full border whitespace-nowrap transition-colors ${
                  activeStage.id === 'graph1' && isFlowPlaying
                    ? 'bg-[#D9603B] text-white border-[#D9603B]'
                    : 'bg-[#FDF2EE] text-[#D9603B] border-[#F3C4B5]'
                }`}
              >
                Missing topic ({qCounts.QUEUED})
              </span>
              <svg
                aria-hidden="true"
                className="hidden lg:block w-10 h-5 text-[#D9603B] shrink-0"
                viewBox="0 0 40 20"
                fill="none"
              >
                <path
                  d="M2 10H34"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  className={isFlowPlaying ? 'wf-dash' : ''}
                />
                <path
                  d="M29 5L35 10L29 15"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {isFlowPlaying && (
                  <circle cx="4" cy="10" r="3" fill="#0B1F3A" className="wf-packet-x" />
                )}
              </svg>
              <svg
                aria-hidden="true"
                className="lg:hidden w-5 h-7 text-[#D9603B] shrink-0"
                viewBox="0 0 20 28"
                fill="none"
              >
                <path
                  d="M10 2V23"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  className={isFlowPlaying ? 'wf-dash' : ''}
                />
                <path
                  d="M5 18L10 24L15 18"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {isFlowPlaying && (
                  <circle cx="10" cy="4" r="3" fill="#0B1F3A" className="wf-packet-y" />
                )}
              </svg>
            </div>

            {/* GRAPH 2 */}
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => handleSelectNode('graph2')}
                className={`w-full text-left rounded-xl bg-white text-[#0B1F3A] border-2 border-[#D9603B] p-4 flex flex-col justify-between gap-3 flex-1 ${nodeCardClasses(
                  'graph2'
                )}`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
                      <span className="px-1.5 py-0.5 rounded bg-[#D9603B] text-white">03</span>
                      Graph 2 · Mon &amp; Thu
                    </span>
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#FDF2EE] text-[#D9603B] border border-[#F3C4B5] font-bold">
                      V2 LIVE
                    </span>
                  </div>
                  <h2 className="font-serif text-base font-bold leading-snug text-[#0B1F3A]">
                    Research &amp; New Page Publisher
                  </h2>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    Researches missing UK topics (GSC + HMRC EIM + GOV.UK), checks duplicates, drafts guides +
                    human PR sign-off.
                  </p>
                </div>
                <div className="pt-2 border-t border-[#EFEAE0] flex items-center justify-between font-mono text-[11px] text-[#0B1F3A]">
                  <span>{activeQueueCount} active queue</span>
                  <span className="text-[#D9603B] font-semibold">{qCounts.AWAITING_SIGN_OFF} awaiting PR</span>
                </div>
              </button>
              {selectedNode === 'graph2' && (
                <div className="lg:hidden rounded-xl bg-white border border-[#D9603B]/40 p-3.5 shadow-sm">
                  {renderInspectorContent('graph2')}
                </div>
              )}
            </div>
          </div>

          {/* Mobile Animated Connector to Hub */}
          <div className="flex lg:hidden items-center justify-center gap-2 py-0.5">
            <span className="font-mono text-[10px] font-semibold text-[#0B1F3A] bg-white px-2.5 py-0.5 rounded-full border border-[#E5DFD3]">
              Outcomes · Day 0 Cohorts · Feedback
            </span>
            <svg
              aria-hidden="true"
              className="w-5 h-7 text-[#0B1F3A] shrink-0"
              viewBox="0 0 20 28"
              fill="none"
            >
              <path
                d="M10 2V23"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                className={isFlowPlaying ? 'wf-dash' : ''}
              />
              <path
                d="M5 18L10 24L15 18"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {isFlowPlaying && (
                <circle cx="10" cy="4" r="3" fill="#D9603B" className="wf-packet-y" />
              )}
            </svg>
          </div>

          {/* Desktop Vertical Handoff Connectors Row */}
          <div className="hidden lg:grid grid-cols-3 gap-6 px-4 py-1 text-[10px] font-mono">
            <div className="flex items-center justify-center gap-2 text-[#0B1F3A]">
              <svg aria-hidden="true" className="w-4 h-7 text-[#0B1F3A]" viewBox="0 0 16 28" fill="none">
                <path
                  d="M8 1V24"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  className={isFlowPlaying ? 'wf-dash' : ''}
                />
                <path
                  d="M3 19L8 25L13 19"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="bg-white px-2 py-0.5 rounded border border-[#E5DFD3]">Health flags</span>
            </div>

            <div className="flex items-center justify-center gap-4">
              <div className="flex items-center gap-1.5 text-[#D9603B]">
                <svg aria-hidden="true" className="w-4 h-7 text-[#D9603B]" viewBox="0 0 16 28" fill="none">
                  <path
                    d="M8 26V4"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    className={isFlowPlaying ? 'wf-dash' : ''}
                  />
                  <path
                    d="M3 9L8 3L13 9"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span className="bg-[#FDF2EE] px-2 py-0.5 rounded border border-[#F3C4B5]">
                  Cooldowns &amp; weights
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[#0B1F3A]">
                <svg aria-hidden="true" className="w-4 h-7 text-[#0B1F3A]" viewBox="0 0 16 28" fill="none">
                  <path
                    d="M8 1V24"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    className={isFlowPlaying ? 'wf-dash' : ''}
                  />
                  <path
                    d="M3 19L8 25L13 19"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span className="bg-white px-2 py-0.5 rounded border border-[#E5DFD3]">Outcomes</span>
              </div>
            </div>

            <div className="flex items-center justify-center gap-3">
              <div className="flex items-center gap-1.5 text-[#0B1F3A]">
                <svg aria-hidden="true" className="w-4 h-7 text-[#0B1F3A]" viewBox="0 0 16 28" fill="none">
                  <path
                    d="M8 1V24"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    className={isFlowPlaying ? 'wf-dash' : ''}
                  />
                  <path
                    d="M3 19L8 25L13 19"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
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
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 sm:gap-4 items-stretch">
            {/* SHARED MEMORY HUB */}
            <div className="lg:col-span-2 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => handleSelectNode('hub')}
                className={`w-full text-left rounded-xl bg-[#0B1F3A] text-white p-4 sm:p-5 flex flex-col justify-between gap-4 flex-1 ${nodeCardClasses(
                  'hub'
                )}`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#F08A68]">
                      <span className="px-1.5 py-0.5 rounded bg-white/15 text-white">HUB</span>
                      Shared Memory Hub (Supabase) · Continuous
                    </span>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white/10 text-white">
                      {dataSource === 'supabase' ? 'SUPABASE LIVE' : 'LOCAL FALLBACK'}
                    </span>
                  </div>
                  <h2 className="font-serif text-lg font-bold">SEO Learning &amp; Safety Hub</h2>
                  <p className="text-xs text-[#CBD5E1] leading-relaxed">
                    Single source of truth coordinating existing-page outcomes, 28-day cooldowns, Graph 2 topic
                    queue, new-page Day 0–28 launch cohorts, and strategy learner weights (0.4x to 2.4x).
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  <div className="rounded-lg bg-white/5 border border-white/10 p-2.5">
                    <span className="block font-mono text-[10px] uppercase text-[#94A3B8]">Outcomes</span>
                    <span className="block font-mono tabular-nums text-base font-bold text-white mt-0.5">
                      {outcomesLedger.length}
                    </span>
                  </div>
                  <div className="rounded-lg bg-white/5 border border-white/10 p-2.5">
                    <span className="block font-mono text-[10px] uppercase text-[#94A3B8]">28d Locks</span>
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
                    <span className="block font-mono text-[10px] uppercase text-[#94A3B8]">Cohorts</span>
                    <span className="block font-mono tabular-nums text-base font-bold text-white mt-0.5">
                      {workflowData?.launchCohorts.total ?? 0}
                    </span>
                  </div>
                </div>
              </button>
              {selectedNode === 'hub' && (
                <div className="lg:hidden rounded-xl bg-white border border-[#D9603B]/40 p-3.5 shadow-sm">
                  {renderInspectorContent('hub')}
                </div>
              )}
            </div>

            {/* GRAPH 4 */}
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => handleSelectNode('graph4')}
                className={`w-full text-left rounded-xl bg-white text-[#0B1F3A] border-2 border-dashed border-[#94A3B8] p-4 sm:p-5 flex flex-col justify-between gap-3 flex-1 ${nodeCardClasses(
                  'graph4'
                )}`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#64748B]">
                      <span className="px-1.5 py-0.5 rounded bg-[#EFEAE0] text-[#0B1F3A]">04</span>
                      Graph 4 · Monthly
                    </span>
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#F7F4EE] border border-[#CBD5E1] text-[#475569]">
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
              {selectedNode === 'graph4' && (
                <div className="lg:hidden rounded-xl bg-white border border-[#D9603B]/40 p-3.5 shadow-sm">
                  {renderInspectorContent('graph4')}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Desktop Node Inspector (Inline on mobile above) */}
        <div className="hidden lg:block rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] p-5">
          {renderInspectorContent(selectedNode)}
        </div>
      </section>

      {/* 2. Bottom Grid: Live Topic Queue (first on mobile!) + Karpathy Memory + 3 Learning Loops */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
        {/* Live Graph 2 Topic Queue (Placed prominently with Action Controls) */}
        <section
          id="wf-queue"
          className="rounded-2xl bg-white border border-[#E5DFD3] p-4 sm:p-5 space-y-4 lg:order-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEAE0] pb-3">
            <div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
                Graph 1 → Graph 2 Handoff
              </span>
              <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">Live Topic Queue</h2>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono tabular-nums text-xs px-2.5 py-1 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A] font-semibold">
                {workflowData?.topicQueue.total ?? 0} total
              </span>
              <button
                type="button"
                onClick={handleRunGscDiscovery}
                disabled={isDiscovering}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <PlayIcon className="w-3 h-3" />
                <span>{isDiscovering ? 'Scanning GSC…' : 'Scan GSC Gaps'}</span>
              </button>
            </div>
          </div>

          {/* Manual UK Topic Seed Bar */}
          <form onSubmit={handleSubmitManualTopic} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={manualQuery}
              onChange={(e) => setManualQuery(e.target.value)}
              placeholder="Seed a UK topic (e.g. garden leave settlement agreement uk)"
              className="flex-1 min-h-[40px] px-3 py-2 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3] text-xs text-[#0B1F3A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#D9603B]/40 focus:border-[#D9603B]"
            />
            <button
              type="submit"
              disabled={isAddingTopic || manualQuery.trim().length < 4}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#0B1F3A] hover:bg-[#16335C] text-white text-xs font-semibold shrink-0 transition-colors disabled:opacity-40"
            >
              {isAddingTopic ? 'Checking…' : '+ Queue Topic'}
            </button>
          </form>

          {queueFeedback && (
            <div
              role="status"
              className={`px-3.5 py-2.5 rounded-xl text-xs border space-y-1.5 ${
                queueFeedback.ok
                  ? 'bg-[#FDF2EE] border-[#F3C4B5] text-[#0B1F3A]'
                  : 'bg-[#F4E1DC] border-[#A8341F]/30 text-[#A8341F]'
              }`}
            >
              <p className="font-semibold">{queueFeedback.text}</p>
            </div>
          )}

          {/* Next Actions Strip when topics are queued */}
          {qCounts.QUEUED > 0 && (
            <div className="p-3.5 rounded-xl bg-[#0B1F3A] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold">
                  {qCounts.QUEUED} topic{qCounts.QUEUED === 1 ? '' : 's'} ready for Graph 2 drafting
                </p>
                <p className="text-[11px] text-[#CBD5E1]">
                  Auto-runs Mon &amp; Thu 07:00 UTC (opens a review-required PR), or trigger a run now:
                </p>
              </div>
              <a
                href="https://github.com/digitallyswift-art/settlementcheck/actions/workflows/graph2-research-publisher.yml"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[38px] px-3.5 py-2 rounded-lg bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
              >
                <PlayIcon className="w-3 h-3" />
                <span>Run Graph 2 Now</span>
                <ExternalLinkIcon className="w-3 h-3" />
              </a>
            </div>
          )}

          {!workflowData || workflowData.topicQueue.items.length === 0 ? (
            <div className="p-4 rounded-xl bg-[#F7F4EE] border border-dashed border-[#CBD5E1] text-xs text-[#475569] space-y-1.5">
              <p className="font-semibold text-[#0B1F3A]">No missing topics queued yet</p>
              <p className="leading-relaxed">
                Click <strong className="text-[#D9603B]">Scan GSC Gaps</strong> above to mine live 28-day Google
                Search Console queries with no dedicated UK guide, or type a custom UK topic to queue it with
                automatic duplicate checking.
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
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
                        <p className="font-mono text-[10px] text-[#64748B] truncate">/guides/{item.slug}/</p>
                      </div>
                      <span
                        className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded border shrink-0 ${badge.style}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-[#475569]">
                      <span>
                        Score {item.priority_score} · {item.impressions_28d} impr · {item.clicks_28d} clicks ·{' '}
                        {item.source}
                      </span>
                      <div className="flex items-center gap-2">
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
                        {item.status === 'QUEUED' && (
                          <button
                            type="button"
                            disabled={dismissingSlug === item.slug}
                            onClick={async () => {
                              setDismissingSlug(item.slug);
                              try {
                                const res = await onDismissTopic(item.slug);
                                setQueueFeedback({ ok: res.success, text: res.message });
                              } finally {
                                setDismissingSlug(null);
                              }
                            }}
                            className="px-2 py-0.5 rounded bg-white border border-[#E5DFD3] text-[#64748B] hover:text-[#A8341F] hover:border-[#A8341F]/40 transition-colors disabled:opacity-40"
                          >
                            {dismissingSlug === item.slug ? '…' : 'Dismiss'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 3 Closed Learning Loops */}
          <div id="wf-loops" className="pt-3 border-t border-[#EFEAE0] space-y-2.5">
            <div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
                Continuous Improvement Governance
              </span>
              <h3 className="font-serif text-base font-bold text-[#0B1F3A]">3 Closed Learning Loops</h3>
            </div>
            <ol className="space-y-2 text-xs">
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
                  Records Day 0 cohorts, pings IndexNow, measures human edit distance, and opens a lightweight{' '}
                  <code className="font-mono text-[#0B1F3A]">graph-2-memory-digest</code> PR for approval.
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
          </div>
        </section>

        {/* Karpathy Living Markdown Memory Panel */}
        <section
          id="wf-memory"
          className="rounded-2xl bg-white border border-[#E5DFD3] p-4 sm:p-5 space-y-4 lg:order-1"
        >
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#EFEAE0] pb-3">
            <div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
                Karpathy-Style Living Memory · data/agent-memory/graph2/
              </span>
              <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">
                Bounded Markdown Memory Files
              </h2>
            </div>
            <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A]">
              {workflowData?.memory.totalTokens ?? 0} / {workflowData?.memory.totalBudget ?? 0} tok
            </span>
          </div>

          <div className="space-y-2.5">
            {(workflowData?.memory.files || []).map((file) => (
              <div
                key={file.key}
                className="rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-xs font-bold text-[#0B1F3A]">{file.filename}</span>
                    <span className="text-xs text-[#64748B] ml-2">{file.title}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`font-mono text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${
                        file.governance === 'HUMAN_ONLY'
                          ? 'bg-[#0B1F3A] text-white'
                          : 'bg-[#FDF2EE] text-[#D9603B] border border-[#F3C4B5]'
                      }`}
                    >
                      {file.governance === 'HUMAN_ONLY' ? 'Human-Owned Lock' : 'Auto-Digest PR'}
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-[#475569]">
                      {file.tokens}/{file.maxTokens} tok
                    </span>
                  </div>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#E5DFD3] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      file.utilizationPct >= 85 ? 'bg-[#D9603B]' : 'bg-[#0B1F3A]'
                    }`}
                    style={{ width: `${Math.max(4, file.utilizationPct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {(workflowData?.memory.budgetWarnings.length ?? 0) > 0 && (
            <div className="p-3 rounded-lg bg-[#FDF2EE] border border-[#F3C4B5] text-xs text-[#A8341F] space-y-1">
              <p className="font-semibold">Memory Compaction Warnings:</p>
              {workflowData?.memory.budgetWarnings.map((w, i) => (
                <p key={i}>• {w}</p>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
