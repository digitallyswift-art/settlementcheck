'use client';

import React, { useState } from 'react';
import type {
  LearnedStrategyProfile,
  OutcomesLedgerEntry,
} from '@/lib/agentic-engine/types';
import { RefreshIcon, ShieldIcon } from './CockpitIcons';

interface OutcomesTabProps {
  outcomesLedger: OutcomesLedgerEntry[];
  learnedProfile: LearnedStrategyProfile | null;
  watchdogReport: any | null;
  highlightedPackageId: string | null;
  isAuditingOutcomes: boolean;
  actionLoadingId: string | null;
  activePoliciesCount: number;
  onAuditOutcomes: () => void;
  onRunWatchdog: () => void;
  onOpenPolicies: () => void;
}

const KNOWN_STRATEGIES = [
  'CONTENT_DEPTH_UPGRADE',
  'STATUTORY_COMPARISON_TABLE',
  'META_RECALIBRATION',
  'INTERNAL_LINK_BOOST',
  'IN_PROSE_INTERNAL_LINK',
  'STATUTORY_CASE_STUDY',
  'DIGITAL_PR_PITCH',
  'CONTENT_GAP_BRIEF',
];

export default function OutcomesTab({
  outcomesLedger,
  watchdogReport,
  highlightedPackageId,
  isAuditingOutcomes,
  actionLoadingId,
  activePoliciesCount,
  onAuditOutcomes,
  onRunWatchdog,
  onOpenPolicies,
}: OutcomesTabProps) {
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Exclude seed fixtures (tagged `source: 'seed'` by SeoOutcomesLedger.getLedger) so only real deployments are reported
  const realLedger = outcomesLedger.filter(
    entry =>
      entry.packageId &&
      entry.source !== 'seed' &&
      !entry.packageId.startsWith('pkg_seed_')
  );

  const totalTracked = realLedger.length;
  const confirmedUplifts = realLedger.filter(e => e.overallOutcome === 'CONFIRMED_UPLIFT').length;
  const steadyTracking = realLedger.filter(e => e.overallOutcome === 'STEADY_TRACKING').length;
  const regressions = realLedger.filter(e => e.overallOutcome === 'REGRESSION_ALERT').length;
  const rolledBack = realLedger.filter(e => e.overallOutcome === 'ROLLED_BACK').length;

  const empiricalWinRatePct =
    totalTracked > 0
      ? Math.round(((confirmedUplifts + steadyTracking * 0.5) / totalTracked) * 1000) / 10
      : null;

  const totalClickDelta = realLedger.reduce((acc, e) => acc + (e.clickDelta || 0), 0);
  const avgRankImprovementPct =
    totalTracked > 0
      ? Math.round(
          (realLedger.reduce((acc, e) => acc + (e.rankImprovementPct || 0), 0) / totalTracked) * 10
        ) / 10
      : null;

  // Per-strategy real aggregation
  const strategyBuckets = new Map<string, OutcomesLedgerEntry[]>();
  for (const strat of KNOWN_STRATEGIES) strategyBuckets.set(strat, []);
  for (const entry of realLedger) {
    const key = entry.strategy || 'META_RECALIBRATION';
    const arr = strategyBuckets.get(key) || [];
    arr.push(entry);
    strategyBuckets.set(key, arr);
  }

  const strategyRows = Array.from(strategyBuckets.entries()).map(([strategy, entries]) => {
    const n = entries.length;
    const wins = entries.filter(e => e.overallOutcome === 'CONFIRMED_UPLIFT').length;
    const steady = entries.filter(e => e.overallOutcome === 'STEADY_TRACKING').length;
    const winRate = n > 0 ? Math.round(((wins + 0.5 * steady) / n) * 1000) / 10 : null;
    const avgRank =
      n > 0
        ? Math.round((entries.reduce((a, e) => a + (e.rankImprovementPct || 0), 0) / n) * 10) / 10
        : null;
    const clicks = entries.reduce((a, e) => a + (e.clickDelta || 0), 0);
    return { strategy, n, wins, steady, winRate, avgRank, clicks };
  });

  const filteredEntries = realLedger.filter(entry => {
    const matchesStatus = statusFilter === 'ALL' || entry.overallOutcome === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      entry.query.toLowerCase().includes(q) ||
      entry.targetUrl.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* 1. Action Bar & Controls */}
      <section className="bg-white rounded-xl border border-[#E5DFD3] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">
            Approved Changes History
          </h2>
          <p className="text-xs text-[#475569] mt-0.5">
            Tracks Google clicks and rankings at Day 7, Day 14, and Day 28 compared to before each change went live.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onAuditOutcomes}
            disabled={isAuditingOutcomes}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0B1F3A] hover:bg-[#1A2F4E] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshIcon className={`w-3.5 h-3.5 ${isAuditingOutcomes ? 'animate-spin' : ''}`} />
            <span>{isAuditingOutcomes ? 'Checking Google...' : 'Refresh Google results'}</span>
          </button>

          <button
            type="button"
            onClick={onRunWatchdog}
            disabled={actionLoadingId === 'RUN_WATCHDOG'}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#E5DFD3] bg-[#F7F4EE] hover:bg-[#EFEAE0] text-[#0B1F3A] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <ShieldIcon className="w-3.5 h-3.5" />
            <span>{actionLoadingId === 'RUN_WATCHDOG' ? 'Checking...' : 'Check for drops'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenPolicies}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#E5DFD3] bg-white hover:bg-[#F7F4EE] text-[#0B1F3A] text-xs font-semibold"
          >
            Guardrail rules ({activePoliciesCount})
          </button>
        </div>
      </section>

      {/* Watchdog Result Strip */}
      {watchdogReport && (
        <div className="p-4 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <span className="font-semibold text-[#0B1F3A] block">
              Degradation Watchdog Run Complete
            </span>
            <span className="text-[#475569]">
              Evaluated {watchdogReport.activePackagesEvaluated} live package(s):{' '}
              {watchdogReport.alertsTriggered} alert(s), {watchdogReport.autoRollbacksTriggered} auto-rollback(s).
            </span>
          </div>
          <span className="font-mono text-[11px] text-[#64748B]">
            {new Date().toLocaleTimeString('en-GB')}
          </span>
        </div>
      )}

      {/* 2. Honest KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-[#E5DFD3] p-4">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
            Tracked Deployments
          </span>
          <span className="block font-mono tabular-nums text-2xl font-bold text-[#0B1F3A] mt-1">
            {totalTracked}
          </span>
          <span className="block text-[11px] text-[#475569]">
            {confirmedUplifts} uplifts · {regressions} regressions
          </span>
        </div>

        <div className="bg-white rounded-xl border border-[#E5DFD3] p-4">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
            Empirical Win Rate
          </span>
          <span className="block font-mono tabular-nums text-2xl font-bold text-[#0B1F3A] mt-1">
            {empiricalWinRatePct !== null ? `${empiricalWinRatePct}%` : 'Insufficient data'}
          </span>
          <span className="block text-[11px] text-[#475569]">
            {totalTracked === 0 ? '0 tracked outcomes' : `Based on ${totalTracked} live entries`}
          </span>
        </div>

        <div className="bg-white rounded-xl border border-[#E5DFD3] p-4">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
            Avg Rank Movement
          </span>
          <span className="block font-mono tabular-nums text-2xl font-bold text-[#0B1F3A] mt-1">
            {avgRankImprovementPct !== null
              ? `${avgRankImprovementPct >= 0 ? '+' : ''}${avgRankImprovementPct}%`
              : 'Insufficient data'}
          </span>
          <span className="block text-[11px] text-[#475569]">
            vs Day 0 baseline position
          </span>
        </div>

        <div className="bg-white rounded-xl border border-[#E5DFD3] p-4">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
            Net Click Delta
          </span>
          <span className="block font-mono tabular-nums text-2xl font-bold text-[#D9603B] mt-1">
            {totalTracked > 0 ? `${totalClickDelta >= 0 ? '+' : ''}${totalClickDelta}` : '0'}
          </span>
          <span className="block text-[11px] text-[#475569]">
            {rolledBack} rolled back
          </span>
        </div>
      </div>

      {/* 3. Honest Warming / Empty State when < 3 real outcomes */}
      {totalTracked < 3 && (
        <section className="rounded-xl bg-[#FDF2EE] border border-[#F3C4B5] p-5 space-y-2">
          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.06em] text-[#D9603B] block">
            {totalTracked === 0 ? 'No Tracked Outcomes Yet' : `Ledger Warming (${totalTracked} of 3 minimum sample)`}
          </span>
          <h3 className="font-serif text-base font-bold text-[#0B1F3A]">
            Empirical Strategy Learning Requires Live Post-Deploy Observation
          </h3>
          <p className="text-xs text-[#1E293B] leading-relaxed max-w-2xl">
            {totalTracked === 0
              ? 'Deploy a validated SEO package from the Decisions tab (or run a 14-day Canary) to lock an immutable Day 0 GSC baseline. Checkpoints record automatically at Day 7, Day 14, and Day 28.'
              : `Only ${totalTracked} real deployment(s) have entered the ledger so far. Win rates will stabilise once at least 3 deployments complete their Day 14 and Day 28 GSC checkpoints.`}
          </p>
        </section>
      )}

      {/* 4. Strategy Effectiveness Table */}
      <section className="bg-white rounded-xl border border-[#E5DFD3] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5DFD3]">
          <h3 className="font-serif text-base font-bold text-[#0B1F3A]">
            Strategy Effectiveness (Real Ledger Samples Only)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F7F4EE] border-b border-[#E5DFD3] text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                <th className="py-2.5 px-4">Strategy</th>
                <th className="py-2.5 px-4 text-right">Samples</th>
                <th className="py-2.5 px-4 text-right">Win Rate</th>
                <th className="py-2.5 px-4 text-right">Avg Rank Delta</th>
                <th className="py-2.5 px-4 text-right">Click Delta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5DFD3] text-xs">
              {strategyRows.map(row => (
                <tr key={row.strategy} className="hover:bg-[#F7F4EE]/60">
                  <td className="py-2.5 px-4 font-mono font-semibold text-[#0B1F3A]">
                    {row.strategy}
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-right text-[#475569]">
                    {row.n}
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-right">
                    {row.n === 0 || row.winRate === null ? (
                      <span className="text-[#64748B]">Insufficient data (0 tracked)</span>
                    ) : (
                      <span className="font-bold text-[#0B1F3A]">{row.winRate}%</span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-right text-[#475569]">
                    {row.n === 0 || row.avgRank === null
                      ? '-'
                      : `${row.avgRank >= 0 ? '+' : ''}${row.avgRank}%`}
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-right text-[#0B1F3A]">
                    {row.n === 0 ? '-' : `${row.clicks >= 0 ? '+' : ''}${row.clicks}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 5. Tracked Outcomes List */}
      {totalTracked > 0 && (
        <section id="deployed-optimizations-table" className="bg-white rounded-xl border border-[#E5DFD3] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="font-serif text-base font-bold text-[#0B1F3A]">
              Tracked Optimisations ({filteredEntries.length})
            </h3>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="search"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Filter by query or route"
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#E5DFD3] text-xs text-[#0B1F3A] focus:outline-none focus:ring-2 focus:ring-[#D9603B]"
              />
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#E5DFD3] text-xs text-[#0B1F3A] bg-white focus:outline-none focus:ring-2 focus:ring-[#D9603B]"
              >
                <option value="ALL">All Outcomes</option>
                <option value="CONFIRMED_UPLIFT">Confirmed Uplift</option>
                <option value="STEADY_TRACKING">Steady Tracking</option>
                <option value="NEUTRAL">Neutral</option>
                <option value="REGRESSION_ALERT">Regression Alert</option>
                <option value="ROLLED_BACK">Rolled Back</option>
              </select>
            </div>
          </div>

          <div className="space-y-3">
            {filteredEntries.map(entry => {
              const isHighlighted = highlightedPackageId === entry.packageId;
              const route = entry.targetUrl.replace('https://settlementcheck.co.uk', '') || '/';
              return (
                <div
                  key={entry.packageId}
                  id={`package-row-${entry.packageId}`}
                  className={`p-4 rounded-lg border transition-colors ${
                    isHighlighted
                      ? 'bg-[#FDF2EE] border-[#D9603B]'
                      : 'bg-[#F7F4EE] border-[#E5DFD3]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-serif text-sm font-bold text-[#0B1F3A]">
                        &ldquo;{entry.query}&rdquo;
                      </p>
                      <span className="font-mono text-xs text-[#D9603B] break-all">
                        {route} · {entry.strategy}
                      </span>
                    </div>
                    <span
                      className={`font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded border shrink-0 self-start ${
                        entry.overallOutcome === 'REGRESSION_ALERT' || entry.overallOutcome === 'ROLLED_BACK'
                          ? 'bg-[#F4E1DC] text-[#A8341F] border-[#A8341F]/30'
                          : 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                      }`}
                    >
                      {entry.overallOutcome.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono tabular-nums">
                    <div className="p-2 rounded bg-white border border-[#E5DFD3]">
                      <span className="block text-[10px] text-[#64748B] font-sans">Baseline Pos</span>
                      <strong className="text-[#0B1F3A]">{entry.baseline.position.toFixed(1)}</strong>
                    </div>
                    <div className="p-2 rounded bg-white border border-[#E5DFD3]">
                      <span className="block text-[10px] text-[#64748B] font-sans">Latest Pos</span>
                      <strong className="text-[#0B1F3A]">
                        {(entry.latestMetrics?.position ?? entry.baseline.position).toFixed(1)}
                      </strong>
                    </div>
                    <div className="p-2 rounded bg-white border border-[#E5DFD3]">
                      <span className="block text-[10px] text-[#64748B] font-sans">Click Delta</span>
                      <strong className="text-[#D9603B]">
                        {(entry.clickDelta ?? 0) >= 0 ? `+${entry.clickDelta ?? 0}` : entry.clickDelta}
                      </strong>
                    </div>
                    <div className="p-2 rounded bg-white border border-[#E5DFD3]">
                      <span className="block text-[10px] text-[#64748B] font-sans">Checkpoints</span>
                      <strong className="text-[#0B1F3A]">
                        {[
                          entry.checkpoints?.day7 ? 'D7' : null,
                          entry.checkpoints?.day14 ? 'D14' : null,
                          entry.checkpoints?.day28 ? 'D28' : null,
                        ]
                          .filter(Boolean)
                          .join(' / ') || 'Day 0'}
                      </strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
