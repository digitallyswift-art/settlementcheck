'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/firebase/auth-context';
import type { WorkflowMapApiResponse } from '../types';
import { RefreshIcon } from './CockpitIcons';

export default function TopicQueueClient() {
  const { getIdToken } = useAuth();
  const [data, setData] = useState<WorkflowMapApiResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [manualQuery, setManualQuery] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [dismissingSlug, setDismissingSlug] = useState<string | null>(null);
  const [requeueingSlug, setRequeueingSlug] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const loadQueue = useCallback(async () => {
    setIsLoading(true);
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
        setFeedback({ ok: false, text: json.error || `Failed to load Topic Queue (HTTP ${res.status}).` });
      }
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || 'Network error loading Topic Queue.' });
    } finally {
      setIsLoading(false);
    }
  }, [getIdToken]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const handleDiscoverGsc = async () => {
    setIsDiscovering(true);
    setFeedback(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/cockpit/workflow-map/discover/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ mode: 'discover_gsc' }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        const msg =
          json.enqueued > 0
            ? `Queued ${json.enqueued} missing UK topic(s) from ${json.evaluatedRows} GSC rows.`
            : `Scanned ${json.evaluatedRows} GSC rows: ${json.skippedWellMapped} already mapped, ${json.skippedDuplicates} duplicates.`;
        setFeedback({ ok: true, text: msg });
        await loadQueue();
      } else {
        setFeedback({ ok: false, text: json.error || `GSC discovery failed (HTTP ${res.status}).` });
      }
    } finally {
      setIsDiscovering(false);
    }
  };

  const handleAddManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualQuery.trim()) return;
    setIsAdding(true);
    setFeedback(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/cockpit/workflow-map/discover/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ mode: 'add_manual', query: manualQuery.trim() }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setFeedback({ ok: true, text: `Queued "/guides/${json.topic.slug}/" in Topic Queue.` });
        setManualQuery('');
        await loadQueue();
      } else {
        setFeedback({ ok: false, text: json.error || `Failed to queue topic (HTTP ${res.status}).` });
      }
    } finally {
      setIsAdding(false);
    }
  };

  const handleDismiss = async (slug: string) => {
    setDismissingSlug(slug);
    setFeedback(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/cockpit/workflow-map/discover/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ mode: 'dismiss', slug }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setFeedback({ ok: true, text: `Paused "/guides/${slug}/" for 90 days.` });
        await loadQueue();
      } else {
        setFeedback({ ok: false, text: json.error || `Could not dismiss topic (HTTP ${res.status}).` });
      }
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || 'Network error dismissing topic.' });
    } finally {
      setDismissingSlug(null);
    }
  };

  const handleRequeue = async (slug: string) => {
    setRequeueingSlug(slug);
    setFeedback(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/cockpit/workflow-map/discover/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ mode: 'requeue', slug }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setFeedback({
          ok: true,
          text: `Re-queued "/guides/${slug}/" — cooldown cleared and ready to draft.`,
        });
        await loadQueue();
      } else {
        setFeedback({ ok: false, text: json.error || `Could not re-queue topic (HTTP ${res.status}).` });
      }
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || 'Network error re-queueing topic.' });
    } finally {
      setRequeueingSlug(null);
    }
  };

  const items = data?.topicQueue.items || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
            Graph 1 → Graph 2 Handoff
          </span>
          <h1 className="font-serif text-2xl font-bold text-[#0B1F3A]">Topic Queue</h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Discover missing UK queries from Google Search Console or seed a topic manually, then open its workspace to draft.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDiscoverGsc}
          disabled={isDiscovering}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0B1F3A] hover:bg-[#16325B] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          <RefreshIcon className={`w-3.5 h-3.5 ${isDiscovering ? 'animate-spin' : ''}`} />
          <span>{isDiscovering ? 'Scanning GSC…' : 'Scan GSC Gaps'}</span>
        </button>
      </div>

      {/* Add Manual Topic */}
      <form
        onSubmit={handleAddManual}
        className="rounded-2xl bg-white border border-[#E5DFD3] p-4 sm:p-5 flex flex-col sm:flex-row gap-2.5"
      >
        <input
          type="text"
          value={manualQuery}
          onChange={(e) => setManualQuery(e.target.value)}
          placeholder="Add a UK search query (e.g. garden leave settlement agreement uk)"
          className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] text-xs text-[#0B1F3A] focus:outline-none focus:border-[#D9603B]"
        />
        <button
          type="submit"
          disabled={isAdding || manualQuery.trim().length < 3}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-semibold disabled:opacity-40"
        >
          {isAdding ? 'Adding…' : 'Add to Queue'}
        </button>
      </form>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold ${
            feedback.ok
              ? 'bg-[#FDF2EE] border-[#F3C4B5] text-[#0B1F3A]'
              : 'bg-[#F4E1DC] border-[#A8341F]/30 text-[#A8341F]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Queue List */}
      <section className="rounded-2xl bg-white border border-[#E5DFD3] p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">
            Prioritised Topics ({items.length})
          </h2>
          {isLoading && <span className="text-xs text-[#64748B]">Loading…</span>}
        </div>

        <div className="space-y-2.5">
          {items.map((item) => (
            <div
              key={item.slug}
              className="p-3.5 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded border ${
                      item.status === 'FAILED_COMPLIANCE'
                        ? 'bg-[#F4E1DC] border-[#A8341F]/30 text-[#A8341F]'
                        : item.status === 'AWAITING_SIGN_OFF'
                          ? 'bg-[#FDF2EE] border-[#F3C4B5] text-[#D9603B]'
                          : 'bg-white border-[#E5DFD3] text-[#0B1F3A]'
                    }`}
                  >
                    {item.status}
                  </span>
                  <span className="font-mono text-[10px] text-[#475569]">
                    Score {item.priority_score} · {item.impressions_28d} impr · {item.source}
                  </span>
                </div>
                <p className="text-sm font-bold text-[#0B1F3A]">{item.primary_query}</p>
                <p className="font-mono text-[11px] text-[#64748B]">/guides/{item.slug}/</p>
                {(item.status === 'FAILED_COMPLIANCE' || item.status === 'HUMAN_REJECTED') &&
                  item.decision_reason && (
                    <p
                      className={`text-[11px] leading-relaxed mt-1 px-2.5 py-1.5 rounded-lg border ${
                        item.status === 'FAILED_COMPLIANCE'
                          ? 'bg-[#F4E1DC]/60 border-[#A8341F]/20 text-[#A8341F]'
                          : 'bg-white border-[#E5DFD3] text-[#475569]'
                      }`}
                    >
                      <strong className="font-semibold">
                        {item.status === 'FAILED_COMPLIANCE' ? 'Compliance / Critic note: ' : 'Note: '}
                      </strong>
                      {item.decision_reason}
                    </p>
                  )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {item.status === 'QUEUED' && (
                  <>
                    <Link
                      href={`/cockpit/content/drafts/${item.slug}/`}
                      className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-semibold inline-flex items-center"
                    >
                      Prepare Draft →
                    </Link>
                    <button
                      type="button"
                      disabled={dismissingSlug === item.slug}
                      onClick={() => handleDismiss(item.slug)}
                      className="min-h-[40px] px-3 py-2 rounded-lg bg-white border border-[#E5DFD3] text-[#64748B] hover:text-[#A8341F] text-xs font-semibold disabled:opacity-40"
                    >
                      {dismissingSlug === item.slug ? 'Pausing…' : 'Dismiss'}
                    </button>
                  </>
                )}
                {item.status === 'FAILED_COMPLIANCE' && (
                  <>
                    <button
                      type="button"
                      disabled={requeueingSlug === item.slug}
                      onClick={() => handleRequeue(item.slug)}
                      className="min-h-[40px] px-3 py-2 rounded-lg bg-white border border-[#E5DFD3] hover:border-[#0B1F3A] text-[#0B1F3A] text-xs font-semibold disabled:opacity-40"
                    >
                      {requeueingSlug === item.slug ? 'Re-queueing…' : 'Re-queue'}
                    </button>
                    <Link
                      href={`/cockpit/content/drafts/${item.slug}/`}
                      className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-semibold inline-flex items-center"
                    >
                      Retry Draft →
                    </Link>
                  </>
                )}
                {item.status === 'HUMAN_REJECTED' && (
                  <button
                    type="button"
                    disabled={requeueingSlug === item.slug}
                    onClick={() => handleRequeue(item.slug)}
                    className="min-h-[40px] px-3 py-2 rounded-lg bg-white border border-[#E5DFD3] hover:border-[#0B1F3A] text-[#475569] hover:text-[#0B1F3A] text-xs font-semibold disabled:opacity-40"
                  >
                    {requeueingSlug === item.slug ? 'Re-queueing…' : 'Re-queue'}
                  </button>
                )}
                {item.status === 'AWAITING_SIGN_OFF' && (
                  <Link
                    href={`/cockpit/content/drafts/${item.slug}/`}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold inline-flex items-center"
                  >
                    Review Draft →
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
