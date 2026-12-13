'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/firebase/auth-context';
import type { LangGraphRunTelemetry } from '@/lib/agentic-engine/langgraph/state';
import type {
  LearnedStrategyProfile,
  SeoGuardrailPolicyRule,
} from '@/lib/agentic-engine/types';
import type {
  ApiErrorState,
  CockpitSeoPackage,
  DecisionQueueFilter,
  RecentRunSummary,
  RiskFilter,
  SeoActionsApiResponse,
} from '../types';
import VisualWorkflowDiagram, { type VisualWorkflowStage } from './VisualWorkflowDiagram';
import DecisionsTab from './DecisionsTab';
import PolicyDrawer from './PolicyDrawer';
import SerpDiffModal from './SerpDiffModal';
import InlineEditModal from './InlineEditModal';
import RejectModal from './RejectModal';
import { PlayIcon, RefreshIcon, ShieldIcon } from './CockpitIcons';

const GRAPH1_STAGES: VisualWorkflowStage[] = [
  {
    id: 'gsc_pull',
    stepNumber: '1/4',
    title: 'GSC Pull & Cluster',
    subtitle: '28d queries & rankings',
    kind: 'code',
    reads: 'Live Google Search Console',
    writes: 'Top opportunities + Topic Queue gaps',
    handsOffTo: 'Strategist & Writer',
    plainEnglish:
      'Pure code (0 tokens). Finds existing pages in striking distance (pos 5–20) and hands off unmapped UK queries into Topic Queue.',
  },
  {
    id: 'strategist',
    stepNumber: '2/4',
    title: 'Strategist & Writer',
    subtitle: 'Reads live TSX + drafts diff',
    kind: 'llm',
    reads: 'Live page H1/FAQs + Learned Weights',
    writes: 'Title, Meta, FAQ & Link package',
    handsOffTo: 'Deterministic Safety Gate',
    plainEnglish:
      'Reads the actual live page first so it never duplicates existing headings, then drafts targeted CTR and depth improvements.',
  },
  {
    id: 'safety_gate',
    stepNumber: '3/4',
    title: 'Deterministic Safety Gate',
    subtitle: 'Pixel budget, law & blast radius',
    kind: 'code',
    reads: 'Draft package + Policy Rules',
    writes: 'Risk tier (LOW / MEDIUM / HIGH)',
    handsOffTo: 'Adversarial Critic',
    plainEnglish:
      'Pure TypeScript (0 tokens). Enforces 570px SERP pixel limits, April 2026 statutory figures, and protects core money pages.',
  },
  {
    id: 'critic',
    stepNumber: '4/4',
    title: 'Adversarial Critic & Canary',
    subtitle: 'Independent review -> 14d Canary',
    kind: 'llm',
    reads: 'Validated package',
    writes: 'APPROVE or safer Counter-Plan',
    handsOffTo: 'Your Approval -> 14d Canary',
    plainEnglish:
      'Reviews every package independently. Approved changes deploy in 14-day Canary observation with automatic regression rollback.',
  },
];

