'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/firebase/auth-context';
import type { LangGraphRunTelemetry } from '@/lib/agentic-engine/langgraph/state';
import type {
  LearnedStrategyProfile,
  OutcomesLedgerEntry,
  SeoGuardrailPolicyRule,
} from '@/lib/agentic-engine/types';
import type {
  ApiErrorState,
  CockpitMonitorResponseData,
  CockpitSeoPackage,
  CockpitTab,
  CooldownRouteEntry,
  DecisionQueueFilter,
  RecentRunSummary,
  RiskFilter,
  ScanDispatchState,
  SeoActionsApiResponse,
  WorkflowMapApiResponse,
} from './types';
import CockpitHeader from './components/CockpitHeader';
import WorkflowMapTab from './components/WorkflowMapTab';
import PipelineTab from './components/PipelineTab';
import DecisionsTab from './components/DecisionsTab';
import OutcomesTab from './components/OutcomesTab';
import PerformanceTab from './components/PerformanceTab';
import PolicyDrawer from './components/PolicyDrawer';
import SerpDiffModal from './components/SerpDiffModal';
import InlineEditModal from './components/InlineEditModal';
import RejectModal from './components/RejectModal';
import { CheckCircleIcon, XIcon } from './components/CockpitIcons';

export default function CockpitClient() {
  const { user, getIdToken, signOut } = useAuth();
  const [activeTab, setActiveTab] = useState<CockpitTab>('workflow');

  // SEO & LangGraph state
  const [seoPackages, setSeoPackages] = useState<CockpitSeoPackage[]>([]);
  const [seoPolicies, setSeoPolicies] = useState<SeoGuardrailPolicyRule[]>([]);
  const [latestTelemetry, setLatestTelemetry] = useState<LangGraphRunTelemetry | null>(null);
  const [recentRuns, setRecentRuns] = useState<RecentRunSummary[]>([]);
  const [cooldownRoutes, setCooldownRoutes] = useState<CooldownRouteEntry[]>([]);
  const [outcomesLedger, setOutcomesLedger] = useState<OutcomesLedgerEntry[]>([]);
  const [learnedProfile, setLearnedProfile] = useState<LearnedStrategyProfile | null>(null);
  const [dataSource, setDataSource] = useState<'supabase' | 'staging_fallback' | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [githubWorkflowUrl, setGithubWorkflowUrl] = useState<string>(
    'https://github.com/digitallyswift-art/settlementcheck/actions/workflows/sentinel-cron.yml'
  );
  const [isLoadingSeo, setIsLoadingSeo] = useState<boolean>(true);
  const [seoError, setSeoError] = useState<ApiErrorState | null>(null);

  // Decisions filters
  const [queueFilter, setQueueFilter] = useState<DecisionQueueFilter>('ALL');
  const [riskFilter, setRiskFilter] = useState<RiskFilter>('ALL_RISK');
  const [strategyFilter, setStrategyFilter] = useState<string>('ALL');

  // Action loading states
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [adversarialLoadingId, setAdversarialLoadingId] = useState<string | null>(null);
  const [isAuditingOutcomes, setIsAuditingOutcomes] = useState<boolean>(false);
  const [watchdogReport, setWatchdogReport] = useState<any | null>(null);
  const [highlightedPackageId, setHighlightedPackageId] = useState<string | null>(null);
  const [scanDispatchState, setScanDispatchState] = useState<ScanDispatchState | null>(null);

  // Performance / Monitor state
  const [monitorData, setMonitorData] = useState<CockpitMonitorResponseData | null>(null);
  const [isLoadingMonitor, setIsLoadingMonitor] = useState<boolean>(true);
  const [monitorError, setMonitorError] = useState<ApiErrorState | null>(null);

  // Workflow Map state
  const [workflowMapData, setWorkflowMapData] = useState<WorkflowMapApiResponse | null>(null);
  const [isLoadingWorkflowMap, setIsLoadingWorkflowMap] = useState<boolean>(true);
  const [workflowMapError, setWorkflowMapError] = useState<ApiErrorState | null>(null);
  const [dateRangePreset, setDateRangePreset] = useState<string>('28d');
  const [customStartDate, setCustomStartDate] = useState<string | undefined>(undefined);
  const [customEndDate, setCustomEndDate] = useState<string | undefined>(undefined);

  // Drawers & Modals
  const [showPolicyDrawer, setShowPolicyDrawer] = useState<boolean>(false);
  const [inspectingPackage, setInspectingPackage] = useState<CockpitSeoPackage | null>(null);
  const [editingPackage, setEditingPackage] = useState<CockpitSeoPackage | null>(null);
  const [rejectingPackage, setRejectingPackage] = useState<CockpitSeoPackage | null>(null);

  // Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 5000);
  }, []);

  const getAuthHeaders = useCallback(async (forceRefresh = false): Promise<Record<string, string>> => {
    const token = await getIdToken(forceRefresh);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  }, [getIdToken]);

  const fetchSeoData = useCallback(async (forceRefresh = false) => {
    setIsLoadingSeo(true);
    setSeoError(null);
    try {
      const headers = await getAuthHeaders(forceRefresh);
      const res = await fetch('/api/portal/seo-actions/', { headers, cache: 'no-store' });
      const data: SeoActionsApiResponse = await res.json();
      if (!res.ok || !data.success) {
        setSeoError({
          statusCode: res.status || 500,
          message: data.error || `Failed to load SEO Cockpit data (HTTP ${res.status}).`,
        });
        return;
      }
      setSeoPackages(data.packages || []);
      setSeoPolicies(data.policies || []);
      setLatestTelemetry(data.latestTelemetry || null);
      setRecentRuns(data.recentRuns || []);
      setCooldownRoutes(data.cooldownRoutes || []);
      setOutcomesLedger(data.outcomesLedger || []);
      setLearnedProfile(data.learnedProfile || null);
      setDataSource(data.dataSource || 'staging_fallback');
      setLastSyncedAt(data.lastSyncedAt || new Date().toISOString());
      if (data.githubWorkflowUrl) {
        setGithubWorkflowUrl(data.githubWorkflowUrl);
      }
    } catch (err: any) {
      setSeoError({
        statusCode: 500,
        message: err?.message || 'Network error while fetching SEO actions.',
      });
    } finally {
      setIsLoadingSeo(false);
    }
  }, [getAuthHeaders]);

  const fetchMonitorData = useCallback(
    async (
      preset = dateRangePreset,
      startDate = customStartDate,
      endDate = customEndDate,
      forceRefresh = false
    ) => {
      setIsLoadingMonitor(true);
      setMonitorError(null);
      try {
        const headers = await getAuthHeaders(forceRefresh);
        const params = new URLSearchParams();
        if (preset) params.set('preset', preset);
        if (startDate) params.set('startDate', startDate);
        if (endDate) params.set('endDate', endDate);

        const res = await fetch(`/api/cockpit/monitor/?${params.toString()}`, {
          headers,
          cache: 'no-store',
        });
        const data: CockpitMonitorResponseData = await res.json();
        if (!res.ok || !data.success) {
          setMonitorError({
            statusCode: res.status || 500,
            message: data.error || `Failed to load performance telemetry (HTTP ${res.status}).`,
          });
          return;
        }
        setMonitorData(data);
      } catch (err: any) {
        setMonitorError({
          statusCode: 500,
          message: err?.message || 'Network error while fetching performance telemetry.',
        });
      } finally {
        setIsLoadingMonitor(false);
      }
    },
    [customEndDate, customStartDate, dateRangePreset, getAuthHeaders]
  );

  const fetchWorkflowMapData = useCallback(async (forceRefresh = false) => {
    setIsLoadingWorkflowMap(true);
    setWorkflowMapError(null);
    try {
      const headers = await getAuthHeaders(forceRefresh);
      const res = await fetch(`/api/cockpit/workflow-map/?_t=${Date.now()}`, {
        headers,
        cache: 'no-store',
      });
      const data: WorkflowMapApiResponse = await res.json();
      if (!res.ok || !data.success) {
        setWorkflowMapError({
          statusCode: res.status || 500,
          message: data.error || `Failed to load workflow map (HTTP ${res.status}).`,
        });
        return;
      }
      setWorkflowMapData(data);
    } catch (err: any) {
      setWorkflowMapError({
        statusCode: 500,
        message: err?.message || 'Network error while fetching workflow map telemetry.',
      });
    } finally {
      setIsLoadingWorkflowMap(false);
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    fetchSeoData();
    fetchMonitorData();
    fetchWorkflowMapData();

    const syncFromHash = () => {
      if (typeof window === 'undefined') return;
      const rawHash = window.location.hash.toLowerCase().replace(/^#/, '').trim();
      if (!rawHash) return;

      if (rawHash === 'workflow' || rawHash === 'map' || rawHash === 'graphs') {
        setActiveTab('workflow');
        setShowPolicyDrawer(false);
      } else if (rawHash === 'pipeline') {
        setActiveTab('pipeline');
        setShowPolicyDrawer(false);
      } else if (
        rawHash === 'decisions' ||
        rawHash === 'approvals' ||
        rawHash === 'pending' ||
        rawHash === 'packages'
      ) {
        setActiveTab('decisions');
        setQueueFilter('READY_TO_DEPLOY');
        setShowPolicyDrawer(false);
      } else if (rawHash === 'deployed' || rawHash === 'live' || rawHash === 'canary') {
        setActiveTab('decisions');
        setQueueFilter('LIVE_CANARY');
        setShowPolicyDrawer(false);
      } else if (rawHash === 'outcomes' || rawHash === 'uplift' || rawHash === 'history') {
        setActiveTab('outcomes');
        setShowPolicyDrawer(false);
      } else if (rawHash === 'performance' || rawHash === 'monitor' || rawHash === 'leads') {
        setActiveTab('performance');
        setShowPolicyDrawer(false);
      } else if (rawHash === 'policies' || rawHash === 'guardrails') {
        setShowPolicyDrawer(true);
      } else if (rawHash.startsWith('pkg-') || rawHash.startsWith('package-')) {
        const pkgId = rawHash.replace(/^pkg-|^package-/, '');
        setActiveTab('outcomes');
        setShowPolicyDrawer(false);
        setHighlightedPackageId(pkgId);
        setTimeout(() => {
          const el = document.getElementById(`package-row-${pkgId}`);
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 300);
      }
    };

    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, [fetchMonitorData, fetchSeoData, fetchWorkflowMapData]);

  const handleTabChange = (tab: CockpitTab) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', `#${tab}`);
    }
  };

  const handleSelectDateRange = (preset: string, start?: string, end?: string) => {
    setDateRangePreset(preset);
    setCustomStartDate(start);
    setCustomEndDate(end);
    fetchMonitorData(preset, start, end);
  };

  const handleTriggerRun = async () => {
    setActionLoadingId('TRIGGER_RUN');
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/portal/seo-actions/', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'TRIGGER_RUN' }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setScanDispatchState({
          status: data.dispatched ? 'dispatched' : 'manual_required',
          message: data.message,
          workflowUrl: data.workflowUrl || githubWorkflowUrl,
        });
        showToast(
          data.dispatched
            ? 'LangGraph workflow dispatched to GitHub Actions.'
            : 'GitHub Actions workflow link ready for manual trigger.'
        );
      } else {
        setScanDispatchState({
          status: 'error',
          message: data.error || `Workflow dispatch failed (HTTP ${res.status}).`,
          workflowUrl: data.workflowUrl || githubWorkflowUrl,
        });
        showToast(data.error || 'Workflow dispatch failed');
      }
    } catch (err: any) {
      setScanDispatchState({
        status: 'error',
        message: err?.message || 'Failed to dispatch LangGraph scan.',
        workflowUrl: githubWorkflowUrl,
      });
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleApply = async (packageId: string, deployAsCanary = true) => {
    setActionLoadingId(packageId);
    try {
      const targetPkg = seoPackages.find(p => p.id === packageId);
      const headers = await getAuthHeaders();
      const res = await fetch('/api/portal/seo-actions/', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: deployAsCanary ? 'APPLY_CANARY' : 'APPLY',
          packageId,
          deployAsCanary,
          expectedVersion: targetPkg?.version || 1,
          packageSnapshot: targetPkg,
        }),
      });
      const data = await res.json();
      if (res.status === 409) {
        showToast('Conflict: Package changed elsewhere. Refreshing latest state.');
        await fetchSeoData();
        return;
      }
      if (data.success) {
        showToast(
          deployAsCanary
            ? 'Deployed in 14-day Canary observation mode. Edge cache revalidated.'
            : 'Package approved and deployed live. Edge cache revalidated.'
        );
        if (inspectingPackage?.id === packageId) setInspectingPackage(null);
        await fetchSeoData();
      } else {
        showToast(`Error: ${data.error || 'Failed to deploy package'}`);
      }
    } catch (e: any) {
      showToast(`Error: ${e.message}`);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleBatchApproveLowRisk = async () => {
    setActionLoadingId('BATCH_LOW_RISK');
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/portal/seo-actions/', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'APPLY_LOW_RISK' }),
      });
      const data = await res.json();
      if (data.success) {
        showToast(`Deployed ${data.appliedCount} low-risk package(s).`);
        await fetchSeoData();
      } else {
        showToast(`Error: ${data.error || 'Batch deployment failed'}`);
      }
    } catch (e: any) {
      showToast(`Error: ${e.message}`);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleEditAndApply = async (packageId: string, updates: any, expectedVersion?: number) => {
    setActionLoadingId(packageId);
    try {
      const targetPkg = seoPackages.find(p => p.id === packageId);
      const headers = await getAuthHeaders();
      const res = await fetch('/api/portal/seo-actions/', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'EDIT_AND_APPLY',
          packageId,
          updates,
          expectedVersion: expectedVersion || targetPkg?.version || 1,
          packageSnapshot: targetPkg,
        }),
      });
      const data = await res.json();
      if (res.status === 409) {
        showToast('Conflict: Package modified elsewhere. Refreshing latest state.');
        await fetchSeoData();
        return;
      }
      if (data.success) {
        showToast('Edited package deployed live and cache tag revalidated.');
        setEditingPackage(null);
        await fetchSeoData();
      } else {
        showToast(`Error: ${data.error || 'Failed to update package'}`);
      }
    } catch (e: any) {
      showToast(`Error: ${e.message}`);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleConfirmReject = async (
    packageId: string,
    reason: string,
    policyRuleToPromote?: any
  ) => {
    setActionLoadingId(packageId);
    try {
      const targetPkg = seoPackages.find(p => p.id === packageId);
      const headers = await getAuthHeaders();
      const res = await fetch('/api/portal/seo-actions/', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'REJECT',
          packageId,
          reason,
          packageSnapshot: targetPkg,
          policyRuleToPromote:
            policyRuleToPromote || targetPkg?.adversarialReview?.candidatePolicyRule,
        }),
      });
      const data = await res.json();
      if (data.success) {
        showToast(
          data.promotedRule
            ? `Rejected and promoted guardrail rule: ${data.promotedRule.ruleTitle}`
            : 'Recommendation rejected and logged.'
        );
        setRejectingPackage(null);
        if (inspectingPackage?.id === packageId) setInspectingPackage(null);
        await fetchSeoData();
      } else {
        showToast(`Error: ${data.error || 'Rejection failed'}`);
      }
    } catch (e: any) {
      showToast(`Error: ${e.message}`);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRollback = async (pkg: CockpitSeoPackage) => {
    setActionLoadingId(pkg.id);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/portal/seo-actions/', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'ROLLBACK',
          packageId: pkg.id,
          packageSnapshot: pkg,
        }),
      });
      const data = await res.json();
      if (data.success) {
        showToast('Rolled back live route to static baseline and purged cache.');
        await fetchSeoData();
      } else {
        showToast(`Error: ${data.error || 'Rollback failed'}`);
      }
    } catch (e: any) {
      showToast(`Error: ${e.message}`);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDismissAlert = async (packageId: string) => {
    setActionLoadingId(`DISMISS_${packageId}`);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/portal/seo-actions/', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'DISMISS_ALERT', packageId }),
      });
      const data = await res.json();
      if (data.success) {
        showToast('Regression alert acknowledged.');
        await fetchSeoData();
      } else {
        showToast(`Error: ${data.error || 'Failed to dismiss alert'}`);
      }
    } catch (e: any) {
      showToast(`Error: ${e.message}`);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRunCritic = async (pkg: CockpitSeoPackage) => {
    setAdversarialLoadingId(pkg.id);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/portal/seo-actions/', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'ADVERSARIAL_REVIEW',
          packageId: pkg.id,
          packageSnapshot: pkg,
        }),
      });
      const data = await res.json();
      if (data.success && data.review) {
        setSeoPackages(prev =>
          prev.map(item =>
            item.id === pkg.id
              ? { ...item, ...(data.package || {}), adversarialReview: data.review }
              : item
          )
        );
        showToast(`Agent 2 Critic verdict: ${data.review.verdict.replace(/_/g, ' ')}`);
      } else {
        showToast(`Error: ${data.error || 'Critic review failed'}`);
      }
    } catch (e: any) {
      showToast(`Error: ${e.message}`);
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

  const handleAuditOutcomes = async () => {
    setIsAuditingOutcomes(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/portal/seo-actions/', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'AUDIT_OUTCOMES' }),
      });
      const data = await res.json();
      if (data.success) {
        showToast('Live GSC outcomes synchronised.');
        await fetchSeoData();
      } else {
        showToast(`Error: ${data.error || 'Failed to sync GSC outcomes'}`);
      }
    } catch (e: any) {
      showToast(`Error: ${e.message}`);
    } finally {
      setIsAuditingOutcomes(false);
    }
  };

  const handleRunWatchdog = async () => {
    setActionLoadingId('RUN_WATCHDOG');
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/portal/seo-actions/', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'RUN_DEGRADATION_WATCHDOG', autoRollbackEnabled: true }),
      });
      const data = await res.json();
      if (data.success && data.report) {
        setWatchdogReport(data.report);
        showToast(
          `Watchdog evaluated ${data.report.activePackagesEvaluated} live package(s): ${data.report.alertsTriggered} alert(s).`
        );
        await fetchSeoData();
      } else {
        showToast(`Error: ${data.error || 'Watchdog check failed'}`);
      }
    } catch (e: any) {
      showToast(`Error: ${e.message}`);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handlePromotePolicy = async (rule: {
    scopeType: 'GLOBAL' | 'ROUTE' | 'INTENT';
    scopeValue: string;
    ruleTitle: string;
    constraintDescription: string;
    lockTitleOverwrite: boolean;
  }): Promise<boolean> => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/portal/seo-actions/', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'PROMOTE_POLICY', rule }),
      });
      const data = await res.json();
      if (data.success) {
        setSeoPolicies(data.policies || []);
        showToast(`Policy rule promoted: ${rule.ruleTitle}`);
        return true;
      }
      showToast(`Error: ${data.error || 'Failed to promote policy rule'}`);
      return false;
    } catch (e: any) {
      showToast(`Error: ${e.message}`);
      return false;
    }
  };

  const handleDiscoverGscTopics = async (): Promise<{ success: boolean; message: string }> => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/cockpit/workflow-map/discover/', {
        method: 'POST',
        headers,
        body: JSON.stringify({ mode: 'discover_gsc' }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.topicQueue) {
          setWorkflowMapData(prev => (prev ? { ...prev, topicQueue: data.topicQueue } : prev));
        }
        const msg =
          data.enqueued > 0
            ? `Queued ${data.enqueued} missing UK topic(s) from ${data.evaluatedRows} GSC rows (${data.gscSource}).`
            : `Scanned ${data.evaluatedRows} GSC rows (${data.gscSource}): ${data.skippedWellMapped} already mapped, ${data.skippedDuplicates} duplicates.`;
        showToast(msg);
        await fetchWorkflowMapData(false);
        return { success: true, message: msg };
      }
      const errMsg = data.error || `GSC discovery failed (HTTP ${res.status})`;
      showToast(errMsg);
      return { success: false, message: errMsg };
    } catch (e: any) {
      const errMsg = e?.message || 'Network error during GSC discovery.';
      showToast(errMsg);
      return { success: false, message: errMsg };
    }
  };

  const handleAddManualTopic = async (
    query: string
  ): Promise<{ success: boolean; message: string }> => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/cockpit/workflow-map/discover/', {
        method: 'POST',
        headers,
        body: JSON.stringify({ mode: 'add_manual', query }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.topicQueue) {
          setWorkflowMapData(prev => (prev ? { ...prev, topicQueue: data.topicQueue } : prev));
        }
        const msg = `Queued "/guides/${data.topic.slug}/" for Graph 2 (${data.backend}).`;
        showToast(msg);
        await fetchWorkflowMapData(false);
        return { success: true, message: msg };
      }
      const errMsg = data.error || `Could not queue topic (HTTP ${res.status})`;
      showToast(errMsg);
      return { success: false, message: errMsg };
    } catch (e: any) {
      const errMsg = e?.message || 'Network error while queuing topic.';
      showToast(errMsg);
      return { success: false, message: errMsg };
    }
  };

  const handleDismissTopic = async (
    slug: string
  ): Promise<{ success: boolean; message: string }> => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/cockpit/workflow-map/discover/', {
        method: 'POST',
        headers,
        body: JSON.stringify({ mode: 'dismiss', slug }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.topicQueue) {
          setWorkflowMapData(prev => (prev ? { ...prev, topicQueue: data.topicQueue } : prev));
        }
        const msg = `Dismissed "/guides/${slug}/" (90-day suppression).`;
        showToast(msg);
        return { success: true, message: msg };
      }
      const errMsg = data.error || `Failed to dismiss topic (HTTP ${res.status})`;
      showToast(errMsg);
      return { success: false, message: errMsg };
    } catch (e: any) {
      const errMsg = e?.message || 'Network error while dismissing topic.';
      showToast(errMsg);
      return { success: false, message: errMsg };
    }
  };

  const handleTriggerGraph2Draft = async (
    slug?: string,
    query?: string
  ): Promise<{ success: boolean; message: string }> => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/cockpit/workflow-map/editorial/', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'trigger_draft', slug, query }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const msg = data.message || 'Drafting started. This page refreshes automatically.';
        showToast(msg);
        await fetchWorkflowMapData(false);
        return { success: true, message: msg };
      }
      const errMsg = data.error || `Could not start guide drafting (HTTP ${res.status}).`;
      showToast(errMsg);
      return { success: false, message: errMsg };
    } catch (e: any) {
      const errMsg = e?.message || 'Network error while starting guide draft.';
      showToast(errMsg);
      return { success: false, message: errMsg };
    }
  };

  const handleApprovePublishGuide = async (
    prNumber: number,
    slug: string,
    prUrl: string
  ): Promise<{ success: boolean; message: string; liveUrl?: string }> => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/cockpit/workflow-map/editorial/', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'approve_publish', prNumber, slug, prUrl }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const msg = data.message || `Published "/guides/${slug}/" live!`;
        showToast(msg);
        await fetchWorkflowMapData(false);
        return { success: true, message: msg, liveUrl: data.liveUrl };
      }
      const errMsg = data.error || `Could not publish guide (HTTP ${res.status}).`;
      showToast(errMsg);
      return { success: false, message: errMsg };
    } catch (e: any) {
      const errMsg = e?.message || 'Network error while publishing guide.';
      showToast(errMsg);
      return { success: false, message: errMsg };
    }
  };

  const handleRejectGuide = async (
    prNumber: number,
    slug: string,
    prUrl: string
  ): Promise<{ success: boolean; message: string }> => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/cockpit/workflow-map/editorial/', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'reject_pr', prNumber, slug, prUrl }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const msg = data.message || `Rejected draft "/guides/${slug}/" (90-day pause).`;
        showToast(msg);
        await fetchWorkflowMapData(false);
        return { success: true, message: msg };
      }
      const errMsg = data.error || `Could not reject draft (HTTP ${res.status}).`;
      showToast(errMsg);
      return { success: false, message: errMsg };
    } catch (e: any) {
      const errMsg = e?.message || 'Network error while rejecting draft.';
      showToast(errMsg);
      return { success: false, message: errMsg };
    }
  };

  const handleRequestGuideRevision = async (
    branchName: string,
    slug: string,
    feedback: string,
    rememberInPlaybook: boolean
  ): Promise<{ success: boolean; message: string }> => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/cockpit/workflow-map/editorial/', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'request_revision',
          branchName,
          slug,
          feedback,
          rememberInPlaybook,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const msg =
          data.message || `Applying your edits to "/guides/${slug}/". Preview will refresh automatically.`;
        showToast(msg);
        await fetchWorkflowMapData(false);
        return { success: true, message: msg };
      }
      const errMsg = data.error || `Could not start AI revision (HTTP ${res.status}).`;
      showToast(errMsg);
      return { success: false, message: errMsg };
    } catch (e: any) {
      const errMsg = e?.message || 'Network error while requesting AI revision.';
      showToast(errMsg);
      return { success: false, message: errMsg };
    }
  };

  // Smart auto-refresh every 15s ONLY while a Graph 2 draft is running or a Vercel preview is building
  useEffect(() => {
    if (activeTab !== 'workflow') return;
    const isDraftRunning = Boolean(workflowMapData?.editorial?.activeGraph2Run);
    const isPreviewBuilding = Boolean(
      workflowMapData?.editorial?.pendingGuideReviews?.some((r) => r.previewStatus === 'building')
    );
    if (!isDraftRunning && !isPreviewBuilding) return;

    const timer = window.setInterval(() => {
      fetchWorkflowMapData(false);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [activeTab, workflowMapData?.editorial, fetchWorkflowMapData]);

  const pendingDecisionsCount = seoPackages.filter(
    p => p.status === 'VALIDATED' || p.status === 'STAGED'
  ).length;
  const protectedCount = seoPackages.filter(
    p => (p.status === 'VALIDATED' || p.status === 'STAGED') && p.isProtectedRoute
  ).length;

  return (
    <div className="min-h-screen bg-[#F7F4EE] text-[#0B1F3A] font-sans">
      <CockpitHeader
        userEmail={user?.email || null}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        pendingDecisionsCount={pendingDecisionsCount}
        latestTelemetry={latestTelemetry}
        recentRuns={recentRuns}
        dataSource={dataSource}
        lastSyncedAt={lastSyncedAt}
        isLoading={isLoadingSeo || isLoadingMonitor || isLoadingWorkflowMap}
        isTriggeringScan={actionLoadingId === 'TRIGGER_RUN'}
        seoError={seoError}
        scanDispatchState={scanDispatchState}
        onDismissScanState={() => setScanDispatchState(null)}
        onRefresh={() => {
          const shouldForceRefresh =
            seoError?.statusCode === 401 ||
            seoError?.statusCode === 403 ||
            monitorError?.statusCode === 401 ||
            monitorError?.statusCode === 403 ||
            workflowMapError?.statusCode === 401 ||
            workflowMapError?.statusCode === 403;
          fetchSeoData(shouldForceRefresh);
          fetchMonitorData(dateRangePreset, customStartDate, customEndDate, shouldForceRefresh);
          fetchWorkflowMapData(shouldForceRefresh);
        }}
        onTriggerScan={handleTriggerRun}
        onOpenPolicies={() => setShowPolicyDrawer(true)}
        onSignOut={signOut}
      />

      <main id="main-content" className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'workflow' && (
          <WorkflowMapTab
            workflowData={workflowMapData}
            isLoading={isLoadingWorkflowMap}
            error={workflowMapError}
            latestTelemetry={latestTelemetry}
            recentRuns={recentRuns}
            cooldownRoutes={cooldownRoutes}
            outcomesLedger={outcomesLedger}
            learnedProfile={learnedProfile}
            pendingDecisionsCount={pendingDecisionsCount}
            dataSource={dataSource}
            onRetry={() => fetchWorkflowMapData(true)}
            onNavigateTab={handleTabChange}
            onOpenPolicies={() => setShowPolicyDrawer(true)}
            onDiscoverGsc={handleDiscoverGscTopics}
            onAddManualTopic={handleAddManualTopic}
            onDismissTopic={handleDismissTopic}
            onTriggerGraph2Draft={handleTriggerGraph2Draft}
            onApprovePublishGuide={handleApprovePublishGuide}
            onRejectGuide={handleRejectGuide}
            onRequestGuideRevision={handleRequestGuideRevision}
          />
        )}

        {activeTab === 'pipeline' && (
          <PipelineTab
            latestTelemetry={latestTelemetry}
            recentRuns={recentRuns}
            cooldownRoutes={cooldownRoutes}
            pendingDecisionsCount={pendingDecisionsCount}
            protectedCount={protectedCount}
            activePoliciesCount={seoPolicies.length}
            githubWorkflowUrl={githubWorkflowUrl}
            isLoading={isLoadingSeo}
            onGoToDecisions={() => handleTabChange('decisions')}
            onOpenPolicies={() => setShowPolicyDrawer(true)}
          />
        )}

        {activeTab === 'decisions' && (
          <DecisionsTab
            packages={seoPackages}
            learnedProfile={learnedProfile}
            queueFilter={queueFilter}
            riskFilter={riskFilter}
            strategyFilter={strategyFilter}
            isLoading={isLoadingSeo}
            seoError={seoError}
            actionLoadingId={actionLoadingId}
            adversarialLoadingId={adversarialLoadingId}
            activePoliciesCount={seoPolicies.length}
            onQueueFilterChange={setQueueFilter}
            onRiskFilterChange={setRiskFilter}
            onStrategyFilterChange={setStrategyFilter}
            onRetryLoad={() => fetchSeoData(true)}
            onBatchApproveLowRisk={handleBatchApproveLowRisk}
            onOpenPolicies={() => setShowPolicyDrawer(true)}
            onDeployCanary={pkg => handleApply(pkg.id, true)}
            onEdit={pkg => setEditingPackage(pkg)}
            onInspectDiff={pkg => setInspectingPackage(pkg)}
            onReject={pkg => setRejectingPackage(pkg)}
            onRollback={handleRollback}
            onDismissAlert={handleDismissAlert}
            onRunCritic={handleRunCritic}
            onApplyCounterPlan={handleApplyCounterPlan}
          />
        )}

        {activeTab === 'outcomes' && (
          <OutcomesTab
            outcomesLedger={outcomesLedger}
            learnedProfile={learnedProfile}
            watchdogReport={watchdogReport}
            highlightedPackageId={highlightedPackageId}
            isAuditingOutcomes={isAuditingOutcomes}
            actionLoadingId={actionLoadingId}
            activePoliciesCount={seoPolicies.length}
            onAuditOutcomes={handleAuditOutcomes}
            onRunWatchdog={handleRunWatchdog}
            onOpenPolicies={() => setShowPolicyDrawer(true)}
          />
        )}

        {activeTab === 'performance' && (
          <PerformanceTab
            monitorData={monitorData}
            isLoadingMonitor={isLoadingMonitor}
            monitorError={monitorError}
            onSelectDateRange={handleSelectDateRange}
            onRetryMonitor={() => fetchMonitorData(dateRangePreset, customStartDate, customEndDate, true)}
          />
        )}
      </main>

      <PolicyDrawer
        isOpen={showPolicyDrawer}
        policies={seoPolicies}
        onClose={() => setShowPolicyDrawer(false)}
        onPromotePolicy={handlePromotePolicy}
      />

      {inspectingPackage && (
        <SerpDiffModal
          pkg={inspectingPackage}
          onClose={() => setInspectingPackage(null)}
          onApprove={(id, deployAsCanary) => handleApply(id, deployAsCanary)}
          onOpenEdit={pkg => {
            setInspectingPackage(null);
            setEditingPackage(pkg);
          }}
          onOpenReject={pkg => {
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
          onConfirmReject={handleConfirmReject}
        />
      )}

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 max-w-sm bg-[#0B1F3A] text-white px-4 py-3 rounded-xl shadow-xl border border-white/15 flex items-center gap-2.5 text-xs font-medium"
        >
          <CheckCircleIcon className="w-4 h-4 text-[#F08A68] shrink-0" />
          <span className="flex-1">{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label="Dismiss notification"
            className="text-white/60 hover:text-white"
          >
            <XIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
