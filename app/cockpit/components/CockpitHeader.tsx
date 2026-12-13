'use client';

import React from 'react';
import Link from 'next/link';
import type { LangGraphRunTelemetry } from '@/lib/agentic-engine/langgraph/state';
import type { ApiErrorState, CockpitTab, RecentRunSummary, ScanDispatchState } from '../types';
import {
  AlertTriangleIcon,
  ExternalLinkIcon,
  PlayIcon,
  RefreshIcon,
  ShieldIcon,
  XIcon,
} from './CockpitIcons';

interface CockpitHeaderProps {
  userEmail: string | null;
  activeTab: CockpitTab;
  onTabChange: (tab: CockpitTab) => void;
  pendingDecisionsCount: number;
  latestTelemetry: LangGraphRunTelemetry | null;
  recentRuns: RecentRunSummary[];
  dataSource: 'supabase' | 'staging_fallback' | null;
  lastSyncedAt: string | null;
  isLoading: boolean;
  isTriggeringScan: boolean;
  seoError: ApiErrorState | null;
  scanDispatchState: ScanDispatchState | null;
  onDismissScanState: () => void;
  onRefresh: () => void;
  onTriggerScan: () => void;
  onOpenPolicies: () => void;
  onSignOut: () => void;
}

function formatRelativeTime(isoString?: string | null): string {
  if (!isoString) return 'Not recorded';
  const ms = new Date(isoString).getTime();
  if (Number.isNaN(ms)) return 'Not recorded';
  const diffMin = Math.max(0, Math.floor((Date.now() - ms) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export default function CockpitHeader({
  userEmail,
  activeTab,
  onTabChange,
  pendingDecisionsCount,
  latestTelemetry,
  recentRuns,
  dataSource,
  lastSyncedAt,
  isLoading,
  isTriggeringScan,
  seoError,
  scanDispatchState,
  onDismissScanState,
  onRefresh,
  onTriggerScan,
  onOpenPolicies,
  onSignOut,
}: CockpitHeaderProps) {
  const latestRunTime = latestTelemetry?.timestamp || recentRuns[0]?.createdAt || null;
  const latestRunId = latestTelemetry?.runId || recentRuns[0]?.runId || 'No run recorded';

  const gw = latestTelemetry?.aiGateway;
  const providerEntries = Object.entries(gw?.providerSuccesses || {}).filter(([, count]) => count > 0);
  const providerLabel =
    providerEntries.length > 0
      ? providerEntries.map(([name, count]) => `${name} (${count})`).join(', ')
      : gw && gw.liveCalls > 0
      ? `Live (${gw.liveCalls})`
      : 'None recorded';
  const hasProviderWarning = Boolean((gw?.mockFallbacks ?? 0) > 0 || (gw?.providerFailures ?? 0) > 0);

  const tabs: Array<{ id: CockpitTab; label: string; shortLabel?: string; count?: number }> = [
    { id: 'workflow', label: 'Workflow Map', shortLabel: 'Map' },
    { id: 'pipeline', label: 'Pipeline' },
    { id: 'decisions', label: 'Decisions', count: pendingDecisionsCount },
    { id: 'outcomes', label: 'Outcomes' },
    { id: 'performance', label: 'Performance', shortLabel: 'Perf' },
  ];

  return (
    <header className="bg-[#FFFFFF] border-b border-[#E5DFD3]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 space-y-4">
        {/* Top Masthead Row */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/"
                className="font-serif text-xl sm:text-2xl font-bold tracking-tight text-[#0B1F3A] hover:opacity-85 transition-opacity"
              >
                SettlementCheck
              </Link>
              <span className="text-xs font-semibold uppercase tracking-[0.06em] px-2 py-0.5 rounded bg-[#FDF2EE] text-[#D9603B] border border-[#F3C4B5]">
                SEO Cockpit
              </span>
            </div>
            <p className="text-xs text-[#64748B] mt-0.5 truncate">
              LangGraph 2-Agent + Deterministic Gate Command
              {userEmail ? ` · ${userEmail}` : ''}
            </p>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onTriggerScan}
              disabled={isTriggeringScan}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <PlayIcon className="w-3.5 h-3.5" />
              <span>{isTriggeringScan ? 'Dispatching' : 'Run LangGraph Scan'}</span>
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              className="min-h-[40px] px-3 py-2 rounded-lg border border-[#E5DFD3] bg-[#FFFFFF] hover:bg-[#F7F4EE] text-[#0B1F3A] text-xs font-semibold transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshIcon className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={onOpenPolicies}
              className="min-h-[40px] px-3 py-2 rounded-lg border border-[#E5DFD3] bg-[#FFFFFF] hover:bg-[#F7F4EE] text-[#0B1F3A] text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
            >
              <ShieldIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Policies</span>
            </button>

            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[40px] px-3 py-2 rounded-lg border border-[#E5DFD3] bg-[#F7F4EE] hover:bg-[#EFEAE0] text-[#475569] text-xs font-semibold transition-colors"
            >
              Sign Out
            </button>
          </div>
        </div>

        {/* System Health Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="p-3 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3] min-w-0">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
              Last LangGraph Run
            </span>
            <span className="block font-mono tabular-nums text-sm font-bold text-[#0B1F3A] mt-0.5 truncate">
              {formatRelativeTime(latestRunTime)}
            </span>
            <span className="block font-mono tabular-nums text-[11px] text-[#475569] truncate">
              {latestRunId}
            </span>
          </div>

          <div className="p-3 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3] min-w-0">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
              AI Provider
            </span>
            <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
              <span className="font-mono tabular-nums text-sm font-bold text-[#0B1F3A] truncate">
                {providerLabel}
              </span>
              {hasProviderWarning && (
                <span className="shrink-0 px-1.5 py-0.5 rounded bg-[#FDF2EE] border border-[#F3C4B5] text-[#D9603B] font-mono text-[10px] font-bold">
                  {gw?.mockFallbacks ? `${gw.mockFallbacks} mock` : `${gw?.providerFailures} err`}
                </span>
              )}
            </div>
            <span className="block font-mono tabular-nums text-[11px] text-[#475569] truncate">
              {gw ? `${gw.liveCalls} live calls · ${gw.retries} retries` : 'No gateway stats'}
            </span>
          </div>

          <div className="p-3 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3] min-w-0">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
              Data Source
            </span>
            <span className="block font-mono tabular-nums text-sm font-bold text-[#0B1F3A] mt-0.5 truncate">
              {seoError
                ? `Sync error (${seoError.statusCode})`
                : dataSource === 'supabase'
                ? 'Supabase Live'
                : dataSource === 'staging_fallback'
                ? 'Staging Fallback'
                : 'Connecting'}
            </span>
            <span className="block font-mono tabular-nums text-[11px] text-[#475569] truncate">
              {lastSyncedAt
                ? `Synced ${new Date(lastSyncedAt).toLocaleTimeString('en-GB')}`
                : 'Awaiting sync'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onTabChange('decisions')}
            className="p-3 rounded-lg bg-[#F7F4EE] hover:bg-[#EFEAE0] border border-[#E5DFD3] text-left transition-colors min-w-0"
          >
            <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
              Pending Decisions
            </span>
            <span
              className={`block font-mono tabular-nums text-sm font-bold mt-0.5 ${
                pendingDecisionsCount > 0 ? 'text-[#D9603B]' : 'text-[#0B1F3A]'
              }`}
            >
              {pendingDecisionsCount} {pendingDecisionsCount === 1 ? 'package' : 'packages'}
            </span>
            <span className="block text-[11px] text-[#475569] truncate">
              {pendingDecisionsCount > 0 ? 'Open Decisions queue' : 'Queue reviewed'}
            </span>
          </button>
        </div>

        {/* Explicit Sync / Auth Error Banner */}
        {seoError && (
          <div
            role="alert"
            className="p-3.5 rounded-lg bg-[#F4E1DC] border border-[#A8341F]/30 text-[#0B1F3A] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangleIcon className="w-4 h-4 text-[#A8341F] shrink-0 mt-0.5" />
              <div className="text-xs space-y-0.5">
                <p className="font-semibold text-[#A8341F]">
                  Cockpit data request failed (HTTP {seoError.statusCode})
                </p>
                <p className="text-[#1E293B]">
                  {seoError.statusCode === 401 || seoError.statusCode === 403
                    ? `${seoError.message} Sign out and re-authenticate with an authorised administrator account.`
                    : seoError.message}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onRefresh}
                className="px-3 py-1.5 rounded-md bg-[#0B1F3A] text-white text-xs font-semibold"
              >
                Retry Sync
              </button>
              {(seoError.statusCode === 401 || seoError.statusCode === 403) && (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="px-3 py-1.5 rounded-md border border-[#A8341F]/40 bg-white text-[#A8341F] text-xs font-semibold"
                >
                  Sign Out
                </button>
              )}
            </div>
          </div>
        )}

        {/* GitHub Actions Scan Dispatch Notice */}
        {scanDispatchState && scanDispatchState.status !== 'idle' && (
          <div
            className={`p-3.5 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              scanDispatchState.status === 'error'
                ? 'bg-[#F4E1DC] border-[#A8341F]/30'
                : 'bg-[#FDF2EE] border-[#F3C4B5]'
            }`}
          >
            <div className="text-xs text-[#1E293B] space-y-1">
              <p className="font-semibold text-[#0B1F3A]">
                {scanDispatchState.status === 'dispatched'
                  ? 'LangGraph Scan Dispatched to GitHub Actions'
                  : scanDispatchState.status === 'manual_required'
                  ? 'Manual GitHub Actions Trigger Required'
                  : 'Workflow Dispatch Failed'}
              </p>
              <p className="leading-relaxed">{scanDispatchState.message}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {scanDispatchState.workflowUrl && (
                <a
                  href={scanDispatchState.workflowUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-md bg-[#0B1F3A] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <span>Open GitHub Actions</span>
                  <ExternalLinkIcon className="w-3.5 h-3.5" />
                </a>
              )}
              <button
                type="button"
                onClick={onDismissScanState}
                aria-label="Dismiss scan notice"
                className="p-1.5 rounded-md border border-[#E5DFD3] bg-white text-[#475569] hover:text-[#0B1F3A]"
              >
                <XIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* 5-Tab Segmented Navigation (Zero horizontal overflow / clipping at 375px) */}
        <nav aria-label="Cockpit sections" className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-[#EFEAE0] border border-[#E5DFD3]">
          {tabs.map(tab => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[40px] px-1 sm:px-3 py-2 rounded-lg text-[10px] sm:text-xs font-semibold transition-all flex items-center justify-center gap-1 sm:gap-1.5 min-w-0 ${
                  isActive
                    ? 'bg-[#0B1F3A] text-white shadow-sm'
                    : 'text-[#475569] hover:text-[#0B1F3A] hover:bg-white/60'
                }`}
              >
                {tab.shortLabel ? (
                  <>
                    <span className="sm:hidden truncate">{tab.shortLabel}</span>
                    <span className="hidden sm:inline truncate">{tab.label}</span>
                  </>
                ) : (
                  <span className="truncate">{tab.label}</span>
                )}
                {typeof tab.count === 'number' && (
                  <span
                    className={`font-mono tabular-nums text-[10px] px-1.5 py-0.2 rounded-full shrink-0 ${
                      isActive
                        ? 'bg-[#D9603B] text-white'
                        : tab.count > 0
                        ? 'bg-[#FDF2EE] text-[#D9603B] border border-[#F3C4B5]'
                        : 'bg-white/70 text-[#64748B]'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
