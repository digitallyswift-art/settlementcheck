'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import type {
  CockpitCheckpointSummary,
  CockpitJobRecord,
  CockpitPromptCacheSummary,
} from '@/lib/agentic-engine/services/cockpit-jobs-service';
import LiveJobTracePanel from './LiveJobTracePanel';

function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  } catch {
    return iso;
  }
}

export default function JobDetailClient({ jobId }: { jobId: string }) {
  const [job, setJob] = useState<CockpitJobRecord | null>(null);
  const [checkpoints, setCheckpoints] = useState<CockpitCheckpointSummary | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = (value: string) => {
    if (!value || typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(value).then(() => {
      setCopiedId(value);
      window.setTimeout(() => setCopiedId((prev) => (prev === value ? null : prev)), 1800);
    }).catch(() => {});
  };

  const promptCache = (job?.metadata?.promptCache ?? null) as Partial<CockpitPromptCacheSummary> | null;
  const cacheReadTokens = Number(promptCache?.cacheReadTokens ?? 0);
  const cacheCreationTokens = Number(promptCache?.cacheCreationTokens ?? 0);
  const cacheHitRatePct = Number(promptCache?.cacheHitRatePct ?? 0);
  const threadId =
    checkpoints?.threadId ||
    (typeof job?.metadata?.langgraphThreadId === 'string' ? job.metadata.langgraphThreadId : null);
  const checkpointerMode =
    checkpoints?.mode ||
    (job?.metadata?.checkpointerMode === 'memory' ? 'memory' : threadId ? 'supabase' : null);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link href="/cockpit/" className="text-xs font-semibold text-[#D9603B] hover:underline">
            ← Back to Overview
          </Link>
          <h1 className="font-serif text-2xl font-bold text-[#0B1F3A]">Live Job Inspector</h1>
        </div>

        {job?.slug && (
          <Link
            href={`/cockpit/guides/draft/${job.slug}/`}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0B1F3A] text-white text-xs font-semibold inline-flex items-center"
          >
            Open Guide Workspace →
          </Link>
        )}
      </div>

      <LiveJobTracePanel
        jobId={jobId}
        onJobUpdated={(updated, _prReview, nextCheckpoints) => {
          setJob(updated);
          if (nextCheckpoints !== undefined) {
            setCheckpoints(nextCheckpoints);
          }
        }}
      />

      {job && (
        <section className="rounded-2xl bg-white border border-[#E5DFD3] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-base font-bold text-[#0B1F3A]">
                Harness Telemetry: Prompt Cache &amp; Durable Checkpoints
              </h2>
              <p className="text-xs text-[#475569]">
                Provider cache reuse and Supabase Postgres state snapshots recorded during this run.
              </p>
            </div>
            {checkpointerMode && (
              <span className="font-mono text-[10px] font-bold uppercase px-2.5 py-1 rounded-full bg-[#0B1F3A]/10 text-[#0B1F3A] border border-[#0B1F3A]/20">
                {checkpointerMode === 'supabase' ? 'Supabase Postgres Saver' : 'In-Memory Saver'}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Prompt Cache Card */}
            <div className="rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#0B1F3A]">
                  Prompt Cache Efficiency
                </span>
                <span
                  className={`font-mono text-[11px] font-bold px-2 py-0.5 rounded border ${
                    cacheReadTokens > 0
                      ? 'bg-[#FDF2EE] text-[#D9603B] border-[#F3C4B5]'
                      : 'bg-white text-[#475569] border-[#E5DFD3]'
                  }`}
                >
                  {promptCache ? `${cacheHitRatePct}% Hit Rate` : 'Not Recorded'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg bg-white border border-[#E5DFD3] p-2.5">
                  <div className="font-mono text-[10px] text-[#64748B]">Cache Read</div>
                  <div className="font-mono text-sm font-bold text-[#0B1F3A] mt-0.5">
                    {cacheReadTokens.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-lg bg-white border border-[#E5DFD3] p-2.5">
                  <div className="font-mono text-[10px] text-[#64748B]">Cache Write</div>
                  <div className="font-mono text-sm font-bold text-[#0B1F3A] mt-0.5">
                    {cacheCreationTokens.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-lg bg-white border border-[#E5DFD3] p-2.5">
                  <div className="font-mono text-[10px] text-[#64748B]">Net Est. Cost</div>
                  <div className="font-mono text-sm font-bold text-[#0B1F3A] mt-0.5">
                    ${Number(job.estimated_cost_usd || 0).toFixed(4)}
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-[#475569] leading-relaxed">
                {promptCache ? (
                  <>
                    Model: <strong className="font-mono text-[#0B1F3A]">{job.provider_used || job.provider_requested || 'auto'}</strong>.
                    Static UK legal instructions are separated from per-topic context so repeat drafts and critic loops reuse cached tokens.
                  </>
                ) : (
                  'This job ran before prompt cache telemetry was linked to Cockpit job metadata. New runs will populate hit rate and cache token counts automatically.'
                )}
              </p>
            </div>

            {/* Durable Checkpoints Card */}
            <div className="rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#0B1F3A]">
                  LangGraph Checkpoints
                </span>
                {checkpoints && (
                  <span className="font-mono text-[10px] font-semibold text-[#475569]">
                    {checkpoints.count} total ({checkpoints.parentCount} parent · {checkpoints.subgraphCount} subgraph)
                  </span>
                )}
              </div>

              {threadId ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white border border-[#E5DFD3] px-3 py-2">
                    <div className="min-w-0">
                      <div className="font-mono text-[9px] uppercase text-[#64748B]">Thread ID</div>
                      <div className="font-mono text-xs font-bold text-[#0B1F3A] truncate">{threadId}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(threadId)}
                      className="px-2.5 py-1 rounded-md bg-[#F7F4EE] hover:bg-[#EFEAE0] border border-[#E5DFD3] font-mono text-[10px] font-semibold text-[#0B1F3A] shrink-0"
                    >
                      {copiedId === threadId ? 'Copied' : 'Copy'}
                    </button>
                  </div>

                  {checkpoints && checkpoints.items.length > 0 ? (
                    <div className="max-h-40 overflow-y-auto rounded-lg bg-white border border-[#E5DFD3] divide-y divide-[#EFEAE0]">
                      {checkpoints.items.map((cp) => (
                        <div
                          key={`${cp.checkpointNs}-${cp.checkpointId}`}
                          className="px-3 py-1.5 flex items-center justify-between gap-2 text-[10px] font-mono"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 ${
                                cp.scope === 'parent'
                                  ? 'bg-[#0B1F3A] text-white'
                                  : 'bg-[#FDF2EE] text-[#D9603B] border border-[#F3C4B5]'
                              }`}
                            >
                              {cp.scope === 'parent' ? 'Parent' : cp.subgraphName || 'Subgraph'}
                            </span>
                            <span className="text-[#0B1F3A] truncate" title={cp.checkpointId}>
                              {cp.checkpointId}
                            </span>
                          </div>
                          <span className="text-[#64748B] shrink-0">{formatShortTime(cp.createdAt)}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#475569]">
                      {checkpointerMode === 'memory'
                        ? 'Ran with in-memory checkpointer (dry-run or offline mode); no Postgres rows written.'
                        : 'Waiting for first checkpoint snapshot in public.langgraph_checkpoints…'}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-[11px] text-[#475569] leading-relaxed">
                  No <code className="font-mono text-[#0B1F3A]">langgraphThreadId</code> was recorded on this historical job. New Graph 2 runs automatically link their Supabase Postgres checkpoint thread here.
                </p>
              )}
            </div>
          </div>
        </section>
      )}

      {job && (
        <section className="rounded-2xl bg-white border border-[#E5DFD3] p-4 sm:p-5 space-y-2">
          <h2 className="font-serif text-base font-bold text-[#0B1F3A]">Job Metadata</h2>
          <pre className="text-[11px] font-mono text-[#475569] bg-[#F7F4EE] p-3.5 rounded-xl border border-[#E5DFD3] overflow-x-auto">
            {JSON.stringify(
              {
                id: job.id,
                job_type: job.job_type,
                slug: job.slug,
                branch_name: job.branch_name,
                pr_number: job.pr_number,
                provider_requested: job.provider_requested,
                provider_used: job.provider_used,
                created_at: job.created_at,
                completed_at: job.completed_at,
                metadata: job.metadata,
              },
              null,
              2
            )}
          </pre>
        </section>
      )}
    </div>
  );
}
