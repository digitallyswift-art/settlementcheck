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

type SelectedNodeId = 'graph3' | 'graph1' | 'graph2' | 'hub';

interface FlowStage {
  id: SelectedNodeId;
  step: string;
  label: string;
  signalText: string;
}

const WALKTHROUGH_STAGES: FlowStage[] = [
  {
    id: 'graph3',
    step: '1/4',
    label: 'Technical Health Guard',
    signalText: 'CI gate audits live routes, trailing slashes & schema → Graph 1 skips broken pages',
  },
  {
    id: 'graph1',
    step: '2/4',
    label: 'Existing Page Optimiser',
    signalText: 'Daily GSC scan tunes existing CTR/FAQs → hands off unmapped UK topics to Graph 2',
  },
  {
    id: 'graph2',
    step: '3/4',
    label: 'Research & New Page Publisher',
    signalText: 'HMRC EIM + GOV.UK grounding → Loop 1 surgical patch → review-required PR',
  },
  {
    id: 'hub',
    step: '4/4',
    label: 'Shared Memory Hub & Loops',
    signalText: 'Tracks Day 0–28 launch cohorts, 28d cooldowns & Karpathy .md Auto-Digest PRs',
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
  onTriggerGraph2Draft: (slug?: string, query?: string) => Promise<{ success: boolean; message: string }>;
  onApprovePublishGuide: (
    prNumber: number,
    slug: string,
    prUrl: string
  ) => Promise<{ success: boolean; message: string; liveUrl?: string }>;
  onRejectGuide: (
    prNumber: number,
    slug: string,
    prUrl: string
  ) => Promise<{ success: boolean; message: string }>;
  onRequestGuideRevision: (
    branchName: string,
    slug: string,
    feedback: string,
    rememberInPlaybook: boolean
  ) => Promise<{ success: boolean; message: string }>;
}

const REVISION_PRESETS: Array<{ label: string; instruction: string }> = [
  {
    label: 'Warmer UK tone',
    instruction: 'Make the opening and headings warmer, calmer, and more reassuring for a stressed UK employee.',
  },
  {
    label: 'Add worked £ example',
    instruction: 'Add a clear worked UK £ example showing how tax-free compensation, notice pay, and statutory figures fit together.',
  },
  {
    label: 'Shorten intro',
    instruction: 'Tighten the introduction and Answer-First summary so busy readers get the key UK rule in 2 crisp sentences.',
  },
  {
    label: 'Stronger FAQs',
    instruction: 'Add 2 practical, real-world employee FAQs covering common worries people search for on this topic.',
  },
  {
    label: 'Clearer solicitor CTA',
    instruction: 'Make the explanation of the employer fee contribution under s.203(3) ERA 1996 and the calculator next step clearer.',
  },
];

const QUEUE_STATUS_LABELS: Record<string, { label: string; style: string }> = {
  QUEUED: {
    label: 'Queued',
    style: 'bg-[#FDF2EE] text-[#D9603B] border-[#F3C4B5]',
  },
  IN_PROGRESS: {
    label: 'Writing Draft',
    style: 'bg-[#0B1F3A] text-white border-[#0B1F3A]',
  },
  AWAITING_SIGN_OFF: {
    label: 'Ready to Review',
    style: 'bg-[#FDF2EE] text-[#0B1F3A] border-[#D9603B]',
  },
  DUPLICATE_REDIRECT_G1: {
    label: 'Covered by Existing Guide',
    style: 'bg-[#F7F4EE] text-[#475569] border-[#E5DFD3]',
  },
  PUBLISHED: {
    label: 'Published Live',
    style: 'bg-[#0B1F3A]/10 text-[#0B1F3A] border-[#0B1F3A]/20',
  },
  HUMAN_REJECTED: {
    label: 'Paused (90d)',
    style: 'bg-[#F4E1DC] text-[#A8341F] border-[#A8341F]/30',
  },
};

const COHORT_STATUS_LABELS: Record<string, { label: string; style: string }> = {
  INCUBATING: {
    label: 'Incubating (Day 0–27)',
    style: 'bg-[#FDF2EE] text-[#D9603B] border-[#F3C4B5]',
  },
  INDEX_ALERT: {
    label: 'Index Alert (Day 14)',
    style: 'bg-[#F4E1DC] text-[#A8341F] border-[#A8341F]/40',
  },
  GRADUATED_TO_G1: {
    label: 'Graduated → Graph 1',
    style: 'bg-[#0B1F3A] text-white border-[#0B1F3A]',
  },
  ARCHIVED: {
    label: 'Archived',
    style: 'bg-[#F7F4EE] text-[#64748B] border-[#E5DFD3]',
  },
};

function formatAgeShort(iso?: string | null): string {
  if (!iso) return 'Never';
  const ms = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(ms) || ms < 0) return 'Just now';
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 48) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function computeDaysSince(iso: string): number {
  const ms = Date.now() - new Date(iso).getTime();
  return Math.max(0, Math.floor(ms / (24 * 60 * 60 * 1000)));
}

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
  onTriggerGraph2Draft,
  onApprovePublishGuide,
  onRejectGuide,
  onRequestGuideRevision,
}: WorkflowMapTabProps) {
  const [selectedNode, setSelectedNode] = useState<SelectedNodeId>('graph2');
  // Explicit Walkthrough toggle (OFF by default so idle graphs never fake live execution)
  const [isWalkthroughPlaying, setIsWalkthroughPlaying] = useState(false);
  const [walkthroughIdx, setWalkthroughIdx] = useState(0);

  // Queue discovery & manual seed state
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [manualQuery, setManualQuery] = useState('');
  const [isAddingTopic, setIsAddingTopic] = useState(false);
  const [dismissingSlug, setDismissingSlug] = useState<string | null>(null);
  const [queueFeedback, setQueueFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Executive Editorial Review Desk state (zero-GitHub 1-click flow)
  const [isTriggeringDraft, setIsTriggeringDraft] = useState(false);
  const [draftingSlug, setDraftingSlug] = useState<string | null>(null);
  const [confirmPublishPr, setConfirmPublishPr] = useState<number | null>(null);
  const [publishingPr, setPublishingPr] = useState<number | null>(null);
  const [rejectingPr, setRejectingPr] = useState<number | null>(null);
  const [revisingPr, setRevisingPr] = useState<number | null>(null);
  const [revisionText, setRevisionText] = useState('');
  const [rememberInPlaybook, setRememberInPlaybook] = useState(false);
  const [isSubmittingRevision, setIsSubmittingRevision] = useState(false);
  const [editorialFeedback, setEditorialFeedback] = useState<{
    ok: boolean;
    text: string;
    liveUrl?: string;
  } | null>(null);

  useEffect(() => {
    if (!isWalkthroughPlaying) return;
    const id = window.setInterval(() => {
      setWalkthroughIdx((prev) => (prev + 1) % WALKTHROUGH_STAGES.length);
    }, 2800);
    return () => window.clearInterval(id);
  }, [isWalkthroughPlaying]);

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
  const canControlGithub = workflowData?.editorial?.canControlGithub ?? false;
  const activeGraph2Run = workflowData?.editorial?.activeGraph2Run ?? null;
  const pendingGuideReviews = workflowData?.editorial?.pendingGuideReviews ?? [];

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
  const cohorts = workflowData?.launchCohorts.items ?? [];
  const g2Run = workflowData?.graph2LatestRun ?? null;

  // Real operational freshness for Graph 1
  const g1LastRunIso = latestTelemetry?.timestamp || recentRuns[0]?.createdAt || null;
  const g1AgeHours = g1LastRunIso
    ? (Date.now() - new Date(g1LastRunIso).getTime()) / (1000 * 60 * 60)
    : null;
  const g1Badge =
    g1AgeHours === null
      ? { label: 'NO RUN YET', stale: true }
      : g1AgeHours > 36
      ? { label: `STALE · ${formatAgeShort(g1LastRunIso)}`, stale: true }
      : { label: `HEALTHY · ${formatAgeShort(g1LastRunIso)}`, stale: false };

  // Real operational state for Graph 2
  const g2Badge =
    qCounts.AWAITING_SIGN_OFF > 0
      ? { label: `PR SIGN-OFF (${qCounts.AWAITING_SIGN_OFF})`, urgent: true }
      : qCounts.QUEUED > 0
      ? { label: `WORK QUEUED (${qCounts.QUEUED})`, urgent: true }
      : { label: 'IDLE · QUEUE EMPTY', urgent: false };

  const g1Validated = latestTelemetry?.execution?.validatedCount ?? recentRuns[0]?.validatedCount ?? 0;
  const g1LivePagesRead = latestTelemetry?.execution?.livePagesRead ?? recentRuns[0]?.livePagesRead ?? 0;
  const strategyWeightsCount = Object.keys(learnedProfile?.strategyWeights || {}).length;

  // Data-driven connector activity: edges only animate when real data is moving OR walkthrough is active
  const edgeG3ToG1Active = isWalkthroughPlaying || (g1AgeHours !== null && g1AgeHours <= 36);
  const edgeG1ToG2Active = isWalkthroughPlaying || qCounts.QUEUED > 0 || qCounts.IN_PROGRESS > 0;
  const edgeHubFeedbackActive =
    isWalkthroughPlaying || cooldownRoutes.length > 0 || strategyWeightsCount > 0;
  const edgeG2ToHubActive =
    isWalkthroughPlaying || cohortCounts.INCUBATING > 0 || qCounts.AWAITING_SIGN_OFF > 0;

  const activeWalkthroughStage = WALKTHROUGH_STAGES[walkthroughIdx];
  const isNodeHighlighted = (id: SelectedNodeId) =>
    isWalkthroughPlaying && activeWalkthroughStage.id === id;

  const handleSelectNode = (id: SelectedNodeId) => {
    setSelectedNode(id);
    const idx = WALKTHROUGH_STAGES.findIndex((s) => s.id === id);
    if (idx >= 0) setWalkthroughIdx(idx);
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
    const pulsing = isNodeHighlighted(id);
    if (isSelected && pulsing) return 'ring-2 ring-offset-2 ring-[#D9603B] shadow-lg wf-active-node';
    if (isSelected) return 'ring-2 ring-offset-2 ring-[#D9603B] shadow-md';
    if (pulsing) return 'ring-2 ring-[#D9603B]/70 shadow-md wf-active-node';
    return 'hover:shadow-md transition-all duration-200';
  };

  const renderInspectorContent = (nodeId: SelectedNodeId) => {
    if (nodeId === 'graph3') {
      return (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
              Node Inspector · Layer 01 · Graph 3 (CI Build Gate)
            </span>
            <h3 className="font-serif text-base sm:text-lg font-bold text-[#0B1F3A]">
              Technical SEO &amp; Health Guard
            </h3>
            <p className="text-xs text-[#475569] leading-relaxed">
              Runs deterministic <code className="font-mono text-[#0B1F3A]">npm run verify</code> on every push
              and PR across <strong className="text-[#0B1F3A]">{totalLiveRoutes} live routes</strong> (
              <strong className="text-[#0B1F3A]">{totalGuideRoutes} guides</strong>), blocking broken links,
              missing trailing slashes, US terminology, and unverified legal claims before deploy.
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
              Node Inspector · Layer 02 · Graph 1 ({g1Badge.label})
            </span>
            <h3 className="font-serif text-base sm:text-lg font-bold text-[#0B1F3A]">
              Existing Page Optimiser (Daily 03:30 UTC)
            </h3>
            <p className="text-xs text-[#475569] leading-relaxed">
              Latest run read <strong className="text-[#0B1F3A]">{g1LivePagesRead} live pages</strong> and
              validated <strong className="text-[#0B1F3A]">{g1Validated} packages</strong> (
              {pendingDecisionsCount} pending review, {cooldownRoutes.length} routes locked on 28-day cooldown).
              Unmapped UK queries automatically hand off into Graph 2&apos;s{' '}
              <code className="font-mono text-[#0B1F3A]">seo_topic_queue</code>.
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
        <div className="space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="space-y-1 max-w-3xl">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
                Node Inspector · Layer 03 · Graph 2 ({g2Badge.label})
              </span>
              <h3 className="font-serif text-base sm:text-lg font-bold text-[#0B1F3A]">
                Research &amp; New Page Publisher (Mon &amp; Thu 07:00 UTC)
              </h3>
              <p className="text-xs text-[#475569] leading-relaxed">
                Grounded in GSC + HMRC Employment Income Manual + verified{' '}
                <code className="font-mono text-[#0B1F3A]">legislation.gov.uk</code> / ACAS registry. Every new
                guide opens a review-required PR (<code className="font-mono text-[#0B1F3A]">needs-human-signoff</code>)
                and is never auto-merged.
              </p>
            </div>
            <a
              href="https://github.com/digitallyswift-art/settlementcheck/actions/workflows/graph2-research-publisher.yml"
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 self-start md:self-center"
            >
              <PlayIcon className="w-3 h-3" />
              <span>Run Graph 2 Workflow</span>
              <ExternalLinkIcon className="w-3 h-3" />
            </a>
          </div>

          {/* Live Graph 2 Execution Telemetry Strip (replaces static build checklist) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="rounded-lg bg-white border border-[#E5DFD3] p-2.5">
              <span className="block font-mono text-[10px] uppercase text-[#64748B]">Last Run</span>
              <span className="block font-mono text-xs font-bold text-[#0B1F3A] mt-0.5">
                {g2Run ? formatAgeShort(g2Run.timestamp) : 'Not run yet'}
              </span>
            </div>
            <div className="rounded-lg bg-white border border-[#E5DFD3] p-2.5">
              <span className="block font-mono text-[10px] uppercase text-[#64748B]">Queued / PR</span>
              <span className="block font-mono tabular-nums text-xs font-bold text-[#D9603B] mt-0.5">
                {qCounts.QUEUED} queued · {qCounts.AWAITING_SIGN_OFF} PR
              </span>
            </div>
            <div className="rounded-lg bg-white border border-[#E5DFD3] p-2.5">
              <span className="block font-mono text-[10px] uppercase text-[#64748B]">Loop 1 Patches</span>
              <span className="block font-mono tabular-nums text-xs font-bold text-[#0B1F3A] mt-0.5">
                {g2Run ? `${g2Run.totalPatchRetries} retries` : '0 retries'}
              </span>
            </div>
            <div className="rounded-lg bg-white border border-[#E5DFD3] p-2.5">
              <span className="block font-mono text-[10px] uppercase text-[#64748B]">Published</span>
              <span className="block font-mono tabular-nums text-xs font-bold text-[#0B1F3A] mt-0.5">
                {qCounts.PUBLISHED} live · {qCounts.HUMAN_REJECTED} dismissed
              </span>
            </div>
          </div>
        </div>
      );
    }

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
            Live state: <strong className="text-[#0B1F3A]">{outcomesLedger.length}</strong> tracked outcomes,{' '}
            <strong className="text-[#0B1F3A]">{cooldownRoutes.length}</strong> active 28-day cooldowns,{' '}
            <strong className="text-[#0B1F3A]">{strategyWeightsCount}</strong> strategy weights, and{' '}
            <strong className="text-[#0B1F3A]">{cohorts.length}</strong> launch cohorts ({cohortCounts.INCUBATING}{' '}
            incubating, {cohortCounts.INDEX_ALERT} index alerts, {cohortCounts.GRADUATED_TO_G1} graduated to Graph 1).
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
          { href: '#wf-review-desk', label: `Review (${pendingGuideReviews.length})` },
          { href: '#wf-queue', label: `Queue (${qCounts.QUEUED})` },
          { href: '#wf-canvas', label: 'Flow Map' },
          { href: '#wf-cohorts', label: `Cohorts (${cohorts.length})` },
          { href: '#wf-memory', label: 'Memory (.md)' },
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

      {/* Executive Editorial Review Desk: Review, Preview & Publish directly inside Cockpit */}
      <section
        id="wf-review-desk"
        className="rounded-2xl bg-white border-2 border-[#0B1F3A]/15 shadow-sm p-4 sm:p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EFEAE0] pb-3.5">
          <div>
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
              New Guides · Review &amp; Publish Desk
            </span>
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#0B1F3A]">
              {pendingGuideReviews.length > 0
                ? `${pendingGuideReviews.length} New UK Guide${pendingGuideReviews.length === 1 ? '' : 's'} Ready for Your Review`
                : 'New Guide Review Desk'}
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Preview newly drafted UK guides on their live Vercel link and publish or pause in one click. No GitHub needed.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {qCounts.QUEUED > 0 && canControlGithub && (
              <button
                type="button"
                disabled={isTriggeringDraft || Boolean(activeGraph2Run)}
                onClick={async () => {
                  setIsTriggeringDraft(true);
                  setEditorialFeedback(null);
                  try {
                    const res = await onTriggerGraph2Draft();
                    setEditorialFeedback({ ok: res.success, text: res.message });
                  } finally {
                    setIsTriggeringDraft(false);
                  }
                }}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <PlayIcon className="w-3.5 h-3.5" />
                <span>
                  {isTriggeringDraft || activeGraph2Run ? 'Drafting Guide…' : 'Draft Next Guide'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Live drafting progress banner */}
        {activeGraph2Run && (
          <div className="p-4 rounded-xl bg-[#0B1F3A] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <RefreshIcon className="w-4 h-4 text-[#D9603B] animate-spin shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="text-xs font-semibold">
                  Writing your new UK guide and running all 7 legal &amp; brand checks…
                </p>
                <p className="text-[11px] text-[#CBD5E1]">
                  Usually takes 1 to 2 minutes. This page refreshes automatically every 15 seconds until your live preview is ready.
                </p>
              </div>
            </div>
            <span className="font-mono text-[10px] font-bold uppercase px-2.5 py-1 rounded-full bg-white/10 text-[#F7F4EE] self-start sm:self-center shrink-0">
              {activeGraph2Run.status === 'queued' ? 'Starting' : 'Drafting'}
            </span>
          </div>
        )}

        {/* Action feedback banner */}
        {editorialFeedback && (
          <div
            role="status"
            className={`px-4 py-3 rounded-xl text-xs border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
              editorialFeedback.ok
                ? 'bg-[#FDF2EE] border-[#F3C4B5] text-[#0B1F3A]'
                : 'bg-[#F4E1DC] border-[#A8341F]/30 text-[#A8341F]'
            }`}
          >
            <p className="font-semibold">{editorialFeedback.text}</p>
            {editorialFeedback.liveUrl && (
              <a
                href={editorialFeedback.liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#D9603B] hover:underline font-semibold inline-flex items-center gap-1 shrink-0"
              >
                <span>Open Live Guide</span>
                <ExternalLinkIcon className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        )}

        {/* Pending Guide Review Cards */}
        {pendingGuideReviews.length > 0 ? (
          <div className="space-y-3">
            {pendingGuideReviews.map((review) => {
              const isPublishing = publishingPr === review.prNumber;
              const isRejecting = rejectingPr === review.prNumber;
              const isConfirming = confirmPublishPr === review.prNumber;
              return (
                <div
                  key={review.prNumber}
                  className="p-4 sm:p-5 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] space-y-3.5"
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#FDF2EE] text-[#D9603B] border border-[#F3C4B5]">
                          Ready for Your Sign-Off
                        </span>
                        <span className="font-mono text-[10px] text-[#64748B]">
                          Drafted {formatAgeShort(review.updatedAt)}
                        </span>
                      </div>
                      <h3 className="font-serif text-base sm:text-lg font-bold text-[#0B1F3A]">
                        {review.title}
                      </h3>
                      <p className="font-mono text-[11px] text-[#475569] break-all">
                        settlementcheck.co.uk{review.targetPath}
                      </p>
                    </div>

                    {/* Quality verification chips */}
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <span className="font-mono text-[10px] font-semibold px-2.5 py-1 rounded-md bg-white border border-[#E5DFD3] text-[#0B1F3A]">
                        7/7 Legal &amp; Brand Gates Passed
                      </span>
                      {review.authenticityScore !== null && (
                        <span className="font-mono text-[10px] font-semibold px-2.5 py-1 rounded-md bg-white border border-[#E5DFD3] text-[#0B1F3A]">
                          Quality {review.authenticityScore}/100
                        </span>
                      )}
                      {review.criticScore !== null && (
                        <span className="font-mono text-[10px] font-semibold px-2.5 py-1 rounded-md bg-white border border-[#E5DFD3] text-[#0B1F3A]">
                          Legal Review {review.criticScore}/100
                        </span>
                      )}
                      {review.wordCount !== null && (
                        <span className="font-mono text-[10px] px-2.5 py-1 rounded-md bg-white border border-[#E5DFD3] text-[#475569]">
                          {review.wordCount.toLocaleString()} words
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Primary Action Row: Preview -> Request Edits -> Approve & Publish -> Reject */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-[#E5DFD3]">
                    <div className="flex flex-wrap items-center gap-2">
                      {review.previewUrl ? (
                        <a
                          href={review.previewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[42px] px-4 py-2 rounded-lg bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors shadow-sm"
                        >
                          <span>Preview Live Guide</span>
                          <ExternalLinkIcon className="w-3.5 h-3.5" />
                        </a>
                      ) : (
                        <span className="min-h-[42px] px-4 py-2 rounded-lg bg-white border border-[#E5DFD3] text-[#475569] text-xs font-semibold inline-flex items-center gap-2">
                          <RefreshIcon className="w-3.5 h-3.5 animate-spin text-[#D9603B]" />
                          <span>
                            {review.previewStatus === 'building'
                              ? 'Building Vercel preview (auto-refreshing)…'
                              : 'Preview link loading…'}
                          </span>
                        </span>
                      )}

                      <button
                        type="button"
                        disabled={isPublishing || isRejecting || Boolean(activeGraph2Run)}
                        onClick={() => {
                          if (revisingPr === review.prNumber) {
                            setRevisingPr(null);
                          } else {
                            setRevisingPr(review.prNumber);
                            setConfirmPublishPr(null);
                          }
                        }}
                        className={`min-h-[42px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors border disabled:opacity-50 ${
                          revisingPr === review.prNumber
                            ? 'bg-[#FDF2EE] border-[#D9603B] text-[#0B1F3A]'
                            : 'bg-white border-[#CBD5E1] text-[#0B1F3A] hover:border-[#0B1F3A]'
                        }`}
                      >
                        <span>
                          {revisingPr === review.prNumber ? 'Hide Edit Box' : 'Suggest Improvements'}
                        </span>
                      </button>

                      {isConfirming ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isPublishing}
                            onClick={async () => {
                              setPublishingPr(review.prNumber);
                              setEditorialFeedback(null);
                              try {
                                const res = await onApprovePublishGuide(
                                  review.prNumber,
                                  review.slug,
                                  review.prUrl
                                );
                                setEditorialFeedback({
                                  ok: res.success,
                                  text: res.message,
                                  liveUrl: res.liveUrl,
                                });
                                setConfirmPublishPr(null);
                              } finally {
                                setPublishingPr(null);
                              }
                            }}
                            className="min-h-[42px] px-4 py-2 rounded-lg bg-[#0B1F3A] hover:bg-[#16325B] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                          >
                            <span>{isPublishing ? 'Publishing…' : 'Yes, Publish Live Now'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={isPublishing}
                            onClick={() => setConfirmPublishPr(null)}
                            className="min-h-[42px] px-3 py-2 rounded-lg bg-white border border-[#E5DFD3] text-[#475569] text-xs font-semibold hover:text-[#0B1F3A]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isPublishing || isRejecting || Boolean(activeGraph2Run)}
                          onClick={() => {
                            setConfirmPublishPr(review.prNumber);
                            setRevisingPr(null);
                          }}
                          className="min-h-[42px] px-4 py-2 rounded-lg bg-[#0B1F3A] hover:bg-[#16325B] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                        >
                          <span>Approve &amp; Publish Live</span>
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isPublishing || isRejecting}
                      onClick={async () => {
                        setRejectingPr(review.prNumber);
                        setEditorialFeedback(null);
                        try {
                          const res = await onRejectGuide(
                            review.prNumber,
                            review.slug,
                            review.prUrl
                          );
                          setEditorialFeedback({ ok: res.success, text: res.message });
                        } finally {
                          setRejectingPr(null);
                        }
                      }}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-[#E5DFD3] text-[#64748B] hover:text-[#A8341F] hover:border-[#A8341F]/40 text-xs font-semibold transition-colors self-start sm:self-center disabled:opacity-50"
                    >
                      {isRejecting ? 'Rejecting…' : 'Reject (Pause 90d)'}
                    </button>
                  </div>

                  {/* Inline AI Co-Editor Revision Panel */}
                  {revisingPr === review.prNumber && (
                    <div className="p-4 rounded-xl bg-white border border-[#D9603B]/40 space-y-3">
                      <div className="space-y-1">
                        <p className="text-xs font-bold text-[#0B1F3A]">
                          Tell the AI Co-Editor what to improve
                        </p>
                        <p className="text-[11px] text-[#475569]">
                          Tap a quick suggestion below or type your own notes in plain English. The guide will be revised, re-checked against all 7 legal &amp; brand gates, and your Vercel preview link will update automatically.
                        </p>
                      </div>

                      {/* Quick 1-tap editorial presets */}
                      <div className="flex flex-wrap gap-1.5">
                        {REVISION_PRESETS.map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() =>
                              setRevisionText((prev) =>
                                prev.trim()
                                  ? `${prev.trim()} ${preset.instruction}`
                                  : preset.instruction
                              )
                            }
                            className="px-2.5 py-1 rounded-full bg-[#F7F4EE] hover:bg-[#FDF2EE] border border-[#E5DFD3] hover:border-[#D9603B] text-[11px] font-semibold text-[#0B1F3A] transition-colors"
                          >
                            + {preset.label}
                          </button>
                        ))}
                      </div>

                      <textarea
                        rows={3}
                        value={revisionText}
                        onChange={(e) => setRevisionText(e.target.value)}
                        placeholder="e.g. Add a worked £ example of Vento bands, make the intro calmer, and add an FAQ about recording workplace conversations."
                        className="w-full px-3 py-2.5 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3] text-xs text-[#0B1F3A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#D9603B]"
                      />

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <label className="inline-flex items-center gap-2 text-xs text-[#475569] cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={rememberInPlaybook}
                            onChange={(e) => setRememberInPlaybook(e.target.checked)}
                            className="rounded border-[#CBD5E1] text-[#D9603B] focus:ring-[#D9603B]"
                          />
                          <span>
                            Remember this preference for future guides (saves to Editorial Playbook)
                          </span>
                        </label>

                        <button
                          type="button"
                          disabled={isSubmittingRevision || revisionText.trim().length < 5}
                          onClick={async () => {
                            setIsSubmittingRevision(true);
                            setEditorialFeedback(null);
                            try {
                              const res = await onRequestGuideRevision(
                                review.branchName,
                                review.slug,
                                revisionText.trim(),
                                rememberInPlaybook
                              );
                              setEditorialFeedback({ ok: res.success, text: res.message });
                              if (res.success) {
                                setRevisionText('');
                                setRememberInPlaybook(false);
                                setRevisingPr(null);
                              }
                            } finally {
                              setIsSubmittingRevision(false);
                            }
                          }}
                          className="min-h-[40px] px-4 py-2 rounded-lg bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors disabled:opacity-40"
                        >
                          <span>
                            {isSubmittingRevision
                              ? 'Sending Revision…'
                              : 'Apply Edits & Update Preview'}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : !activeGraph2Run ? (
          <div className="p-4 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-[#475569]">
              {qCounts.QUEUED > 0
                ? `No guides waiting for review right now. You have ${qCounts.QUEUED} topic${qCounts.QUEUED === 1 ? '' : 's'} queued below. Click Draft Next Guide to generate your next UK guide with a live preview link.`
                : 'No guides waiting for review right now. Use Scan GSC Gaps or add a UK topic below to queue your next guide.'}
            </p>
            {!canControlGithub && (
              <span className="font-mono text-[10px] text-[#A8341F] shrink-0">
                Add GITHUB_DISPATCH_TOKEN in Vercel for 1-click cockpit publishing
              </span>
            )}
          </div>
        ) : null}
      </section>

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

      {/* 1. Operational System Map Canvas */}
      <section
        id="wf-canvas"
        className="rounded-2xl bg-white border border-[#E5DFD3] p-3.5 sm:p-6 space-y-4 sm:space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#EFEAE0] pb-4">
          <div className="space-y-1">
            <span className="font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
              Live Operational Topology · Active Connectors Animate Only When Work Exists
            </span>
            <h1 className="font-serif text-xl sm:text-2xl font-bold text-[#0B1F3A]">
              How the LangGraph fleet coordinates
            </h1>
            <p className="text-xs sm:text-sm text-[#475569] max-w-3xl">
              Real-time freshness, queue backlogs, and handoffs across Graph 3, Graph 1, Graph 2, and the
              Supabase Shared Memory Hub. Tap any node to inspect live metrics.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsWalkthroughPlaying((p) => !p)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                isWalkthroughPlaying
                  ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                  : 'bg-[#F7F4EE] text-[#0B1F3A] border-[#E5DFD3] hover:bg-[#EFEAE0]'
              }`}
            >
              <PlayIcon className="w-3 h-3" />
              <span>{isWalkthroughPlaying ? 'Stop Walkthrough' : 'Flow Walkthrough'}</span>
            </button>
            <span className="font-mono text-[11px] px-2.5 py-1.5 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A]">
              {totalLiveRoutes} routes · {totalGuideRoutes} guides
            </span>
          </div>
        </div>

        {/* Guided Walkthrough Ticker (only shown when Walkthrough mode is actively enabled) */}
        {isWalkthroughPlaying && (
          <div className="rounded-xl bg-[#0B1F3A] text-white px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[#D9603B] text-white shrink-0">
                WALKTHROUGH {activeWalkthroughStage.step}
              </span>
              <p className="text-xs font-medium text-[#F7F4EE] truncate">
                <strong className="text-white">{activeWalkthroughStage.label}:</strong>{' '}
                <span className="text-[#CBD5E1]">{activeWalkthroughStage.signalText}</span>
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {WALKTHROUGH_STAGES.map((st, idx) => (
                <button
                  key={st.id}
                  type="button"
                  aria-label={`Jump to ${st.label}`}
                  onClick={() => {
                    setWalkthroughIdx(idx);
                    setSelectedNode(st.id);
                  }}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    idx === walkthroughIdx ? 'w-6 bg-[#D9603B]' : 'w-2 bg-white/30 hover:bg-white/60'
                  }`}
                />
              ))}
            </div>
          </div>
        )}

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
                      Graph 3 · On Push / PR
                    </span>
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-white">
                      CI BUILD GATE
                    </span>
                  </div>
                  <h2 className="font-serif text-base font-bold leading-snug">
                    Technical SEO &amp; Health Guard
                  </h2>
                  <p className="text-xs text-[#CBD5E1] leading-relaxed">
                    Enforces link integrity, trailing slashes, noindex rules, and statutory guardrails before
                    deploy.
                  </p>
                </div>
                <div className="pt-2 border-t border-white/10 flex items-center justify-between font-mono text-[11px] text-[#E2E8F0]">
                  <span>{totalLiveRoutes} routes verified</span>
                  <span className="text-[#F08A68]">7 verify gates</span>
                </div>
              </button>
              {selectedNode === 'graph3' && (
                <div className="lg:hidden rounded-xl bg-white border border-[#D9603B]/40 p-3.5 shadow-sm">
                  {renderInspectorContent('graph3')}
                </div>
              )}
            </div>

            {/* Connector: Graph 3 -> Graph 1 */}
            <div className="flex lg:flex-col items-center justify-center gap-2 py-0.5 lg:px-1">
              <span className="font-mono text-[10px] font-semibold px-2.5 py-0.5 rounded-full border whitespace-nowrap bg-white text-[#0B1F3A] border-[#E5DFD3]">
                Skip broken
              </span>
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
                  className={edgeG3ToG1Active ? 'wf-dash' : ''}
                />
                <path
                  d="M29 5L35 10L29 15"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {edgeG3ToG1Active && (
                  <circle cx="4" cy="10" r="3" fill="#D9603B" className="wf-packet-x" />
                )}
              </svg>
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
                  className={edgeG3ToG1Active ? 'wf-dash' : ''}
                />
                <path
                  d="M5 18L10 24L15 18"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {edgeG3ToG1Active && (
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
                    <span
                      className={`font-mono text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                        g1Badge.stale
                          ? 'bg-[#0B1F3A] text-[#FFE8DF]'
                          : 'bg-[#0B1F3A]/25 text-white'
                      }`}
                    >
                      {g1Badge.label}
                    </span>
                  </div>
                  <h2 className="font-serif text-base font-bold leading-snug">
                    Existing Page Optimiser
                  </h2>
                  <p className="text-xs text-[#FFF1EC] leading-relaxed">
                    Tunes titles, FAQs &amp; internal links on existing pages using GSC + live-page reads.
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

            {/* Connector: Graph 1 -> Graph 2 (Pulses when topics are actually queued!) */}
            <div className="flex lg:flex-col items-center justify-center gap-2 py-0.5 lg:px-1">
              <span
                className={`font-mono text-[10px] font-semibold px-2.5 py-0.5 rounded-full border whitespace-nowrap transition-colors ${
                  qCounts.QUEUED > 0
                    ? 'bg-[#D9603B] text-white border-[#D9603B]'
                    : 'bg-white text-[#64748B] border-[#E5DFD3]'
                }`}
              >
                Missing topic ({qCounts.QUEUED})
              </span>
              <svg
                aria-hidden="true"
                className={`hidden lg:block w-10 h-5 shrink-0 ${
                  edgeG1ToG2Active ? 'text-[#D9603B]' : 'text-[#CBD5E1]'
                }`}
                viewBox="0 0 40 20"
                fill="none"
              >
                <path
                  d="M2 10H34"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  className={edgeG1ToG2Active ? 'wf-dash' : ''}
                />
                <path
                  d="M29 5L35 10L29 15"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {edgeG1ToG2Active && (
                  <circle cx="4" cy="10" r="3" fill="#0B1F3A" className="wf-packet-x" />
                )}
              </svg>
              <svg
                aria-hidden="true"
                className={`lg:hidden w-5 h-7 shrink-0 ${
                  edgeG1ToG2Active ? 'text-[#D9603B]' : 'text-[#CBD5E1]'
                }`}
                viewBox="0 0 20 28"
                fill="none"
              >
                <path
                  d="M10 2V23"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  className={edgeG1ToG2Active ? 'wf-dash' : ''}
                />
                <path
                  d="M5 18L10 24L15 18"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {edgeG1ToG2Active && (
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
                    <span
                      className={`font-mono text-[10px] px-1.5 py-0.5 rounded font-bold border ${
                        g2Badge.urgent
                          ? 'bg-[#FDF2EE] text-[#D9603B] border-[#F3C4B5]'
                          : 'bg-[#F7F4EE] text-[#64748B] border-[#E5DFD3]'
                      }`}
                    >
                      {g2Badge.label}
                    </span>
                  </div>
                  <h2 className="font-serif text-base font-bold leading-snug text-[#0B1F3A]">
                    Research &amp; New Page Publisher
                  </h2>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    HMRC EIM + GOV.UK grounding, Loop 1 surgical patching, and review-required PRs.
                  </p>
                </div>
                <div className="pt-2 border-t border-[#EFEAE0] flex items-center justify-between font-mono text-[11px] text-[#0B1F3A]">
                  <span>{activeQueueCount} active queue</span>
                  <span className="text-[#D9603B] font-semibold">
                    {g2Run ? `Last run ${formatAgeShort(g2Run.timestamp)}` : 'Ready for 1st run'}
                  </span>
                </div>
              </button>
              {selectedNode === 'graph2' && (
                <div className="lg:hidden rounded-xl bg-white border border-[#D9603B]/40 p-3.5 shadow-sm">
                  {renderInspectorContent('graph2')}
                </div>
              )}
            </div>
          </div>

          {/* Desktop Vertical Handoff Connectors Row */}
          <div className="hidden lg:grid grid-cols-3 gap-6 px-4 py-1 text-[10px] font-mono">
            <div className="flex items-center justify-center gap-2 text-[#0B1F3A]">
              <svg aria-hidden="true" className="w-4 h-7 text-[#0B1F3A]" viewBox="0 0 16 28" fill="none">
                <path d="M8 1V24" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                <path
                  d="M3 19L8 25L13 19"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="bg-white px-2 py-0.5 rounded border border-[#E5DFD3]">Verify gates</span>
            </div>

            <div className="flex items-center justify-center gap-4">
              <div className="flex items-center gap-1.5 text-[#D9603B]">
                <svg aria-hidden="true" className="w-4 h-7 text-[#D9603B]" viewBox="0 0 16 28" fill="none">
                  <path
                    d="M8 26V4"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    className={edgeHubFeedbackActive ? 'wf-dash' : ''}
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
                  Cooldowns ({cooldownRoutes.length}) &amp; weights
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[#0B1F3A]">
                <svg aria-hidden="true" className="w-4 h-7 text-[#0B1F3A]" viewBox="0 0 16 28" fill="none">
                  <path d="M8 1V24" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                  <path
                    d="M3 19L8 25L13 19"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span className="bg-white px-2 py-0.5 rounded border border-[#E5DFD3]">
                  Outcomes ({outcomesLedger.length})
                </span>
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
                    className={edgeG2ToHubActive ? 'wf-dash' : ''}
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
                  Day 0 cohorts ({cohortCounts.INCUBATING})
                </span>
              </div>
            </div>
          </div>

          {/* Full-Width Shared Memory Hub */}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => handleSelectNode('hub')}
              className={`w-full text-left rounded-xl bg-[#0B1F3A] text-white p-4 sm:p-5 flex flex-col justify-between gap-4 ${nodeCardClasses(
                'hub'
              )}`}
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#F08A68]">
                    <span className="px-1.5 py-0.5 rounded bg-white/15 text-white">HUB</span>
                    Shared Memory Hub (Supabase) · Continuous
                  </span>
                  <span
                    className={`font-mono text-[10px] px-2 py-0.5 rounded font-semibold ${
                      cohortCounts.INDEX_ALERT > 0
                        ? 'bg-[#D9603B] text-white'
                        : 'bg-white/10 text-white'
                    }`}
                  >
                    {cohortCounts.INDEX_ALERT > 0
                      ? `INDEX ALERT (${cohortCounts.INDEX_ALERT})`
                      : dataSource === 'supabase'
                      ? 'SUPABASE LIVE'
                      : 'LOCAL FALLBACK'}
                  </span>
                </div>
                <h2 className="font-serif text-lg font-bold">SEO Learning &amp; Safety Hub</h2>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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
                  <span className="block font-mono text-[10px] uppercase text-[#94A3B8]">Queued Topics</span>
                  <span className="block font-mono tabular-nums text-base font-bold text-[#F08A68] mt-0.5">
                    {qCounts.QUEUED}
                  </span>
                </div>
                <div className="rounded-lg bg-white/5 border border-white/10 p-2.5">
                  <span className="block font-mono text-[10px] uppercase text-[#94A3B8]">Launch Cohorts</span>
                  <span className="block font-mono tabular-nums text-base font-bold text-white mt-0.5">
                    {cohorts.length}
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

          {/* Compact Phase 3 Roadmap Chip (replaces oversized empty Graph 4 card) */}
          <div className="rounded-lg bg-white/70 border border-dashed border-[#CBD5E1] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-mono text-[#64748B]">
              <strong className="text-[#0B1F3A]">Phase 3 Planned · Graph 4:</strong> Digital PR &amp; Link Outreach
              (human-sent UK legal/HR journalist briefs)
            </span>
            <span className="font-mono text-[10px] text-[#64748B]">
              Unlocks after 5+ Graph 2 cohorts graduate
            </span>
          </div>
        </div>

        {/* Desktop Node Inspector (Inline on mobile above) */}
        <div className="hidden lg:block rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] p-5">
          {renderInspectorContent(selectedNode)}
        </div>
      </section>

      {/* 2. Live Operations Grid: Topic Queue + Launch Cohorts + Live Loop Telemetry + .md Memory */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
        {/* Live Graph 2 Topic Queue */}
        <section
          id="wf-queue"
          className="rounded-2xl bg-white border border-[#E5DFD3] p-4 sm:p-5 space-y-4"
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
                {qCounts.QUEUED} queued / {workflowData?.topicQueue.total ?? 0} total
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
              className={`px-3.5 py-2.5 rounded-xl text-xs border ${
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
                  {qCounts.QUEUED} topic{qCounts.QUEUED === 1 ? '' : 's'} ready to be drafted
                </p>
                <p className="text-[11px] text-[#CBD5E1]">
                  Auto-drafts Mon &amp; Thu 07:00 UTC, or draft the top topic right here:
                </p>
              </div>
              {canControlGithub ? (
                <button
                  type="button"
                  disabled={isTriggeringDraft || Boolean(activeGraph2Run)}
                  onClick={async () => {
                    setIsTriggeringDraft(true);
                    setQueueFeedback(null);
                    try {
                      const res = await onTriggerGraph2Draft();
                      setQueueFeedback({ ok: res.success, text: res.message });
                    } finally {
                      setIsTriggeringDraft(false);
                    }
                  }}
                  className="min-h-[38px] px-3.5 py-2 rounded-lg bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors disabled:opacity-50"
                >
                  <PlayIcon className="w-3 h-3" />
                  <span>{isTriggeringDraft || activeGraph2Run ? 'Drafting…' : 'Draft Guide Now'}</span>
                </button>
              ) : (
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
              )}
            </div>
          )}

          {!workflowData || workflowData.topicQueue.items.length === 0 ? (
            <div className="p-4 rounded-xl bg-[#F7F4EE] border border-dashed border-[#CBD5E1] text-xs text-[#475569] space-y-1.5">
              <p className="font-semibold text-[#0B1F3A]">No missing topics queued yet</p>
              <p className="leading-relaxed">
                Click <strong className="text-[#D9603B]">Scan GSC Gaps</strong> above to mine live 28-day GSC
                queries with no dedicated UK guide, or type a custom UK topic to queue it with automatic
                duplicate checking.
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
                        {item.status === 'QUEUED' && canControlGithub && (
                          <button
                            type="button"
                            disabled={draftingSlug === item.slug || Boolean(activeGraph2Run)}
                            onClick={async () => {
                              setDraftingSlug(item.slug);
                              setQueueFeedback(null);
                              try {
                                const res = await onTriggerGraph2Draft(item.slug, item.primary_query);
                                setQueueFeedback({ ok: res.success, text: res.message });
                              } finally {
                                setDraftingSlug(null);
                              }
                            }}
                            className="px-2 py-0.5 rounded bg-[#D9603B] text-white font-semibold hover:bg-[#C24D29] transition-colors disabled:opacity-40"
                          >
                            {draftingSlug === item.slug ? 'Starting…' : 'Draft Now'}
                          </button>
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

          {/* Compact Live 3-Loop Telemetry Strip (replaces static documentation prose) */}
          <div className="pt-3 border-t border-[#EFEAE0] grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="p-2.5 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3]">
              <span className="block font-mono text-[10px] font-bold text-[#D9603B]">LOOP 1 · PATCH</span>
              <span className="block font-mono text-xs font-bold text-[#0B1F3A] mt-0.5">
                {g2Run ? `${g2Run.totalPatchRetries} retries` : 'Idle'}
              </span>
              <span className="block text-[10px] text-[#64748B]">
                {g2Run ? `${g2Run.rejectedComplianceCount} rejected` : 'Per-draft gate'}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3]">
              <span className="block font-mono text-[10px] font-bold text-[#D9603B]">LOOP 2 · PR DIFF</span>
              <span className="block font-mono text-xs font-bold text-[#0B1F3A] mt-0.5">
                {qCounts.PUBLISHED} merged
              </span>
              <span className="block text-[10px] text-[#64748B]">
                {qCounts.HUMAN_REJECTED} dismissed (90d)
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3]">
              <span className="block font-mono text-[10px] font-bold text-[#D9603B]">LOOP 3 · COHORT</span>
              <span className="block font-mono text-xs font-bold text-[#0B1F3A] mt-0.5">
                {cohortCounts.INCUBATING} incubating
              </span>
              <span className="block text-[10px] text-[#64748B]">
                {cohortCounts.GRADUATED_TO_G1} graduated · {cohortCounts.INDEX_ALERT} alerts
              </span>
            </div>
          </div>
        </section>

        {/* Right Column: Live Launch Cohorts + Karpathy .md Memory */}
        <div className="space-y-5 sm:space-y-6">
          {/* Active Launch Cohorts (Day 0 -> Day 28 Graduation) */}
          <section
            id="wf-cohorts"
            className="rounded-2xl bg-white border border-[#E5DFD3] p-4 sm:p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#EFEAE0] pb-3">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
                  Loop 3 · Day 0 → Day 28 Graduation
                </span>
                <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">New-Page Launch Cohorts</h2>
              </div>
              <span className="font-mono tabular-nums text-xs px-2 py-0.5 rounded bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A]">
                {cohorts.length} tracked
              </span>
            </div>

            {cohorts.length === 0 ? (
              <p className="text-xs text-[#64748B] bg-[#F7F4EE] border border-dashed border-[#CBD5E1] rounded-xl p-3">
                No Graph 2 guides published yet. When your first <code className="font-mono text-[#0B1F3A]">graph-2-new-guide</code>{' '}
                PR merges, Loop 2 records Day 0 here and tracks indexing through Day 28 graduation into Graph 1.
              </p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {cohorts.map((c) => {
                  const ageDays = computeDaysSince(c.published_at);
                  const badge = COHORT_STATUS_LABELS[c.cohort_status] || {
                    label: c.cohort_status,
                    style: 'bg-[#F7F4EE] text-[#475569] border-[#E5DFD3]',
                  };
                  const latestImpr = c.day60_impressions ?? c.day28_impressions ?? c.day14_impressions ?? c.day7_impressions ?? 0;
                  return (
                    <div
                      key={c.slug}
                      className="p-3 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0B1F3A] truncate">/guides/{c.slug}/</p>
                        <p className="font-mono text-[10px] text-[#64748B]">
                          Day {ageDays} · {latestImpr} impr · editDist {c.human_edit_distance}
                        </p>
                      </div>
                      <span
                        className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded border shrink-0 ${badge.style}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Karpathy Living Markdown Memory Panel */}
          <section
            id="wf-memory"
            className="rounded-2xl bg-white border border-[#E5DFD3] p-4 sm:p-5 space-y-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#EFEAE0] pb-3">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
                  Karpathy Living Memory · Last edit {formatAgeShort(workflowData?.memory.latestModifiedAt)}
                </span>
                <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">
                  Bounded Markdown Memory Files
                </h2>
              </div>
              <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A]">
                {workflowData?.memory.totalTokens ?? 0} / {workflowData?.memory.totalBudget ?? 0} tok
              </span>
            </div>

            <div className="space-y-2">
              {(workflowData?.memory.files || []).map((file) => (
                <div
                  key={file.key}
                  className="rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] p-2.5 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="min-w-0">
                      <span className="font-mono text-xs font-bold text-[#0B1F3A]">{file.filename}</span>
                      <span className="text-[11px] text-[#64748B] ml-1.5">
                        · {formatAgeShort(file.lastModifiedAt)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`font-mono text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${
                          file.governance === 'HUMAN_ONLY'
                            ? 'bg-[#0B1F3A] text-white'
                            : 'bg-[#FDF2EE] text-[#D9603B] border border-[#F3C4B5]'
                        }`}
                      >
                        {file.governance === 'HUMAN_ONLY' ? 'Human Lock' : 'Auto-Digest'}
                      </span>
                      <span className="font-mono tabular-nums text-[10px] text-[#475569]">
                        {file.tokens}/{file.maxTokens}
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
    </div>
  );
}
