'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/firebase/auth-context';
import type { WorkflowMapApiResponse } from '../types';
import CockpitKpiStrip from './CockpitKpiStrip';
import { RefreshIcon } from './CockpitIcons';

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

export default function ContentHomeClient() {
  const { getIdToken } = useAuth();
  const [data, setData] = useState<WorkflowMapApiResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
      const json = await res.json();
      if (res.ok && json.success) {
        setData(json as WorkflowMapApiResponse);
      } else {
        setError(json.error || 'Could not load content inbox.');
      }
    } catch (err: any) {
      setError(err?.message || 'Network error loading content inbox.');
    } finally {
      setIsLoading(false);
    }
  }, [getIdToken]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const pendingReviews = data?.editorial?.pendingGuideReviews || [];
  const queuedTopics = (data?.topicQueue.items || []).filter((q) => q.status === 'QUEUED');
  const publishedCount = data?.siteIndex?.totalGuideRoutes ?? 0;
  const activeRun = data?.editorial?.activeGraph2Run ?? null;
  const nextQueuedSlug = queuedTopics[0]?.slug;

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div className="space-y-1">
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#A64120]">
            Content · Sign-Off
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#0B1F3A]">
            Guides Awaiting Sign-Off
          </h1>
          <p className="text-xs sm:text-sm text-[#475569]">
            Preview newly drafted UK guides before they go live on settlementcheck.co.uk. Nothing publishes without your approval.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={isLoading}
          className="self-start sm:self-auto inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B1F3A] border border-[#E5DFD3] rounded-xl px-3.5 py-2 bg-white hover:bg-[#F7F4EE] disabled:opacity-60"
        >
          <RefreshIcon className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin motion-reduce:animate-none' : ''}`} />
          <span>{isLoading ? 'Refreshing' : 'Refresh'}</span>
        </button>
      </header>

      <CockpitKpiStrip
        ariaLabel="Content summary"
        items={[
          {
            label: 'Awaiting sign-off',
            value: pendingReviews.length,
            hint: pendingReviews.length === 0 ? 'No drafts waiting' : 'Ready for your preview',
            accent: pendingReviews.length > 0,
          },
          {
            label: 'Queued topics',
            value: queuedTopics.length,
            hint: 'Ideas waiting to be drafted',
            href: '/cockpit/content/queue/',
          },
          {
            label: 'Live guides',
            value: publishedCount,
            hint: 'Published on settlementcheck.co.uk',
            href: '/cockpit/content/published/',
          },
          {
            label: 'Drafting status',
            value: activeRun ? 'Running' : 'Idle',
            hint: activeRun ? activeRun.workflowName : 'Scheduled Mon & Thu 07:00',
            accent: Boolean(activeRun),
          },
        ]}
      />

      {error && (
        <div className="rounded-xl border border-[#F3C4B5] bg-[#FDF2EE] text-[#A64120] px-4 py-3 text-xs font-medium">
          {error}
        </div>
      )}

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white border border-[#E5DFD3] p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#A64120]">
                Your Approval Queue
              </span>
              <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">
                Ready to Preview ({pendingReviews.length})
              </h2>
            </div>
          </div>

          {isLoading && pendingReviews.length === 0 ? (
            <div className="h-24 rounded-xl bg-[#F7F4EE] border border-dashed border-[#E5DFD3] animate-pulse" />
          ) : pendingReviews.length === 0 ? (
            <p className="text-xs text-[#64748B] bg-[#F7F4EE] rounded-xl p-4 border border-dashed border-[#CBD5E1]">
              No new guide drafts are waiting for your review right now.{' '}
              {queuedTopics.length > 0
                ? `${queuedTopics.length} topic${queuedTopics.length === 1 ? '' : 's'} are queued and ready to draft.`
                : 'Open Topic Queue to scan Google Search Console for new UK guide ideas.'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {pendingReviews.map((pr) => (
                <Link
                  key={pr.prNumber}
                  href={`/cockpit/content/drafts/${pr.slug}/`}
                  className="block p-3.5 rounded-xl bg-[#F7F4EE] hover:bg-[#EFEAE0] border border-[#E5DFD3] transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-bold text-[#0B1F3A] truncate">
                      {pr.title}
                    </span>
                    <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-[#D9603B] text-white shrink-0">
                      Preview &amp; approve
                    </span>
                  </div>
                  <span className="block font-mono text-[10px] text-[#475569] mt-1">
                    {pr.targetPath} · Updated {formatAge(pr.updatedAt)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white border border-[#E5DFD3] p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#A64120]">
                Next Up
              </span>
              <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">
                Topic Queue ({queuedTopics.length} queued)
              </h2>
            </div>
            <Link
              href="/cockpit/content/queue/"
              className="text-xs font-semibold text-[#A64120] hover:underline"
            >
              Open queue →
            </Link>
          </div>

          <p className="text-xs text-[#475569] leading-relaxed">
            New guide ideas discovered from Google Search Console (or added manually) wait here. Each scheduled run picks the highest-priority topic automatically, or you can start one right now.
          </p>

          <div className="flex flex-wrap gap-2 pt-1">
            <Link
              href={
                nextQueuedSlug
                  ? `/cockpit/content/drafts/${nextQueuedSlug}/`
                  : '/cockpit/content/queue/'
              }
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#D9603B] hover:bg-[#A64120] rounded-xl px-4 py-2 transition-colors"
            >
              {nextQueuedSlug ? `Draft "${nextQueuedSlug}" now` : 'Browse topic queue'}
            </Link>
            <Link
              href="/cockpit/content/published/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B1F3A] bg-white border border-[#E5DFD3] hover:bg-[#F7F4EE] rounded-xl px-3.5 py-2 transition-colors"
            >
              View published guides
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
