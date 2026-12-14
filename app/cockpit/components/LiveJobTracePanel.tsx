'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/lib/firebase/auth-context';
import type {
  CockpitCheckpointSummary,
  CockpitJobRecord,
  CockpitPromptCacheSummary,
} from '@/lib/agentic-engine/services/cockpit-jobs-service';
import type { AiProviderAlert } from '@/lib/ai/model-registry';
import type { PendingGuideReview } from '@/lib/agentic-engine/services/github-editorial-service';
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  ExternalLinkIcon,
  RefreshIcon,
  XIcon,
} from './CockpitIcons';

interface LiveJobTracePanelProps {
  jobId: string;
  initialJob?: CockpitJobRecord | null;
  onJobUpdated?: (
    job: CockpitJobRecord,
    prReview: PendingGuideReview | null,
    checkpoints?: CockpitCheckpointSummary | null
  ) => void;
  onDismiss?: () => void;
  compact?: boolean;
}

function formatDuration(startIso?: string, endIso?: string): string {
  if (!startIso) return '';
  const start = new Date(startIso).getTime();
  const end = endIso ? new Date(endIso).getTime() : Date.now();
  const secs = Math.max(0, Math.floor((end - start) / 1000));
  if (secs < 60) return `${secs}s`;
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  return `${mins}m ${rem}s`;
}

const KIND_BADGE: Record<string, { label: string; style: string }> = {
  code: { label: 'Pure Code · 0 tok', style: 'bg-[#F7F4EE] text-[#475569] border-[#E5DFD3]' },
  llm: { label: 'AI Model', style: 'bg-[#FDF2EE] text-[#D9603B] border-[#F3C4B5]' },
  git: { label: 'Git Runner', style: 'bg-[#0B1F3A]/10 text-[#0B1F3A] border-[#0B1F3A]/20' },
  deploy: { label: 'Vercel Preview', style: 'bg-[#0B1F3A] text-white border-[#0B1F3A]' },
};