export default function OptimisationsClient() {
  const { getIdToken } = useAuth();
  const [packages, setPackages] = useState<CockpitSeoPackage[]>([]);
  const [policies, setPolicies] = useState<SeoGuardrailPolicyRule[]>([]);
  const [latestTelemetry, setLatestTelemetry] = useState<LangGraphRunTelemetry | null>(null);
  const [recentRuns, setRecentRuns] = useState<RecentRunSummary[]>([]);
  const [learnedProfile, setLearnedProfile] = useState<LearnedStrategyProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [seoError, setSeoError] = useState<ApiErrorState | null>(null);

  const [queueFilter, setQueueFilter] = useState<DecisionQueueFilter>('ALL');
  const [riskFilter, setRiskFilter] = useState<RiskFilter>('ALL_RISK');
  const [strategyFilter, setStrategyFilter] = useState<string>('ALL');

  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [adversarialLoadingId, setAdversarialLoadingId] = useState<string | null>(null);
  const [showPolicyDrawer, setShowPolicyDrawer] = useState(false);
  const [inspectingPackage, setInspectingPackage] = useState<CockpitSeoPackage | null>(null);
  const [editingPackage, setEditingPackage] = useState<CockpitSeoPackage | null>(null);
  const [rejectingPackage, setRejectingPackage] = useState<CockpitSeoPackage | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const getHeaders = useCallback(async () => {
    const token = await getIdToken();
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) h['Authorization'] = `Bearer ${token}`;
    return h;
  }, [getIdToken]);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setSeoError(null);
    try {
      const headers = await getHeaders();
      const res = await fetch('/api/portal/seo-actions/', { headers, cache: 'no-store' });
      const data: SeoActionsApiResponse = await res.json();
      if (!res.ok || !data.success) {
        setSeoError({
          statusCode: res.status || 500,
          message: data.error || 'Failed to load Graph 1 optimisations.',
        });
        return;
      }
      setPackages(data.packages || []);
      setPolicies(data.policies || []);
      setLatestTelemetry(data.latestTelemetry || null);
      setRecentRuns(data.recentRuns || []);
      setLearnedProfile(data.learnedProfile || null);
    } catch (err: any) {
      setSeoError({ statusCode: 500, message: err?.message || 'Network error.' });
    } finally {
      setIsLoading(false);
    }
  }, [getHeaders]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const postAction = async (body: Record<string, unknown>) => {
    const headers = await getHeaders();
    const res = await fetch('/api/portal/seo-actions/', {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    return { res, data: await res.json() };
  };

  const handleTriggerScan = async () => {
    setActionLoadingId('TRIGGER_RUN');
    try {
      const { res, data } = await postAction({ action: 'TRIGGER_RUN' });
      setBanner(
        res.ok && data.success
          ? data.message || 'Graph 1 scan dispatched to GitHub Actions.'
          : data.error || 'Failed to dispatch Graph 1 scan.'
      );
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleApply = async (packageId: string, deployAsCanary = true) => {
    setActionLoadingId(packageId);
    try {
      const pkg = packages.find((p) => p.id === packageId);
      const { res, data } = await postAction({
        action: deployAsCanary ? 'APPLY_CANARY' : 'APPLY',
        packageId,
        deployAsCanary,
        expectedVersion: pkg?.version || 1,
        packageSnapshot: pkg,
      });
      if (res.status === 409) {
        setBanner('Package changed elsewhere; refreshed latest state.');
        await loadData();
        return;
      }
      if (data.success) {
        setBanner('Deployed in 14-day Canary observation mode.');
        setInspectingPackage(null);
        await loadData();
      } else {
        setBanner(data.error || 'Deploy failed.');
      }
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleBatchLowRisk = async () => {
    setActionLoadingId('BATCH_LOW_RISK');
    try {
      const { data } = await postAction({ action: 'APPLY_LOW_RISK' });
      setBanner(data.success ? `Deployed ${data.appliedCount} low-risk package(s).` : data.error);
      await loadData();
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleEditAndApply = async (packageId: string, updates: any, expectedVersion?: number) => {
    setActionLoadingId(packageId);
    try {
      const pkg = packages.find((p) => p.id === packageId);
      const { data } = await postAction({
        action: 'EDIT_AND_APPLY',
        packageId,
        updates,
        expectedVersion: expectedVersion || pkg?.version || 1,
        packageSnapshot: pkg,
      });
      if (data.success) {
        setEditingPackage(null);
        setBanner('Edited package deployed live.');
        await loadData();
      } else {
        setBanner(data.error || 'Update failed.');
      }
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleReject = async (packageId: string, reason: string, policyRuleToPromote?: any) => {
    setActionLoadingId(packageId);
    try {
      const pkg = packages.find((p) => p.id === packageId);
      const { data } = await postAction({
        action: 'REJECT',
        packageId,
        reason,
        packageSnapshot: pkg,
        policyRuleToPromote: policyRuleToPromote || pkg?.adversarialReview?.candidatePolicyRule,
      });
      if (data.success) {
        setRejectingPackage(null);
        setInspectingPackage(null);
        setBanner('Package rejected and logged.');
        await loadData();
      } else {
        setBanner(data.error || 'Rejection failed.');
      }
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRollback = async (pkg: CockpitSeoPackage) => {
    setActionLoadingId(pkg.id);
    try {
      const { data } = await postAction({
        action: 'ROLLBACK',
        packageId: pkg.id,
        packageSnapshot: pkg,
      });
      setBanner(data.success ? 'Rolled back to static baseline.' : data.error);
      await loadData();
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDismissAlert = async (packageId: string) => {
    setActionLoadingId(`DISMISS_${packageId}`);
    try {
      await postAction({ action: 'DISMISS_ALERT', packageId });
      await loadData();
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRunCritic = async (pkg: CockpitSeoPackage) => {
    setAdversarialLoadingId(pkg.id);
    try {
      const { data } = await postAction({
        action: 'ADVERSARIAL_REVIEW',
        packageId: pkg.id,
        packageSnapshot: pkg,
      });
      if (data.success && data.review) {
        setPackages((prev) =>
          prev.map((item) =>
            item.id === pkg.id
              ? { ...item, ...(data.package || {}), adversarialReview: data.review }
              : item
          )
        );
      }
    } finally {
      setAdversarialLoadingId(null);
    }
  };

  const handleApplyCounterPlan = async (pkg: CockpitSeoPackage) => {
    const counter = pkg.adversarialReview?.counterProposal;
    if (!counter) return;
    await handleEditAndApply(
      pkg.id,
      {
        calibratedTitle: counter.calibratedTitle,
        calibratedMetaDescription: counter.calibratedMetaDescription,
        faqQuestion: counter.faqQuestion,
        faqAnswer: counter.faqAnswer,
        contextualLinkSnippet: counter.contextualLinkSnippet,
        actuationScope: counter.actuationScope,
        deployAsCanary: true,
        promotePolicyRule: pkg.adversarialReview?.candidatePolicyRule,
        actionType: counter.actionType,
        workedExample: counter.workedExample,
        comparisonTable: counter.comparisonTable,
        inProsePlacement: counter.inProsePlacement,
        contentGapBrief: counter.contentGapBrief,
      },
      pkg.version || 1
    );
  };

  const handlePromotePolicy = async (rule: {
    scopeType: 'GLOBAL' | 'ROUTE' | 'INTENT';
    scopeValue: string;
    ruleTitle: string;
    constraintDescription: string;
    lockTitleOverwrite: boolean;
  }) => {
    const { data } = await postAction({ action: 'PROMOTE_POLICY', rule });
    if (data.success) {
      setPolicies(data.policies || []);
      return true;
    }
    return false;
  };

  const lastRunAt = latestTelemetry?.timestamp || recentRuns[0]?.createdAt || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
            Graph 1 · Existing Page Optimiser
          </span>
          <h1 className="font-serif text-2xl font-bold text-[#0B1F3A]">SEO Optimisations</h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Last scan: {lastRunAt ? new Date(lastRunAt).toLocaleString('en-GB') : 'Not recorded'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleTriggerScan}
            disabled={actionLoadingId === 'TRIGGER_RUN'}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <PlayIcon className="w-3.5 h-3.5" />
            <span>{actionLoadingId === 'TRIGGER_RUN' ? 'Dispatching…' : 'Run Graph 1 Scan'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowPolicyDrawer(true)}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-[#E5DFD3] text-[#0B1F3A] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <ShieldIcon className="w-3.5 h-3.5" />
            <span>Policies ({policies.length})</span>
          </button>
          <button
            type="button"
            onClick={loadData}
            disabled={isLoading}
            className="min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#E5DFD3] text-[#0B1F3A] text-xs font-semibold"
          >
            <RefreshIcon className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {banner && (
        <div className="p-3.5 rounded-xl bg-[#FDF2EE] border border-[#F3C4B5] text-xs font-semibold text-[#0B1F3A]">
          {banner}
        </div>
      )}

      <VisualWorkflowDiagram
        heading="How Existing Pages Are Optimised"
        subheading="Runs daily at 03:30 UTC. Every change enters a 14-day Canary observation window."
        stages={GRAPH1_STAGES}
      />

      <DecisionsTab
        packages={packages}
        learnedProfile={learnedProfile}
        queueFilter={queueFilter}
        riskFilter={riskFilter}
        strategyFilter={strategyFilter}
        isLoading={isLoading}
        seoError={seoError}
        actionLoadingId={actionLoadingId}
        adversarialLoadingId={adversarialLoadingId}
        activePoliciesCount={policies.length}
        onQueueFilterChange={setQueueFilter}
        onRiskFilterChange={setRiskFilter}
        onStrategyFilterChange={setStrategyFilter}
        onRetryLoad={loadData}
        onBatchApproveLowRisk={handleBatchLowRisk}
        onOpenPolicies={() => setShowPolicyDrawer(true)}
        onDeployCanary={(pkg) => handleApply(pkg.id, true)}
        onEdit={(pkg) => setEditingPackage(pkg)}
        onInspectDiff={(pkg) => setInspectingPackage(pkg)}
        onReject={(pkg) => setRejectingPackage(pkg)}
        onRollback={handleRollback}
        onDismissAlert={handleDismissAlert}
        onRunCritic={handleRunCritic}
        onApplyCounterPlan={handleApplyCounterPlan}
      />

      <PolicyDrawer
        isOpen={showPolicyDrawer}
        policies={policies}
        onClose={() => setShowPolicyDrawer(false)}
        onPromotePolicy={handlePromotePolicy}
      />

      {inspectingPackage && (
        <SerpDiffModal
          pkg={inspectingPackage}
          onClose={() => setInspectingPackage(null)}
          onApprove={(id, deployAsCanary) => handleApply(id, deployAsCanary)}
          onOpenEdit={(pkg) => {
            setInspectingPackage(null);
            setEditingPackage(pkg);
          }}
          onOpenReject={(pkg) => {
            setInspectingPackage(null);
            setRejectingPackage(pkg);
          }}
        />
      )}

      {editingPackage && (
        <InlineEditModal
          pkg={editingPackage}
          onClose={() => setEditingPackage(null)}
          onSaveAndApply={handleEditAndApply}
        />
      )}

      {rejectingPackage && (
        <RejectModal
          pkg={rejectingPackage}
          onClose={() => setRejectingPackage(null)}
          onConfirmReject={handleReject}
        />
      )}
    </div>
  );
}
