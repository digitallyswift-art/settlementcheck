'use client';

import React from 'react';
import type { LearnedStrategyProfile } from '@/lib/agentic-engine/types';
import type {
  ApiErrorState,
  CockpitSeoPackage,
  DecisionQueueFilter,
  RiskFilter,
} from '../types';
import { AlertTriangleIcon, ShieldIcon } from './CockpitIcons';
import OpportunityDecisionCard from './OpportunityDecisionCard';

interface DecisionsTabProps {
  packages: CockpitSeoPackage[];
  learnedProfile: LearnedStrategyProfile | null;
  queueFilter: DecisionQueueFilter;
  riskFilter: RiskFilter;
  strategyFilter: string;
  isLoading: boolean;
  seoError: ApiErrorState | null;
  actionLoadingId: string | null;
  adversarialLoadingId: string | null;
  activePoliciesCount: number;
  onQueueFilterChange: (filter: DecisionQueueFilter) => void;
  onRiskFilterChange: (filter: RiskFilter) => void;
  onStrategyFilterChange: (strategy: string) => void;
  onRetryLoad: () => void;
  onBatchApproveLowRisk: () => void;
  onOpenPolicies: () => void;
  onDeployCanary: (pkg: CockpitSeoPackage) => void;
  onEdit: (pkg: CockpitSeoPackage) => void;
  onInspectDiff: (pkg: CockpitSeoPackage) => void;
  onReject: (pkg: CockpitSeoPackage) => void;
  onRollback: (pkg: CockpitSeoPackage) => void;
  onDismissAlert: (packageId: string) => void;
  onRunCritic: (pkg: CockpitSeoPackage) => void;
  onApplyCounterPlan: (pkg: CockpitSeoPackage) => void;
}

const isLiveStatus = (s: string) => s === 'APPLIED' || s === 'CANARY' || s === 'PERMANENT';
const isRejectedStatus = (s: string) => s === 'REJECTED' || s === 'ROLLED_BACK';
const isPendingStatus = (s: string) => !isLiveStatus(s) && !isRejectedStatus(s);

