'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/firebase/auth-context';
import type { WorkflowMapApiResponse } from '../types';
import VisualWorkflowDiagram, { type VisualWorkflowStage } from './VisualWorkflowDiagram';
import { ExternalLinkIcon, RefreshIcon } from './CockpitIcons';

const GRAPH2_STAGES: VisualWorkflowStage[] = [
  {
    id: 'dedupe',
    stepNumber: '1/5',
    title: 'Queue & Dedupe',
    subtitle: 'Checks for cannibalisation',
    kind: 'code',
    reads: 'seo_topic_queue + live routes',
    writes: 'PROCEED_NEW_GUIDE or REDIRECT',
    handsOffTo: 'UK Legal Grounding',
    plainEnglish:
      'Pure TypeScript (0 tokens). Ensures the topic is net-new and does not overlap with any existing guide.',
  },
  {
    id: 'research',
    stepNumber: '2/5',
    title: 'GOV.UK & Statute Research',
    subtitle: 'Builds statutory brief',
    kind: 'llm',
    reads: 'GOV.UK Search API + HMRC EIM + filtered rules',
    writes: 'GuideResearchBrief JSON',
    handsOffTo: 'Guide Drafter',
    plainEnglish:
      'Grounds the article in April 2026 UK statutory caps (£751/wk GB, £30k ITEPA 2003 s.403) and verified legislation.gov.uk references.',
  },
  {
    id: 'draft',
    stepNumber: '3/5',
    title: 'Guide Drafter',
    subtitle: 'Writes UK guide + FAQs',
    kind: 'llm',
    reads: 'ResearchBrief + <=400 tok Playbook',
    writes: 'Structured GuideDraftDocument',
    handsOffTo: '7 Legal & Anti-AI Gates',
    plainEnglish:
      'Drafts a 900–1,400 word Answer-First UK guide with zero em dashes, zero US terms, and zero fabricated statistics.',
  },
  {
    id: 'legal_gates',
    stepNumber: '4/5',
    title: '7 Legal & Critic Gates',
    subtitle: 'Deterministic + Adversarial Critic',
    kind: 'code',
    reads: 'Draft JSON',
    writes: 'Pass or Surgical Field Patch (Loop 1)',
    handsOffTo: 'Review PR & Vercel Preview',
    plainEnglish:
      'Runs deterministic checks first (0 tokens). Only calls the Adversarial Critic when deterministic checks pass.',
  },
  {
    id: 'publish',
    stepNumber: '5/5',
    title: 'Human Sign-Off & Cohort',
    subtitle: 'Preview -> Publish -> Day 0–28',
    kind: 'human',
    reads: 'Live Vercel Preview URL',
    writes: 'Live page + Day 0 Cohort',
    handsOffTo: '28-Day Incubation -> Graph 1',
    plainEnglish:
      'Nothing goes live without your click. Once approved, Loop 2 starts Day 0 cohort tracking until Day 28 graduation.',
  },
];