export default function LiveJobTracePanel({
  jobId,
  initialJob = null,
  onJobUpdated,
  onDismiss,
  compact = false,
}: LiveJobTracePanelProps) {
  const { getIdToken } = useAuth();
  const [job, setJob] = useState<CockpitJobRecord | null>(initialJob);
  const [prReview, setPrReview] = useState<PendingGuideReview | null>(null);
  const [checkpoints, setCheckpoints] = useState<CockpitCheckpointSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isDismissing, setIsDismissing] = useState(false);
  const [, setTick] = useState(0);

  const onJobUpdatedRef = useRef(onJobUpdated);
  onJobUpdatedRef.current = onJobUpdated;

  const isRunning = !job || job.status === 'QUEUED' || job.status === 'RUNNING';

  useEffect(() => {
    let mounted = true;
    const fetchStatus = async () => {
      try {
        const token = await getIdToken();
        const headers: Record<string, string> = {};
        if (token) headers['Authorization'] = `Bearer ${token}`;
        const res = await fetch(`/api/cockpit/jobs/${encodeURIComponent(jobId)}/?_t=${Date.now()}`, {
          headers,
          cache: 'no-store',
        });
        const data = await res.json();
        if (!mounted) return;
        if (!res.ok || !data.success) {
          setError(data.error || `Failed to fetch job trace (HTTP ${res.status})`);
          return;
        }
        setError(null);
        setJob(data.job);
        setPrReview(data.prReview || null);
        setCheckpoints(data.checkpoints || null);
        if (onJobUpdatedRef.current && data.job) {
          onJobUpdatedRef.current(data.job, data.prReview || null, data.checkpoints || null);
        }
      } catch (err: any) {
        if (mounted) setError(err?.message || 'Network error polling job status');
      }
    };

    fetchStatus();
    if (!isRunning) return;

    const pollTimer = window.setInterval(fetchStatus, 5000);
    const clockTimer = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => {
      mounted = false;
      window.clearInterval(pollTimer);
      window.clearInterval(clockTimer);
    };
  }, [jobId, isRunning, getIdToken]);

  const handleCancel = async () => {
    if (!job || isCancelling) return;
    setIsCancelling(true);
    try {
      const token = await getIdToken();
      const res = await fetch(`/api/cockpit/jobs/${encodeURIComponent(job.id)}/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ action: 'cancel', reason: 'Stopped by user from Cockpit.' }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.job) {
        setJob(data.job);
        if (onJobUpdatedRef.current) onJobUpdatedRef.current(data.job, prReview);
      }
    } finally {
      setIsCancelling(false);
    }
  };

  const handleDismiss = async () => {
    if (isDismissing) return;
    setIsDismissing(true);
    try {
      if (job && (job.status === 'FAILED' || job.status === 'TIMED_OUT')) {
        const token = await getIdToken();
        await fetch(`/api/cockpit/jobs/${encodeURIComponent(job.id)}/`, {
          method: 'DELETE',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }).catch(() => {});
      }
      if (onDismiss) onDismiss();
    } finally {
      setIsDismissing(false);
    }
  };

  if (error && !job) {
    return (
      <div className="p-4 rounded-xl bg-[#F4E1DC] border border-[#A8341F]/30 text-xs text-[#A8341F]">
        {error}
      </div>
    );
  }

  if (!job) {
    return (
      <div className="p-5 rounded-2xl bg-white border border-[#E5DFD3] animate-pulse space-y-3">
        <div className="h-5 w-48 bg-[#EFEAE0] rounded" />
        <div className="h-24 bg-[#F7F4EE] rounded-xl" />
      </div>
    );
  }

  const statusStyles: Record<string, string> = {
    QUEUED: 'bg-[#FDF2EE] text-[#D9603B] border-[#F3C4B5]',
    RUNNING: 'bg-[#0B1F3A] text-white border-[#0B1F3A]',
    COMPLETED: 'bg-[#0B1F3A]/10 text-[#0B1F3A] border-[#0B1F3A]/20',
    FAILED: 'bg-[#F4E1DC] text-[#A8341F] border-[#A8341F]/40',
    TIMED_OUT: 'bg-[#F4E1DC] text-[#A8341F] border-[#A8341F]/40',
  };

  return (
    <div className="rounded-2xl bg-white border border-[#E5DFD3] shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-4 sm:px-5 py-3.5 bg-[#0B1F3A] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {isRunning ? (
            <RefreshIcon className="w-4 h-4 text-[#D9603B] animate-spin shrink-0" />
          ) : job.status === 'COMPLETED' ? (
            <CheckCircleIcon className="w-4 h-4 text-[#F08A68] shrink-0" />
          ) : (
            <AlertTriangleIcon className="w-4 h-4 text-[#F08A68] shrink-0" />
          )}
          <div className="min-w-0">
            <h3 className="text-sm font-bold truncate">{job.title}</h3>
            <p className="font-mono text-[10px] text-[#CBD5E1]">
              Elapsed: {formatDuration(job.created_at, job.completed_at || undefined)} ·{' '}
              {job.provider_used || job.provider_requested || 'auto'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`font-mono text-[10px] font-bold uppercase px-2.5 py-1 rounded-full border ${
              statusStyles[job.status] || statusStyles.QUEUED
            }`}
          >
            {job.status}
          </span>
          {job.github_run_url && (
            <a
              href={job.github_run_url}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold inline-flex items-center gap-1"
            >
              <span>Logs</span>
              <ExternalLinkIcon className="w-3 h-3" />
            </a>
          )}
          {isRunning && (
            <button
              type="button"
              onClick={handleCancel}
              disabled={isCancelling}
              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-[#A8341F] text-white text-[11px] font-semibold disabled:opacity-50"
            >
              {isCancelling ? 'Stopping…' : 'Stop'}
            </button>
          )}
          {!isRunning && onDismiss && (
            <button
              type="button"
              onClick={handleDismiss}
              disabled={isDismissing}
              aria-label="Dismiss job panel"
              className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-white disabled:opacity-50"
            >
              <XIcon className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Provider Failover / Retired Model Warning Banner */}
      {(() => {
        const alerts = Array.isArray(job.metadata?.providerAlerts)
          ? (job.metadata.providerAlerts as AiProviderAlert[])
          : [];
        if (alerts.length === 0) return null;
        return (
          <div className="mx-4 sm:mx-5 mt-4 p-3.5 rounded-xl bg-[#FDF2EE] border border-[#D9603B]/40 text-xs space-y-2">
            <div className="flex items-center gap-2 text-[#A8341F] font-bold">
              <AlertTriangleIcon className="w-4 h-4 shrink-0" />
              <span>AI Provider Failover Detected ({alerts.length})</span>
            </div>
            <p className="text-[11px] text-[#475569]">
              A primary AI provider failed with a permanent configuration or model-retirement error and fell back to{' '}
              <strong className="font-mono text-[#0B1F3A]">{job.provider_used || 'backup provider'}</strong>:
            </p>
            <ul className="space-y-1.5">
              {alerts.map((alert, idx) => (
                <li
                  key={`${alert.provider}-${alert.model}-${idx}`}
                  className="rounded-lg bg-white border border-[#F3C4B5] px-3 py-2 text-[11px] space-y-0.5"
                >
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
                    <span className="font-bold uppercase px-1.5 py-0.5 rounded bg-[#F4E1DC] text-[#A8341F]">
                      {alert.kind}
                    </span>
                    <span className="font-bold text-[#0B1F3A]">
                      {alert.provider} · {alert.model}
                    </span>
                    {alert.httpStatus && <span className="text-[#64748B]">HTTP {alert.httpStatus}</span>}
                  </div>
                  <p className="text-[#1E293B] break-words">{alert.message}</p>
                  <p className="font-mono text-[10px] text-[#64748B]">
                    Fix: update <strong className="text-[#0B1F3A]">{alert.recommendedEnvVar}</strong> in Vercel &amp; GitHub Secrets.
                  </p>
                </li>
              ))}
            </ul>
          </div>
        );
      })()}

      {/* Explicit Failure Banner */}
      {(job.status === 'FAILED' || job.status === 'TIMED_OUT') && job.error_message && (
        <div className="mx-4 sm:mx-5 mt-4 p-3.5 rounded-xl bg-[#F4E1DC] border border-[#A8341F]/30 text-xs text-[#A8341F] space-y-1">
          <p className="font-bold">Execution Stopped ({job.status})</p>
          <p className="text-[#1E293B] break-words">{job.error_message}</p>
        </div>
      )}

      {/* Vertical Step-by-Step Timeline */}
      <div className={compact ? 'p-4 space-y-2.5' : 'p-4 sm:p-5 space-y-3'}>
        {job.steps_log.map((step, idx) => {
          const isStepRunning = step.status === 'running';
          const isStepDone = step.status === 'done';
          const isStepFailed = step.status === 'failed';
          const isStepSkipped = step.status === 'skipped';
          const badge = KIND_BADGE[step.kind] || KIND_BADGE.code;

          return (
            <div key={step.key} className="flex items-start gap-3">
              {/* Status Dot / Spine */}
              <div className="flex flex-col items-center pt-0.5">
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-mono font-bold border transition-all ${
                    isStepRunning
                      ? 'bg-[#D9603B] text-white border-[#D9603B] ring-4 ring-[#D9603B]/20'
                      : isStepDone
                      ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                      : isStepFailed
                      ? 'bg-[#A8341F] text-white border-[#A8341F]'
                      : 'bg-[#F7F4EE] text-[#64748B] border-[#CBD5E1]'
                  }`}
                >
                  {isStepRunning ? (
                    <RefreshIcon className="w-3 h-3 animate-spin" />
                  ) : isStepDone ? (
                    '✓'
                  ) : isStepFailed ? (
                    '!'
                  ) : (
                    idx + 1
                  )}
                </div>
                {idx < job.steps_log.length - 1 && (
                  <div
                    className={`w-0.5 h-5 mt-1 ${
                      isStepDone ? 'bg-[#0B1F3A]/40' : 'bg-[#E5DFD3]'
                    }`}
                  />
                )}
              </div>

              {/* Step Detail */}
              <div className="flex-1 min-w-0 pb-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span
                      className={`text-xs font-bold ${
                        isStepRunning
                          ? 'text-[#D9603B]'
                          : isStepFailed
                          ? 'text-[#A8341F]'
                          : isStepSkipped
                          ? 'text-[#94A3B8] line-through'
                          : 'text-[#0B1F3A]'
                      }`}
                    >
                      {step.label}
                    </span>
                    <span
                      className={`font-mono text-[9px] font-semibold px-1.5 py-0.5 rounded border ${badge.style}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 font-mono text-[10px] text-[#64748B]">
                    {typeof step.cacheReadTokens === 'number' && step.cacheReadTokens > 0 && (
                      <span
                        title={`${step.cacheReadTokens.toLocaleString()} prompt tokens served from provider cache`}
                        className="px-1.5 py-0.5 rounded bg-[#FDF2EE] text-[#D9603B] border border-[#F3C4B5] font-semibold"
                      >
                        {step.cacheReadTokens.toLocaleString()} cached
                      </span>
                    )}
                    {typeof step.tokensIn === 'number' && step.tokensIn > 0 && (
                      <span>{(step.tokensIn + (step.tokensOut || 0)).toLocaleString()} tok</span>
                    )}
                    {step.startedAt && (
                      <span>{formatDuration(step.startedAt, step.completedAt)}</span>
                    )}
                  </div>
                </div>

                {step.detail && (
                  <p className="text-[11px] text-[#475569] mt-0.5 leading-relaxed">
                    {step.detail}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* What Changed in This Revision (for completed Graph 2 revisions) */}
      {(() => {
        const summary = job.metadata?.revisionSummary as
          | {
              wordsBefore?: number;
              wordsAfter?: number;
              wordDelta?: number;
              changes?: Array<{ area: string; action: 'added' | 'updated' | 'removed'; summary: string }>;
            }
          | undefined;
        if (!summary || !Array.isArray(summary.changes) || summary.changes.length === 0) {
          return null;
        }
        const delta = summary.wordDelta ?? 0;
        const deltaText = delta > 0 ? `+${delta} words` : delta < 0 ? `${delta} words` : 'same length';
        return (
          <div className="mx-4 sm:mx-5 mb-4 p-3.5 sm:p-4 rounded-xl bg-[#FDF2EE] border border-[#F3C4B5] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
                What Changed in This Revision
              </span>
              {typeof summary.wordsBefore === 'number' && typeof summary.wordsAfter === 'number' && (
                <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded bg-white border border-[#F3C4B5] text-[#0B1F3A]">
                  {summary.wordsBefore.toLocaleString()} → {summary.wordsAfter.toLocaleString()} words ({deltaText})
                </span>
              )}
            </div>
            <ul className="space-y-1.5 text-xs text-[#0B1F3A]">
              {summary.changes.map((item, i) => (
                <li key={`${item.area}-${i}`} className="flex items-start gap-2 leading-snug">
                  <span
                    className={`font-mono text-[9px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 mt-0.5 ${
                      item.action === 'added'
                        ? 'bg-[#D9603B] text-white'
                        : item.action === 'removed'
                          ? 'bg-[#A8341F]/15 text-[#A8341F]'
                          : 'bg-[#0B1F3A] text-white'
                    }`}
                  >
                    {item.action}
                  </span>
                  <span className="min-w-0 break-words">
                    <strong className="font-semibold">{item.area}:</strong> {item.summary}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        );
      })()}

      {/* Footer: Tokens, Prompt Cache, Checkpoint Thread & Preview Link */}
      <div className="px-4 sm:px-5 py-3 bg-[#F7F4EE] border-t border-[#E5DFD3] flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 font-mono text-[#475569]">
          <span>
            Tokens:{' '}
            <strong className="text-[#0B1F3A]">
              {(job.tokens_in + job.tokens_out).toLocaleString()}
            </strong>{' '}
            ({job.tokens_in.toLocaleString()} in / {job.tokens_out.toLocaleString()} out) · Est. $
            {Number(job.estimated_cost_usd || 0).toFixed(4)}
          </span>
          {(() => {
            const metaCache = job.metadata?.promptCache as Partial<CockpitPromptCacheSummary> | undefined;
            const cacheRead = Number(metaCache?.cacheReadTokens ?? 0);
            const cacheCreate = Number(metaCache?.cacheCreationTokens ?? 0);
            const hitPct = Number(metaCache?.cacheHitRatePct ?? 0);
            if (!metaCache && cacheRead === 0 && cacheCreate === 0) return null;
            return (
              <span
                className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                  cacheRead > 0
                    ? 'bg-[#FDF2EE] text-[#D9603B] border-[#F3C4B5]'
                    : 'bg-white text-[#475569] border-[#E5DFD3]'
                }`}
                title={`Prompt cache: ${cacheRead.toLocaleString()} read / ${cacheCreate.toLocaleString()} write`}
              >
                Cache: {hitPct}% hit ({cacheRead.toLocaleString()} read)
              </span>
            );
          })()}
          {(() => {
            const threadId =
              checkpoints?.threadId ||
              (typeof job.metadata?.langgraphThreadId === 'string'
                ? job.metadata.langgraphThreadId
                : null);
            if (!threadId) return null;
            const countLabel =
              checkpoints && checkpoints.mode === 'supabase'
                ? `${checkpoints.count} snapshot${checkpoints.count === 1 ? '' : 's'}`
                : job.metadata?.checkpointerMode === 'memory'
                  ? 'in-memory'
                  : 'supabase';
            return (
              <span
                className="px-2 py-0.5 rounded bg-[#0B1F3A]/5 text-[#0B1F3A] border border-[#0B1F3A]/15 text-[10px] font-semibold"
                title={`LangGraph Thread ID: ${threadId}`}
              >
                Thread: {threadId} · {countLabel}
              </span>
            );
          })()}
        </div>

        {isRunning && job.job_type === 'GRAPH2_REVISE' ? (
          <span className="text-[11px] text-[#475569] italic">
            Preview will update automatically when Step 6 completes.
          </span>
        ) : (job.preview_url || prReview?.previewUrl) ? (
          <a
            href={job.preview_url || prReview?.previewUrl || '#'}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded-lg bg-[#D9603B] hover:bg-[#C24D29] text-white font-semibold inline-flex items-center gap-1.5"
          >
            <span>{job.status === 'COMPLETED' ? 'Open Updated Preview' : 'Open Live Preview'}</span>
            <ExternalLinkIcon className="w-3.5 h-3.5" />
          </a>
        ) : null}
      </div>
    </div>
  );
}
