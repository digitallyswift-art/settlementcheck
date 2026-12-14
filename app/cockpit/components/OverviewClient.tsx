'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/firebase/auth-context';
import type { CockpitJobRecord } from '@/lib/agentic-engine/services/cockpit-jobs-service';
import type { AiProviderAlert, AiProviderHealthReport } from '@/lib/ai/model-registry';
import type { SeoActionsApiResponse, WorkflowMapApiResponse } from '../types';
import LiveJobTracePanel from './LiveJobTracePanel';
import VisualWorkflowDiagram, { type VisualWorkflowStage } from './VisualWorkflowDiagram';
import {
  AlertTriangleIcon,
  ExternalLinkIcon,
  RefreshIcon,
} from './CockpitIcons';

function formatAge(iso?: string | null): string {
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

export default function OverviewClient() {
  const { getIdToken } = useAuth();
  const [workflowData, setWorkflowData] = useState<WorkflowMapApiResponse | null>(null);
  const [seoData, setSeoData] = useState<SeoActionsApiResponse | null>(null);
  const [aiHealth, setAiHealth] = useState<AiProviderHealthReport | null>(null);
  const [isCheckingAiHealth, setIsCheckingAiHealth] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const checkAiHealth = useCallback(async () => {
    setIsCheckingAiHealth(true);
    try {
      const token = await getIdToken();
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch(`/api/cockpit/ai-health/?_t=${Date.now()}`, {
        headers,
        cache: 'no-store',
      });
      const json = await res.json();
      if (res.ok && json.success && json.report) {
        setAiHealth(json.report as AiProviderHealthReport);
      }
    } catch {
      // Non-fatal health probe
    } finally {
      setIsCheckingAiHealth(false);
    }
  }, [getIdToken]);

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getIdToken();
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const [wfRes, seoRes] = await Promise.all([
        fetch(`/api/cockpit/workflow-map/?_t=${Date.now()}`, { headers, cache: 'no-store' }),
        fetch('/api/portal/seo-actions/', { headers, cache: 'no-store' }),
      ]);

      const wfJson = (await wfRes.json()) as WorkflowMapApiResponse;
      const seoJson = (await seoRes.json()) as SeoActionsApiResponse;

      if (!wfRes.ok || !wfJson.success) {
        setError(wfJson.error || `Failed to load cockpit overview (HTTP ${wfRes.status})`);
      } else {
        setWorkflowData(wfJson);
      }

      if (seoRes.ok && seoJson.success) {
        setSeoData(seoJson);
      }
    } catch (err: any) {
      setError(err?.message || 'Network error loading cockpit overview.');
    } finally {
      setIsLoading(false);
    }
  }, [getIdToken]);

  useEffect(() => {
    loadAll();
    checkAiHealth();
  }, [loadAll, checkAiHealth]);

  const recentJobs: CockpitJobRecord[] = workflowData?.recentJobs || [];
  const recentProviderAlerts: Array<{ jobId: string; alert: AiProviderAlert }> = [];
  for (const j of recentJobs.slice(0, 5)) {
    const alerts = Array.isArray(j.metadata?.providerAlerts)
      ? (j.metadata.providerAlerts as AiProviderAlert[])
      : [];
    for (const alert of alerts) {
      if (
        !recentProviderAlerts.some(
          (x) => x.alert.provider === alert.provider && x.alert.model === alert.model
        )
      ) {
        recentProviderAlerts.push({ jobId: j.id, alert });
      }
    }
  }
  const activeJobs = recentJobs.filter((j) => j.status === 'QUEUED' || j.status === 'RUNNING');
  const pendingReviews = workflowData?.editorial?.pendingGuideReviews || [];
  const queuedTopics = (workflowData?.topicQueue.items || []).filter((q) => q.status === 'QUEUED');
  const nextQueuedSlug = queuedTopics[0]?.slug;

  const pendingOptimisations = (seoData?.packages || []).filter(
    (p) => p.status === 'VALIDATED' || p.status === 'STAGED'
  );

  const tokenSummary = workflowData?.tokenSummary;

  const systemStages: VisualWorkflowStage[] = [
    {
      id: 'graph1',
      stepNumber: 'Loop A',
      title: 'Existing Page Optimiser',
      subtitle: 'Tunes titles, FAQs & links on live pages',
      kind: 'llm',
      reads: 'Live GSC 28d data + current page TSX',
      writes: 'Staged packages + unmapped topic gaps',
      handsOffTo: 'Decisions Inbox & Topic Queue (Loop B)',
      plainEnglish:
        'Runs daily at 03:30 UTC. Reads real Google Search Console queries for existing pages, drafts CTR/FAQ improvements, checks them against UK law, and hands off any unmapped UK search queries into the Topic Queue so Loop B can build a new guide.',
      badgeText: `${pendingOptimisations.length} awaiting approval`,
    },
    {
      id: 'queue',
      stepNumber: 'Handoff',
      title: 'Topic Queue & Dedupe',
      subtitle: 'Prioritised net-new UK guide topics',
      kind: 'code',
      reads: 'Unmapped GSC queries + manual seeds',
      writes: 'Deduplicated queue in Supabase',
      handsOffTo: 'Loop B: New Guide Publisher',
      plainEnglish:
        'Pure TypeScript (0 AI tokens). Scores each missing UK topic by impressions and lead value, and blocks duplicates so we never cannibalise an existing guide.',
      badgeText: `${workflowData?.topicQueue.byStatus.QUEUED ?? 0} queued`,
    },
    {
      id: 'graph2',
      stepNumber: 'Loop B',
      title: 'New Guide Publisher',
      subtitle: 'Researches, drafts & verifies new UK guides',
      kind: 'llm',
      reads: 'GOV.UK + filtered Karpathy memory (<=400 tok)',
      writes: 'Review-required PR + Vercel Preview URL',
      handsOffTo: 'Human Sign-Off -> 28-Day Launch Cohort',
      plainEnglish:
        'Researches statute, drafts a structured UK guide, runs 7 deterministic legal & brand checks, and opens a review-required PR with a live Vercel preview link. Never auto-merges.',
      badgeText: `${pendingReviews.length} ready for review`,
    },
    {
      id: 'cohorts',
      stepNumber: 'Loop 3',
      title: '28-Day Incubation & Learning',
      subtitle: 'Tracks new pages before handing back to Loop A',
      kind: 'code',
      reads: 'Day 7, 14, 28, 60 GSC performance',
      writes: 'Strategy weights & Auto-Digest .md PRs',
      handsOffTo: 'Graduates page to Loop A at Day 28',
      plainEnglish:
        'Protects newly published guides from premature edits for 28 days while Google indexes them. Distils winning patterns into Karpathy .md memory and hands graduated pages back to Loop A.',
      badgeText: `${workflowData?.launchCohorts.byStatus.INCUBATING ?? 0} incubating`,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Title & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[#0B1F3A]">Command Overview</h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Live activity, pending approvals, and honest status across all SettlementCheck workflows.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={nextQueuedSlug ? `/cockpit/guides/draft/${nextQueuedSlug}/` : '/cockpit/guides/queue/'}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-semibold inline-flex items-center justify-center transition-colors shadow-sm"
          >
            {nextQueuedSlug ? 'Prepare Next Guide' : 'Open Topic Queue'}
          </Link>
          <button
            type="button"
            onClick={loadAll}
            disabled={isLoading}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-[#E5DFD3] hover:bg-[#EFEAE0] text-[#0B1F3A] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshIcon className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-[#F4E1DC] border border-[#A8341F]/30 text-xs text-[#A8341F] flex items-center gap-2">
          <AlertTriangleIcon className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 0. AI Provider Health & Retired-Model Watchdog (0 Tokens) */}
      <section className="rounded-2xl bg-white border border-[#E5DFD3] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
              AI Gateway Watchdog · 0 Tokens
            </span>
            <h2 className="font-serif text-base font-bold text-[#0B1F3A]">
              Live AI Provider Health
            </h2>
          </div>
          <button
            type="button"
            onClick={checkAiHealth}
            disabled={isCheckingAiHealth}
            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#F7F4EE] hover:bg-[#EFEAE0] border border-[#E5DFD3] text-[#0B1F3A] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshIcon className={`w-3.5 h-3.5 ${isCheckingAiHealth ? 'animate-spin' : ''}`} />
            <span>{isCheckingAiHealth ? 'Checking…' : 'Check Providers (0 tok)'}</span>
          </button>
        </div>

        {aiHealth ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {aiHealth.providers.map((p) => {
              const isHealthy = p.status === 'HEALTHY';
              const isUnconfigured = p.status === 'UNCONFIGURED';
              return (
                <div
                  key={p.provider}
                  className={`rounded-xl border p-3 space-y-1 ${
                    isHealthy
                      ? 'bg-[#F7F4EE] border-[#E5DFD3]'
                      : isUnconfigured
                        ? 'bg-[#F7F4EE]/60 border-[#E5DFD3]'
                        : 'bg-[#F4E1DC] border-[#A8341F]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold uppercase text-[#0B1F3A]">
                      {p.provider}
                    </span>
                    <span
                      className={`font-mono text-[9px] font-bold uppercase px-2 py-0.5 rounded border ${
                        isHealthy
                          ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                          : isUnconfigured
                            ? 'bg-white text-[#64748B] border-[#E5DFD3]'
                            : 'bg-[#A8341F] text-white border-[#A8341F]'
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] font-semibold text-[#0B1F3A] truncate">
                    {p.frontierModel}
                  </div>
                  <p
                    className={`text-[10px] leading-snug ${
                      isHealthy || isUnconfigured ? 'text-[#475569]' : 'text-[#A8341F] font-semibold'
                    }`}
                  >
                    {p.message}
                  </p>
                  {!isHealthy && !isUnconfigured && (
                    <p className="font-mono text-[10px] text-[#0B1F3A]">
                      Env var: <strong>{p.envVar}</strong>
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-[#64748B]">
            Checking Gemini, Anthropic, and OpenAI model endpoints (0 tokens)…
          </p>
        )}

        {recentProviderAlerts.length > 0 && (
          <div className="rounded-xl bg-[#FDF2EE] border border-[#D9603B]/40 p-3 text-xs space-y-1">
            <p className="font-bold text-[#A8341F]">
              Recent Background Job Failover Warning ({recentProviderAlerts.length})
            </p>
            {recentProviderAlerts.map(({ jobId, alert }) => (
              <p key={`${jobId}-${alert.provider}-${alert.model}`} className="text-[11px] text-[#1E293B]">
                <span className="font-mono font-bold text-[#A8341F]">[{alert.kind}]</span>{' '}
                {alert.provider} ({alert.model}): {alert.message}{' '}
                <Link href={`/cockpit/jobs/${jobId}/`} className="font-semibold text-[#D9603B] hover:underline">
                  Inspect Job →
                </Link>
              </p>
            ))}
          </div>
        )}
      </section>

      {/* 1. Live Running Jobs (Antigravity-style Trace) */}
      {activeJobs.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">
            Active Background Work ({activeJobs.length})
          </h2>
          <div className="space-y-3">
            {activeJobs.map((job) => (
              <LiveJobTracePanel
                key={job.id}
                jobId={job.id}
                initialJob={job}
                compact
                onDismiss={loadAll}
                onJobUpdated={(updated) => {
                  if (updated.status === 'COMPLETED') {
                    loadAll();
                  }
                }}
              />
            ))}
          </div>
        </section>
      )}

      {/* 2. Needs Your Action */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white border border-[#E5DFD3] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
                Guides · Human Sign-Off
              </span>
              <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">
                New Guides Ready for Review ({pendingReviews.length})
              </h2>
            </div>
            <Link href="/cockpit/guides/" className="text-xs font-semibold text-[#D9603B] hover:underline">
              View all →
            </Link>
          </div>

          {pendingReviews.length === 0 ? (
            <p className="text-xs text-[#64748B] bg-[#F7F4EE] rounded-xl p-3 border border-dashed border-[#CBD5E1]">
              No new guide PRs waiting right now.{' '}
              {queuedTopics.length > 0
                ? `${queuedTopics.length} topic(s) are queued and ready to prepare.`
                : 'Scan GSC gaps in Topic Queue to find new UK topics.'}
            </p>
          ) : (
            <div className="space-y-2">
              {pendingReviews.slice(0, 3).map((pr) => (
                <Link
                  key={pr.prNumber}
                  href={`/cockpit/guides/draft/${pr.slug}/`}
                  className="block p-3 rounded-xl bg-[#F7F4EE] hover:bg-[#EFEAE0] border border-[#E5DFD3] transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0B1F3A] truncate">{pr.title}</span>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#FDF2EE] text-[#D9603B] border border-[#F3C4B5] shrink-0">
                      Review PR #{pr.prNumber}
                    </span>
                  </div>
                  <span className="block font-mono text-[10px] text-[#475569] mt-1">
                    {pr.targetPath} · {formatAge(pr.updatedAt)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white border border-[#E5DFD3] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
                Existing Pages · Graph 1
              </span>
              <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">
                SEO Optimisations Pending ({pendingOptimisations.length})
              </h2>
            </div>
            <Link
              href="/cockpit/optimisations/"
              className="text-xs font-semibold text-[#D9603B] hover:underline"
            >
              Open queue →
            </Link>
          </div>

          {pendingOptimisations.length === 0 ? (
            <p className="text-xs text-[#64748B] bg-[#F7F4EE] rounded-xl p-3 border border-dashed border-[#CBD5E1]">
              All staged existing-page optimisations have been reviewed.
            </p>
          ) : (
            <div className="space-y-2">
              {pendingOptimisations.slice(0, 3).map((pkg) => (
                <Link
                  key={pkg.id}
                  href="/cockpit/optimisations/"
                  className="block p-3 rounded-xl bg-[#F7F4EE] hover:bg-[#EFEAE0] border border-[#E5DFD3] transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0B1F3A] truncate">{pkg.query}</span>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white text-[#0B1F3A] border border-[#E5DFD3] shrink-0">
                      {pkg.deploymentRisk || 'REVIEW'}
                    </span>
                  </div>
                  <span className="block font-mono text-[10px] text-[#475569] mt-1">
                    {pkg.targetCanonicalUrl}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 3. Visual 2-Loop System Map */}
      <VisualWorkflowDiagram
        heading="How SettlementCheck's 2-Loop System Works"
        subheading="Click any stage to see what it reads, what it produces, and whether it uses AI tokens or pure code."
        stages={systemStages}
      />

      {/* 4. Recent Jobs & 30-Day Token Cost Strip */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-2xl bg-white border border-[#E5DFD3] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-[#EFEAE0] pb-2.5">
            <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">Recent Job Executions</h2>
            <span className="font-mono text-[11px] text-[#64748B]">
              {recentJobs.length} tracked
            </span>
          </div>

          {recentJobs.length === 0 ? (
            <p className="text-xs text-[#64748B]">
              No Cockpit jobs recorded yet. Trigger a guide draft, revision, or scan to see live execution traces here.
            </p>
          ) : (
            <div className="space-y-2">
              {recentJobs.slice(0, 6).map((job) => (
                <div
                  key={job.id}
                  className="p-3 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/cockpit/jobs/${job.id}/`}
                      className="text-xs font-bold text-[#0B1F3A] hover:text-[#D9603B] truncate block"
                    >
                      {job.title}
                    </Link>
                    <p className="font-mono text-[10px] text-[#475569]">
                      {formatAge(job.created_at)} · {job.provider_used || job.provider_requested || 'auto'} ·{' '}
                      {(job.tokens_in + job.tokens_out).toLocaleString()} tok
                    </p>
                    {job.error_message && (
                      <p className="text-[11px] text-[#A8341F] mt-1 line-clamp-1">
                        {job.error_message}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded border ${
                        job.status === 'FAILED' || job.status === 'TIMED_OUT'
                          ? 'bg-[#F4E1DC] text-[#A8341F] border-[#A8341F]/30'
                          : job.status === 'RUNNING' || job.status === 'QUEUED'
                          ? 'bg-[#FDF2EE] text-[#D9603B] border-[#F3C4B5]'
                          : 'bg-white text-[#0B1F3A] border-[#E5DFD3]'
                      }`}
                    >
                      {job.status}
                    </span>
                    <Link
                      href={`/cockpit/jobs/${job.id}/`}
                      className="px-2.5 py-1 rounded-lg bg-white border border-[#E5DFD3] text-[11px] font-semibold text-[#0B1F3A] hover:border-[#D9603B]"
                    >
                      Inspect
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white border border-[#E5DFD3] p-4 sm:p-5 space-y-3">
          <div className="border-b border-[#EFEAE0] pb-2.5">
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
              Token &amp; Model Ledger (30d)
            </span>
            <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">AI Cost &amp; Memory</h2>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3]">
              <span className="block font-mono text-[10px] uppercase text-[#64748B]">30d Tokens</span>
              <span className="block font-mono text-base font-bold text-[#0B1F3A] mt-0.5">
                {(tokenSummary?.totalTokens ?? 0).toLocaleString()}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3]">
              <span className="block font-mono text-[10px] uppercase text-[#64748B]">Est. Spend</span>
              <span className="block font-mono text-base font-bold text-[#0B1F3A] mt-0.5">
                ${(tokenSummary?.estimatedCostUsd ?? 0).toFixed(3)}
              </span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#FDF2EE] border border-[#F3C4B5] text-xs text-[#0B1F3A] space-y-1">
            <p className="font-semibold">On-Demand Memory Active</p>
            <p className="text-[11px] text-[#475569]">
              Karpathy `.md` memory is capped at ≤ 400 filtered tokens per prompt. Archive files cost 0 tokens.
            </p>
            <Link
              href="/cockpit/memory/"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D9603B] hover:underline pt-1"
            >
              <span>Inspect Memory Vault</span>
              <ExternalLinkIcon className="w-3 h-3" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
