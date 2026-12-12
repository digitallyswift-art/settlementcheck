'use client';

import React from 'react';
import type { LangGraphRunTelemetry } from '@/lib/agentic-engine/langgraph/state';
import type { CooldownRouteEntry, RecentRunSummary } from '../types';
import { ClockIcon, ExternalLinkIcon, ShieldIcon } from './CockpitIcons';

interface PipelineTabProps {
  latestTelemetry: LangGraphRunTelemetry | null;
  recentRuns: RecentRunSummary[];
  cooldownRoutes: CooldownRouteEntry[];
  pendingDecisionsCount: number;
  protectedCount: number;
  activePoliciesCount: number;
  githubWorkflowUrl: string;
  isLoading: boolean;
  onGoToDecisions: () => void;
  onOpenPolicies: () => void;
}

const EXCLUSION_REASON_LABELS: Record<string, string> = {
  HEALTHY_NO_ACTION_NEEDED: 'Healthy CTR',
  BELOW_QUALITY_FLOOR: 'Below quality floor',
  COOLDOWN_28D: '28d cooldown',
  BRAND_QUERY: 'Brand query',
  BANNED_US_TERM: 'US term',
  NOINDEX_PAGE: 'Noindex',
  LOCKED_TITLE_CONFLICT: 'Locked title',
  CORE_MONEY_PAGE_CAP: 'Core page cap',
  POSITION_OUT_OF_RANGE: 'Position > 20',
};

function formatExclusionReason(reason: string): string {
  return EXCLUSION_REASON_LABELS[reason] || reason.toLowerCase().replace(/_/g, ' ');
}