export default function GuidesHubClient() {
  const { getIdToken } = useAuth();
  const [data, setData] = useState<WorkflowMapApiResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getIdToken();
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch(`/api/cockpit/workflow-map/?_t=${Date.now()}`, {
        headers,
        cache: 'no-store',
      });
      const json = (await res.json()) as WorkflowMapApiResponse;
      if (res.ok && json.success) {
        setData(json);
      } else {
        setError(json.error || `Failed to load guides data (HTTP ${res.status}).`);
      }
    } catch (err: any) {
      setError(err?.message || 'Network error loading guides.');
    } finally {
      setIsLoading(false);
    }
  }, [getIdToken]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const pendingReviews = data?.editorial?.pendingGuideReviews || [];
  const queuedTopics = (data?.topicQueue.items || []).filter((i) => i.status === 'QUEUED');
  const nextSlug = queuedTopics[0]?.slug;
  const recentRuns = data?.editorial?.recentGraph2Runs || [];
  const publishedGuides = (data?.publishedGuides || []).filter((g) => {
    const q = search.trim().toLowerCase();
    return !q || g.slug.toLowerCase().includes(q) || g.primaryQuery.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
            Graph 2 · Research &amp; New Guide Publisher
          </span>
          <h1 className="font-serif text-2xl font-bold text-[#0B1F3A]">Guides &amp; Articles</h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Review drafted guides, inspect runs, or open the dedicated workspace to draft the next UK guide.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={nextSlug ? `/cockpit/content/drafts/${nextSlug}/` : '/cockpit/content/queue/'}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-semibold inline-flex items-center justify-center shadow-sm"
          >
            {nextSlug ? 'Draft Next Guide →' : 'Add Topic in Queue →'}
          </Link>
          <Link
            href="/cockpit/content/queue/"
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-[#E5DFD3] hover:bg-[#EFEAE0] text-[#0B1F3A] text-xs font-semibold inline-flex items-center"
          >
            Topic Queue ({queuedTopics.length})
          </Link>
          <button
            type="button"
            onClick={loadData}
            disabled={isLoading}
            className="min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#E5DFD3] text-[#0B1F3A] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshIcon className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-[#F4E1DC] border border-[#A8341F]/30 text-xs text-[#A8341F] font-semibold flex items-center justify-between gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={loadData}
            className="px-3 py-1 rounded-lg bg-white border border-[#A8341F]/30 text-[#A8341F] text-xs font-semibold shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Visual Graph 2 Pipeline */}
      <VisualWorkflowDiagram
        heading="How New UK Guides Are Built"
        subheading="Each stage below runs inside the dedicated Guide Workspace when you start a draft."
        stages={GRAPH2_STAGES}
      />

      {/* Ready for Review */}
      <section className="rounded-2xl bg-white border border-[#E5DFD3] p-4 sm:p-5 space-y-3">
        <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">
          Ready for Your Review ({pendingReviews.length})
        </h2>
        {pendingReviews.length === 0 ? (
          <p className="text-xs text-[#64748B] bg-[#F7F4EE] p-3.5 rounded-xl border border-dashed border-[#CBD5E1]">
            No guide drafts awaiting sign-off right now.
          </p>
        ) : (
          <div className="space-y-2.5">
            {pendingReviews.map((pr) => (
              <div
                key={pr.prNumber}
                className="p-4 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[#FDF2EE] text-[#D9603B] border border-[#F3C4B5]">
                      PR #{pr.prNumber}
                    </span>
                    {pr.wordCount && (
                      <span className="font-mono text-[10px] text-[#475569]">
                        {pr.wordCount.toLocaleString()} words
                      </span>
                    )}
                    {pr.authenticityScore !== null && (
                      <span className="font-mono text-[10px] text-[#475569]">
                        Quality {pr.authenticityScore}/100
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-bold text-[#0B1F3A]">{pr.title}</h3>
                  <p className="font-mono text-[11px] text-[#64748B] truncate">{pr.targetPath}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {pr.previewUrl && (
                    <a
                      href={pr.previewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-3.5 py-2 rounded-lg bg-white border border-[#E5DFD3] text-[#0B1F3A] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <span>Preview</span>
                      <ExternalLinkIcon className="w-3.5 h-3.5" />
                    </a>
                  )}
                  <Link
                    href={`/cockpit/content/drafts/${pr.slug}/`}
                    className="min-h-[40px] px-4 py-2 rounded-lg bg-[#0B1F3A] hover:bg-[#16325B] text-white text-xs font-semibold inline-flex items-center"
                  >
                    Open Workspace →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent GitHub Actions Runs (Honest: includes failures!) */}
      <section className="rounded-2xl bg-white border border-[#E5DFD3] p-4 sm:p-5 space-y-3">
        <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">Recent Runner History</h2>
        {recentRuns.length === 0 ? (
          <p className="text-xs text-[#64748B]">No recent Graph 2 workflow runs recorded.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {recentRuns.slice(0, 6).map((run) => {
              const isFailed = run.conclusion === 'failure' || run.conclusion === 'cancelled';
              return (
                <a
                  key={run.id}
                  href={run.htmlUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`p-3 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                    isFailed
                      ? 'bg-[#F4E1DC] border-[#A8341F]/30 text-[#A8341F]'
                      : 'bg-[#F7F4EE] border-[#E5DFD3] text-[#0B1F3A] hover:border-[#D9603B]'
                  }`}
                >
                  <div className="min-w-0">
                    <span className="text-xs font-bold block truncate">{run.workflowName}</span>
                    <span className="font-mono text-[10px] opacity-80">
                      {new Date(run.createdAt).toLocaleString('en-GB')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-white/80">
                      {run.conclusion || run.status}
                    </span>
                    <ExternalLinkIcon className="w-3.5 h-3.5" />
                  </div>
                </a>
              );
            })}
          </div>
        )}
      </section>

      {/* Published Articles Simple Table */}
      <section className="rounded-2xl bg-white border border-[#E5DFD3] p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">
              Published Articles ({publishedGuides.length})
            </h2>
            <p className="text-xs text-[#475569]">
              Every live UK guide route currently published on SettlementCheck.
            </p>
          </div>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter articles…"
            className="px-3 py-2 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3] text-xs text-[#0B1F3A] w-full sm:w-56"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#E5DFD3] font-mono text-[10px] uppercase text-[#64748B]">
                <th className="py-2 pr-3">Guide Route</th>
                <th className="py-2 pr-3">Primary Query</th>
                <th className="py-2 pr-3">Cohort Status</th>
                <th className="py-2 text-right">Live Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE0]">
              {publishedGuides.map((g) => (
                <tr key={g.slug} className="hover:bg-[#F7F4EE]/60">
                  <td className="py-2.5 pr-3 font-mono text-[11px] font-semibold text-[#0B1F3A]">
                    {g.route}
                  </td>
                  <td className="py-2.5 pr-3 text-[#475569]">{g.primaryQuery}</td>
                  <td className="py-2.5 pr-3">
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A]">
                      {g.cohortStatus}
                    </span>
                  </td>
                  <td className="py-2.5 text-right">
                    <a
                      href={g.route}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#D9603B] hover:underline font-semibold inline-flex items-center gap-1"
                    >
                      <span>Open</span>
                      <ExternalLinkIcon className="w-3 h-3" />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