export default function DecisionsTab({
  packages,
  learnedProfile,
  queueFilter,
  riskFilter,
  strategyFilter,
  isLoading,
  seoError,
  actionLoadingId,
  adversarialLoadingId,
  activePoliciesCount,
  onQueueFilterChange,
  onRiskFilterChange,
  onStrategyFilterChange,
  onRetryLoad,
  onBatchApproveLowRisk,
  onOpenPolicies,
  onDeployCanary,
  onEdit,
  onInspectDiff,
  onReject,
  onRollback,
  onDismissAlert,
  onRunCritic,
  onApplyCounterPlan,
}: DecisionsTabProps) {
  const readyCount = packages.filter(p => isPendingStatus(p.status) && !p.isProtectedRoute).length;
  const protectedCount = packages.filter(p => isPendingStatus(p.status) && p.isProtectedRoute).length;
  const liveCount = packages.filter(p => isLiveStatus(p.status)).length;
  const rejectedCount = packages.filter(p => isRejectedStatus(p.status)).length;

  const lowRiskPendingCount = packages.filter(
    p => isPendingStatus(p.status) && p.deploymentRisk === 'LOW_RISK'
  ).length;

  const queueFiltered = packages.filter(pkg => {
    if (queueFilter === 'ALL') return true;
    if (queueFilter === 'READY_TO_DEPLOY') return isPendingStatus(pkg.status) && !pkg.isProtectedRoute;
    if (queueFilter === 'PROTECTED_CORE') return isPendingStatus(pkg.status) && Boolean(pkg.isProtectedRoute);
    if (queueFilter === 'LIVE_CANARY') return isLiveStatus(pkg.status);
    if (queueFilter === 'REJECTED_ROLLED_BACK') return isRejectedStatus(pkg.status);
    return true;
  });

  const filteredPackages = queueFiltered.filter(pkg => {
    const risk = pkg.deploymentRisk || 'MEDIUM_RISK';
    const matchesRisk =
      riskFilter === 'ALL_RISK'
        ? true
        : riskFilter === 'HIGH_CRITICAL_RISK'
        ? risk === 'HIGH_RISK' || risk === 'CRITICAL_RISK'
        : risk === riskFilter;
    const matchesStrategy =
      strategyFilter === 'ALL' ? true : (pkg.actionType || 'META_RECALIBRATION') === strategyFilter;
    return matchesRisk && matchesStrategy;
  });

  const queueTabs: Array<{ id: DecisionQueueFilter; label: string; count: number }> = [
    { id: 'ALL', label: 'All', count: packages.length },
    { id: 'READY_TO_DEPLOY', label: 'Ready to review', count: readyCount },
    { id: 'PROTECTED_CORE', label: 'Core pages', count: protectedCount },
    { id: 'LIVE_CANARY', label: '14-day trial / Live', count: liveCount },
    { id: 'REJECTED_ROLLED_BACK', label: 'Declined', count: rejectedCount },
  ];

  return (
    <div className="space-y-4">
      {/* Filter & Batch Action Bar (Zero Clipping on 375px Mobile) */}
      <section className="bg-white rounded-xl border border-[#E5DFD3] p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {queueTabs.map(qt => {
            const active = queueFilter === qt.id;
            return (
              <button
                key={qt.id}
                type="button"
                onClick={() => onQueueFilterChange(qt.id)}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 border ${
                  active
                    ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                    : 'bg-[#F7F4EE] text-[#1E293B] border-[#E5DFD3] hover:bg-[#EFEAE0]'
                }`}
              >
                <span>{qt.label}</span>
                <span
                  className={`font-mono tabular-nums text-[10px] px-1.5 py-0.2 rounded ${
                    active ? 'bg-white/15 text-white' : 'bg-white text-[#475569]'
                  }`}
                >
                  {qt.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-[#E5DFD3]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 flex-1 max-w-xl">
            <label className="block">
              <span className="sr-only">Filter by risk tier</span>
              <select
                value={riskFilter}
                onChange={e => onRiskFilterChange(e.target.value as RiskFilter)}
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#E5DFD3] bg-white text-xs font-medium text-[#0B1F3A] focus:outline-none focus:ring-2 focus:ring-[#D9603B]"
              >
                <option value="ALL_RISK">All safety levels</option>
                <option value="LOW_RISK">Safe changes only</option>
                <option value="MEDIUM_RISK">Standard review</option>
                <option value="HIGH_CRITICAL_RISK">Review carefully</option>
              </select>
            </label>

            <label className="block">
              <span className="sr-only">Filter by change type</span>
              <select
                value={strategyFilter}
                onChange={e => onStrategyFilterChange(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-[#E5DFD3] bg-white text-xs font-medium text-[#0B1F3A] focus:outline-none focus:ring-2 focus:ring-[#D9603B]"
              >
                <option value="ALL">All change types</option>
                <option value="CONTENT_DEPTH_UPGRADE">Page depth upgrade</option>
                <option value="META_RECALIBRATION">Title &amp; Google snippet</option>
                <option value="STATUTORY_COMPARISON_TABLE">Comparison table</option>
                <option value="STATUTORY_CASE_STUDY">Worked example</option>
                <option value="IN_PROSE_INTERNAL_LINK">Helpful internal link</option>
                <option value="DIGITAL_PR_PITCH">Digital PR outreach</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {lowRiskPendingCount > 0 && (
              <button
                type="button"
                onClick={onBatchApproveLowRisk}
                disabled={actionLoadingId === 'BATCH_LOW_RISK'}
                className="min-h-[42px] px-3.5 py-2 rounded-lg bg-[#0B1F3A] hover:bg-[#1A2F4E] text-white text-xs font-semibold transition-colors disabled:opacity-50"
              >
                {actionLoadingId === 'BATCH_LOW_RISK'
                  ? 'Applying...'
                  : `Approve ${lowRiskPendingCount} safe change${lowRiskPendingCount === 1 ? '' : 's'}`}
              </button>
            )}
            <button
              type="button"
              onClick={onOpenPolicies}
              className="min-h-[42px] px-3.5 py-2 rounded-lg border border-[#E5DFD3] bg-[#F7F4EE] hover:bg-[#EFEAE0] text-[#0B1F3A] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <ShieldIcon className="w-3.5 h-3.5" />
              <span>Guardrail rules ({activePoliciesCount})</span>
            </button>
          </div>
        </div>
      </section>

      {/* Honest Error / Loading / Empty / List Rendering */}
      {isLoading && packages.length === 0 ? (
        <div className="space-y-4">
          <div className="h-52 rounded-xl bg-white border border-[#E5DFD3] animate-pulse" />
          <div className="h-52 rounded-xl bg-white border border-[#E5DFD3] animate-pulse" />
        </div>
      ) : seoError && packages.length === 0 ? (
        <div className="p-6 rounded-xl bg-white border border-[#A8341F]/30 text-center space-y-3">
          <AlertTriangleIcon className="w-6 h-6 text-[#A8341F] mx-auto" />
          <h3 className="font-serif text-lg font-bold text-[#0B1F3A]">
            Unable to Load SEO Decisions (HTTP {seoError.statusCode})
          </h3>
          <p className="text-xs text-[#475569] max-w-md mx-auto">
            {seoError.message}
          </p>
          <button
            type="button"
            onClick={onRetryLoad}
            className="px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold"
          >
            Retry Fetch
          </button>
        </div>
      ) : filteredPackages.length === 0 ? (
        <div className="p-8 rounded-xl bg-white border border-[#E5DFD3] text-center space-y-2">
          <h3 className="font-serif text-lg font-bold text-[#0B1F3A]">
            {packages.length === 0
              ? 'No Staged SEO Packages Yet'
              : 'No Packages Match Current Filters'}
          </h3>
          <p className="text-xs text-[#475569] max-w-md mx-auto">
            {packages.length === 0
              ? 'No SEO action packages were returned from Supabase or local staging. Run a LangGraph scan via GitHub Actions to generate new opportunities.'
              : 'Adjust the queue, risk tier, or strategy filter above to view other packages.'}
          </p>
          {packages.length > 0 && queueFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => {
                onQueueFilterChange('ALL');
                onRiskFilterChange('ALL_RISK');
                onStrategyFilterChange('ALL');
              }}
              className="mt-2 px-4 py-2 rounded-lg border border-[#E5DFD3] bg-[#F7F4EE] text-xs font-semibold text-[#0B1F3A]"
            >
              Show All {packages.length} Packages
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredPackages.map(pkg => (
            <OpportunityDecisionCard
              key={pkg.id}
              pkg={pkg}
              learnedProfile={learnedProfile}
              actionLoadingId={actionLoadingId}
              adversarialLoadingId={adversarialLoadingId}
              onDeployCanary={onDeployCanary}
              onEdit={onEdit}
              onInspectDiff={onInspectDiff}
              onReject={onReject}
              onRollback={onRollback}
              onDismissAlert={onDismissAlert}
              onRunCritic={onRunCritic}
              onApplyCounterPlan={onApplyCounterPlan}
            />
          ))}
        </div>
      )}
    </div>
  );
}
