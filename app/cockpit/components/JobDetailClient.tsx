'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/firebase/auth-context';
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
  const router = useRouter();
  const { getIdToken } = useAuth();
  const [job, setJob] = useState<CockpitJobRecord | null>(null);
  const [checkpoints, setCheckpoints] = useState<CockpitCheckpointSummary | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [resumeGuidance, setResumeGuidance] = useState('');
  const [resumeProvider, setResumeProvider] = useState<'auto' | 'gemini' | 'anthropic' | 'openai'>('auto');
  const [isResuming, setIsResuming] = useState(false);
  const [resumeError, setResumeError] = useState<string | null>(null);

  const handleCopy = (value: string) => {
    if (!value || typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(value).then(() => {
      setCopiedId(value);
      window.setTimeout(() => setCopiedId((prev) => (prev === value ? null : prev)), 1800);
    }).catch(() => {});
  };

  const handleResumeFromCheckpoint = async () => {
    if (!job || isResuming) return;
    setIsResuming(true);
    setResumeError(null);
    try {
      const token = await getIdToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`/api/cockpit/jobs/${encodeURIComponent(job.id)}/resume/`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          guidance: resumeGuidance.trim() || undefined,
          provider: resumeProvider,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 && data?.activeJobId) {
        router.push(`/cockpit/jobs/${data.activeJobId}/`);
        return;
      }
      if (!res.ok || !data?.success || !data?.job?.id) {
        setResumeError(data?.error || `Resume failed (HTTP ${res.status}).`);
        return;
      }
      router.push(`/cockpit/jobs/${data.job.id}/`);
    } catch (err: any) {
      setResumeError(err?.message || 'Network error while resuming from checkpoint.');
    } finally {
      setIsResuming(false);
    }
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
  const resumedFromJobId =
    typeof job?.metadata?.resumedFromJobId === 'string' ? job.metadata.resumedFromJobId : null;
  const resumedFromThreadId =
    typeof job?.metadata?.resumedFromThreadId === 'string' ? job.metadata.resumedFromThreadId : null;
  const step5History = Array.isArray(job?.metadata?.step5History)
    ? (job.metadata.step5History as string[])
    : [];
  const canResumeFromCheckpoint = Boolean(
    job &&
      job.job_type === 'GRAPH2_DRAFT' &&
      (job.status === 'FAILED' || job.status === 'TIMED_OUT') &&
      threadId &&
      checkpointerMode === 'supabase'
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link href="/cockpit/" className="text-xs font-semibold text-[#D9603B] hover:underline">
            ← Back to Overview
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-serif text-2xl font-bold text-[#0B1F3A]">Live Job Inspector</h1>
            {resumedFromJobId && (
              <Link
                href={`/cockpit/jobs/${resumedFromJobId}/`}
                className="font-mono text-[10px] font-bold uppercase px-2.5 py-1 rounded-full bg-[#FDF2EE] text-[#D9603B] border border-[#F3C4B5] hover:underline"
              >
                Resumed from {resumedFromThreadId || resumedFromJobId.slice(0, 8)} →
              </Link>
            )}
          </div>
        </div>

        {job?.slug && (
          <Link
            href={`/cockpit/content/drafts/${job.slug}/`}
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

      {canResumeFromCheckpoint && (
        <section className="rounded-2xl bg-white border-2 border-[#D9603B]/40 p-4 sm:p-5 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] px-2 py-0.5 rounded bg-[#FDF2EE] text-[#D9603B] border border-[#F3C4B5]">
                  Checkpoint Resume Ready
                </span>
                <span className="font-mono text-[10px] text-[#64748B]">
                  Thread {threadId}
                </span>
              </div>
              <h2 className="font-serif text-base font-bold text-[#0B1F3A]">
                Resume &amp; Fix from Step 5 (Skip Research &amp; Drafting)
              </h2>
              <p className="text-xs text-[#475569] leading-relaxed max-w-2xl">
                Steps 2–4 (Dedupe, GOV.UK Research &amp; Guide Draft) are already saved in Supabase Postgres.
                Resuming loads the saved draft directly into Step 5 to fix only the blocking compliance issue — 0 tokens re-spent on earlier steps.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[1fr_220px] gap-3">
            <div className="space-y-1">
              <label
                htmlFor="resume-guidance-input"
                className="block font-mono text-[10px] font-bold uppercase tracking-[0.06em] text-[#0B1F3A]"
              >
                Optional Founder / Statutory Guidance
              </label>
              <input
                id="resume-guidance-input"
                type="text"
                maxLength={500}
                value={resumeGuidance}
                onChange={(e) => setResumeGuidance(e.target.value)}
                placeholder="e.g. Clarify that both contractual and non-contractual PILON are taxable as earnings under s.402D ITEPA 2003"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] text-xs text-[#0B1F3A] placeholder:text-[#64748B] focus:outline-none focus:border-[#0B1F3A]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="resume-provider-select"
                className="block font-mono text-[10px] font-bold uppercase tracking-[0.06em] text-[#0B1F3A]"
              >
                AI Provider
              </label>
              <select
                id="resume-provider-select"
                value={resumeProvider}
                onChange={(e) => setResumeProvider(e.target.value as 'auto' | 'gemini' | 'anthropic' | 'openai')}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] text-xs font-semibold text-[#0B1F3A] focus:outline-none focus:border-[#0B1F3A]"
              >
                <option value="auto">Auto (Gemini 3.8 / Claude 4.6)</option>
                <option value="gemini">Gemini 3.8 Flash</option>
                <option value="anthropic">Claude Sonnet 4.6</option>
                <option value="openai">OpenAI GPT-4o</option>
              </select>
            </div>
          </div>

          {resumeError && (
            <div className="rounded-xl bg-[#FDF2EE] border border-[#F3C4B5] px-3 py-2 text-xs text-[#B91C1C]">
              {resumeError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-[#64748B]">
              Creates a linked child run so this job&apos;s audit trail stays untouched.
            </span>
            <button
              type="button"
              onClick={handleResumeFromCheckpoint}
              disabled={isResuming}
              className="min-h-[42px] px-5 py-2.5 rounded-xl bg-[#D9603B] hover:bg-[#C24F2D] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {isResuming ? 'Resuming from Step 5 Checkpoint…' : 'Resume from Step 5 (Skip Research & Draft) →'}
            </button>
          </div>
        </section>
      )}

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
          {step5History.length > 0 && (
            <div className="rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] p-3.5 space-y-2">
              <div className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#0B1F3A]">
                Step 5 Compliance &amp; Patch Pass History
              </div>
              <ol className="space-y-1 text-[11px] font-mono text-[#475569] list-decimal list-inside">
                {step5History.map((entry, idx) => (
                  <li key={`${idx}-${entry.slice(0, 24)}`} className="leading-relaxed">
                    {entry}
                  </li>
                ))}
              </ol>
            </div>
          )}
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
          {step5History.length > 0 && (
            <div className="rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] p-3.5 space-y-2">
              <div className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#0B1F3A]">
                Step 5 Compliance &amp; Patch Pass History
              </div>
              <ol className="space-y-1 text-[11px] font-mono text-[#475569] list-decimal list-inside">
                {step5History.map((entry, idx) => (
                  <li key={`${idx}-${entry.slice(0, 24)}`} className="leading-relaxed">
                    {entry}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