export default function PipelineTab({
  latestTelemetry,
  recentRuns,
  cooldownRoutes,
  pendingDecisionsCount,
  protectedCount,
  activePoliciesCount,
  githubWorkflowUrl,
  isLoading,
  onGoToDecisions,
  onOpenPolicies,
}: PipelineTabProps) {
  if (isLoading && !latestTelemetry && recentRuns.length === 0) {
    return (
      <div className="space-y-4">
        <div className="h-36 rounded-xl bg-white border border-[#E5DFD3] animate-pulse" />
        <div className="h-44 rounded-xl bg-white border border-[#E5DFD3] animate-pulse" />
        <div className="h-56 rounded-xl bg-white border border-[#E5DFD3] animate-pulse" />
      </div>
    );
  }

  const sel = latestTelemetry?.selection;
  const exec = latestTelemetry?.execution;
  const gw = latestTelemetry?.aiGateway;

  const validatedCount = exec?.validatedCount ?? recentRuns[0]?.validatedCount ?? 0;
  const totalProcessed =
    exec ? exec.validatedCount + exec.rejectedCount : recentRuns[0]?.actionsCount ?? 0;
  const livePagesRead = exec?.livePagesRead ?? recentRuns[0]?.livePagesRead ?? 0;
  const selfCorrections = exec?.selfCorrections ?? recentRuns[0]?.selfCorrections ?? 0;
  const counterPlans = exec?.criticVerdicts.counterPlanRecommended ?? 0;
  const approvedAsIs = exec?.criticVerdicts.approvedAsIs ?? 0;
  const vetoed = exec?.criticVerdicts.vetoDestructive ?? 0;
  const transitions = exec?.totalTransitions ?? 0;

  const exclusionEntries = sel
    ? Object.entries(sel.excludedByReason || {}).sort((a, b) => b[1] - a[1])
    : [];

  const providerSummary = gw
    ? Object.entries(gw.providerSuccesses || {})
        .filter(([, count]) => count > 0)
        .map(([name, count]) => `${name} (${count})`)
        .join(', ') || 'None recorded'
    : 'Not recorded';

  return (
    <div className="space-y-6">
      {/* 1. Executive Verdict Banner (aligned with Digest Email) */}
      <section className="rounded-xl bg-[#0B1F3A] text-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[#F08A68]">
            LangGraph 2-Agent + Deterministic Gate · Stage 2 Smart Select
          </span>
          {latestTelemetry?.timestamp && (
            <span className="font-mono tabular-nums text-[11px] text-[#CBD5E1]">
              {new Date(latestTelemetry.timestamp).toLocaleString('en-GB')}
            </span>
          )}
        </div>

        <div className="space-y-2 max-w-3xl">
          <h1 className="font-serif text-xl sm:text-2xl font-bold leading-snug text-white">
            {totalProcessed > 0
              ? `${validatedCount} of ${totalProcessed} SEO Opportunities Validated`
              : 'Awaiting First LangGraph Run Telemetry'}
          </h1>
          <p className="text-sm text-[#E2E8F0] leading-relaxed">
            {totalProcessed > 0
              ? `Agent 1 inspected ${livePagesRead}/${totalProcessed} live pages, the Deterministic Safety Gate caught ${selfCorrections} draft issue(s), and Agent 2 tightened ${counterPlans} counter-plan(s). ${
                  protectedCount > 0
                    ? `${protectedCount} protected core route package(s) require manual review.`
                    : ''
                }`
              : 'No LangGraph run telemetry is stored yet. Trigger the GitHub Actions Sentinel workflow to generate live-page-aware packages and populate this scorecard.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onGoToDecisions}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-semibold transition-colors"
          >
            Review {pendingDecisionsCount} Decision{pendingDecisionsCount === 1 ? '' : 's'}
          </button>
          <button
            type="button"
            onClick={onOpenPolicies}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/20 text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
          >
            <ShieldIcon className="w-3.5 h-3.5" />
            <span>Guardrail Policies ({activePoliciesCount})</span>
          </button>
          <a
            href={githubWorkflowUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-3.5 py-2 rounded-lg text-[#E2E8F0] hover:text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <span>GitHub Workflow</span>
            <ExternalLinkIcon className="w-3.5 h-3.5" />
          </a>
        </div>
      </section>

      {/* 2. Stage 2 Smart Select Funnel Card */}
      <section className="bg-white rounded-xl border border-[#E5DFD3] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">
              Stage 2 Smart Select Funnel
            </h2>
            <p className="text-xs text-[#475569]">
              Canonical page rollup, 28-day cooldown enforcement, empirical CTR curve, and balanced portfolio slots
            </p>
          </div>
          <span className="font-mono text-[11px] font-semibold px-2.5 py-1 rounded bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A] self-start sm:self-auto">
            {sel?.mode === 'smart_select' ? 'Portfolio Selector Active' : sel ? 'Legacy Selector' : 'No Telemetry'}
          </span>
        </div>

        {sel ? (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3]">
                <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                  Raw GSC Queries
                </span>
                <span className="block font-mono tabular-nums text-2xl font-bold text-[#0B1F3A] mt-1">
                  {sel.rawQueries.toLocaleString('en-GB')}
                </span>
                <span className="block text-[11px] text-[#475569]">
                  {sel.cleanedQueries.toLocaleString('en-GB')} after brand/US filter
                </span>
              </div>

              <div className="p-3.5 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3]">
                <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                  Canonical Pages
                </span>
                <span className="block font-mono tabular-nums text-2xl font-bold text-[#0B1F3A] mt-1">
                  {sel.uniquePagesEvaluated}
                </span>
                <span className="block text-[11px] text-[#475569]">
                  1 pick max per route
                </span>
              </div>

              <div className="p-3.5 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3]">
                <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                  Qualified
                </span>
                <span className="block font-mono tabular-nums text-2xl font-bold text-[#0B1F3A] mt-1">
                  {sel.qualifiedCandidates}
                </span>
                <span className="block text-[11px] text-[#475569]">
                  Passed quality floor
                </span>
              </div>

              <div className="p-3.5 rounded-lg bg-[#FDF2EE] border border-[#F3C4B5]">
                <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#D9603B]">
                  Selected Portfolio
                </span>
                <span className="block font-mono tabular-nums text-2xl font-bold text-[#D9603B] mt-1">
                  {sel.selectedCount}
                </span>
                <span className="block text-[11px] text-[#475569]">
                  {sel.excludedCount} excluded
                </span>
              </div>
            </div>

            {exclusionEntries.length > 0 && (
              <div className="pt-1 space-y-2">
                <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                  Exclusion Breakdown ({sel.excludedCount} filtered)
                </span>
                <div className="flex flex-wrap gap-2">
                  {exclusionEntries.map(([reason, count]) => (
                    <span
                      key={reason}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F7F4EE] border border-[#E5DFD3] text-xs text-[#1E293B]"
                    >
                      <span className="font-mono tabular-nums font-bold text-[#0B1F3A]">{count}</span>
                      <span>{formatExclusionReason(reason)}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="p-4 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3] text-xs text-[#475569]">
            Stage 2 Smart Select funnel metrics will appear here after the next LangGraph run persists telemetry.
          </div>
        )}
      </section>

      {/* 3. 5-Node LangGraph Execution Scorecard */}
      <section className="bg-white rounded-xl border border-[#E5DFD3] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5DFD3] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">
              5-Node LangGraph Execution Scorecard
            </h2>
            <p className="text-xs text-[#475569]">
              Subgraph node runs, deterministic self-corrections, Critic verdicts, and AI Gateway health
            </p>
          </div>
          <span className="font-mono tabular-nums text-xs text-[#64748B]">
            5-Node Graph · {transitions} transitions
          </span>
        </div>

        <div className="divide-y divide-[#E5DFD3]">
          {/* Step 01 */}
          <div className="p-4 sm:px-5 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <span className="font-mono tabular-nums text-[11px] font-bold text-[#0B1F3A] bg-[#F7F4EE] border border-[#E5DFD3] rounded px-2 py-0.5 shrink-0 mt-0.5">
                01
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[#0B1F3A]">
                  Strategist &amp; Writer + Live Page Reader
                </h3>
                <p className="text-xs text-[#475569] mt-0.5 leading-relaxed">
                  Reads live page TSX metadata, H1/H2 headings, and existing FAQs before drafting non-duplicate titles, meta descriptions, and Answer-First FAQs.
                </p>
              </div>
            </div>
            <span className="font-mono tabular-nums text-xs font-bold px-2.5 py-1 rounded bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A] shrink-0">
              {livePagesRead}/{totalProcessed || 0} live read
            </span>
          </div>

          {/* Step 02 */}
          <div className="p-4 sm:px-5 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <span className="font-mono tabular-nums text-[11px] font-bold text-[#0B1F3A] bg-[#F7F4EE] border border-[#E5DFD3] rounded px-2 py-0.5 shrink-0 mt-0.5">
                02
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[#0B1F3A]">
                  Deterministic Safety Gate
                </h3>
                <p className="text-xs text-[#475569] mt-0.5 leading-relaxed">
                  Enforces UK statutory rates, SRA Rule 5 neutrality, zero em dashes, Anti-AI burstiness, and pixel budgets.{' '}
                  <button
                    type="button"
                    onClick={onOpenPolicies}
                    className="text-[#D9603B] font-semibold underline hover:opacity-80"
                  >
                    View {activePoliciesCount} Policy Rules
                  </button>
                </p>
              </div>
            </div>
            <span
              className={`font-mono tabular-nums text-xs font-bold px-2.5 py-1 rounded border shrink-0 ${
                selfCorrections > 0
                  ? 'bg-[#FDF2EE] border-[#F3C4B5] text-[#D9603B]'
                  : 'bg-[#F7F4EE] border-[#E5DFD3] text-[#0B1F3A]'
              }`}
            >
              {selfCorrections} caught
            </span>
          </div>

          {/* Step 03 */}
          <div className="p-4 sm:px-5 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <span className="font-mono tabular-nums text-[11px] font-bold text-[#0B1F3A] bg-[#F7F4EE] border border-[#E5DFD3] rounded px-2 py-0.5 shrink-0 mt-0.5">
                03
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[#0B1F3A]">
                  Adversarial SEO Critic (Agent 2)
                </h3>
                <p className="text-xs text-[#475569] mt-0.5 leading-relaxed">
                  Independent review against destructive title overwrites and duplicate intents: {approvedAsIs} approved as-is, {counterPlans} counter-plan(s), {vetoed} vetoed.
                </p>
              </div>
            </div>
            <span className="font-mono tabular-nums text-xs font-bold px-2.5 py-1 rounded bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A] shrink-0">
              {counterPlans} counter-plans
            </span>
          </div>

          {/* Step 04 */}
          <div className="p-4 sm:px-5 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <span className="font-mono tabular-nums text-[11px] font-bold text-[#0B1F3A] bg-[#F7F4EE] border border-[#E5DFD3] rounded px-2 py-0.5 shrink-0 mt-0.5">
                04
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[#0B1F3A]">
                  AI Gateway Telemetry
                </h3>
                <p className="text-xs text-[#475569] mt-0.5 leading-relaxed">
                  Provider: {providerSummary}
                  {gw ? ` · ${gw.retries} retries · ${gw.providerFailures} failures · ${gw.mockFallbacks} mock fallbacks` : ''}
                </p>
              </div>
            </div>
            <span
              className={`font-mono tabular-nums text-xs font-bold px-2.5 py-1 rounded border shrink-0 ${
                (gw?.mockFallbacks ?? 0) > 0
                  ? 'bg-[#FDF2EE] border-[#F3C4B5] text-[#D9603B]'
                  : 'bg-[#F7F4EE] border-[#E5DFD3] text-[#0B1F3A]'
              }`}
            >
              {gw ? `${gw.liveCalls} live` : '0 live'}
            </span>
          </div>
        </div>
      </section>

      {/* 4. 28-Day Cooldown Watchlist */}
      <section className="bg-white rounded-xl border border-[#E5DFD3] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClockIcon className="w-4 h-4 text-[#0B1F3A]" />
            <div>
              <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">
                28-Day Cooldown Watchlist
              </h2>
              <p className="text-xs text-[#475569]">
                Routes currently locked from re-optimisation so Google ranking signals can settle cleanly
              </p>
            </div>
          </div>
          <span className="font-mono tabular-nums text-xs font-bold px-2.5 py-1 rounded bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A]">
            {cooldownRoutes.length} locked
          </span>
        </div>

        {cooldownRoutes.length === 0 ? (
          <div className="p-4 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3] text-xs text-[#475569]">
            No canonical routes are currently inside a 28-day post-deployment cooldown window.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {cooldownRoutes.map(item => {
              const pct = Math.min(100, Math.round((item.daysElapsed / item.cooldownTotalDays) * 100));
              return (
                <div
                  key={item.canonicalRoute}
                  className="p-3.5 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3] space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-xs font-bold text-[#D9603B] block truncate">
                        {item.canonicalRoute}
                      </span>
                      <span className="text-xs text-[#1E293B] block truncate mt-0.5">
                        {item.query}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-[11px] font-bold px-2 py-0.5 rounded bg-white border border-[#E5DFD3] text-[#0B1F3A] shrink-0">
                      {item.daysRemaining}d left
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#E5DFD3] overflow-hidden">
                    <div
                      className="h-full bg-[#0B1F3A] rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#64748B] font-mono tabular-nums">
                    <span>{item.strategy}</span>
                    <span>
                      Day {item.daysElapsed} of {item.cooldownTotalDays}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 5. Recent Run History */}
      <section className="bg-white rounded-xl border border-[#E5DFD3] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5DFD3] flex items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">
              Recent LangGraph Run History
            </h2>
            <p className="text-xs text-[#475569]">
              Last 10 persisted pipeline executions from Supabase run logs
            </p>
          </div>
          <span className="font-mono tabular-nums text-xs text-[#64748B]">
            {recentRuns.length} run{recentRuns.length === 1 ? '' : 's'}
          </span>
        </div>

        {recentRuns.length === 0 ? (
          <div className="p-5 text-xs text-[#475569]">
            No persisted runs found in <span className="font-mono">seo_run_logs</span>.
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards */}
            <div className="md:hidden divide-y divide-[#E5DFD3]">
              {recentRuns.map(run => (
                <div key={run.runId} className="p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#0B1F3A] truncate">
                      {run.runId}
                    </span>
                    <span className="font-mono text-[11px] text-[#64748B] shrink-0">
                      {new Date(run.createdAt).toLocaleDateString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                      })}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 font-mono tabular-nums text-[11px] text-[#475569]">
                    <span>{run.validatedCount} validated</span>
                    <span>{run.rejectedCount} rejected</span>
                    <span>{run.selfCorrections} self-corrected</span>
                    <span>{run.source}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F7F4EE] border-b border-[#E5DFD3] text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                    <th className="py-2.5 px-4">Run ID</th>
                    <th className="py-2.5 px-4">Timestamp</th>
                    <th className="py-2.5 px-4">Engine</th>
                    <th className="py-2.5 px-4">GSC Source</th>
                    <th className="py-2.5 px-4 text-right">Validated</th>
                    <th className="py-2.5 px-4 text-right">Rejected</th>
                    <th className="py-2.5 px-4 text-right">Self-Fixes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5DFD3] text-xs">
                  {recentRuns.map(run => (
                    <tr key={run.runId} className="hover:bg-[#F7F4EE]/60">
                      <td className="py-3 px-4 font-mono font-semibold text-[#0B1F3A]">
                        {run.runId}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-[#475569]">
                        {new Date(run.createdAt).toLocaleString('en-GB', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-3 px-4 text-[#1E293B]">{run.engine}</td>
                      <td className="py-3 px-4 font-mono text-[11px] text-[#475569]">
                        {run.source}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-right font-bold text-[#0B1F3A]">
                        {run.validatedCount}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-right text-[#D9603B]">
                        {run.rejectedCount}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-right text-[#475569]">
                        {run.selfCorrections}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
