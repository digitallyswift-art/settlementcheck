'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/firebase/auth-context';
import type { CockpitJobRecord } from '@/lib/agentic-engine/services/cockpit-jobs-service';
import type { AiProviderHealthReport, ProviderHealthCheckResult } from '@/lib/ai/model-registry';
import CockpitKpiStrip from '@/app/cockpit/components/CockpitKpiStrip';
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  RefreshIcon,
  ShieldIcon,
} from '@/app/cockpit/components/CockpitIcons';

function plainJobStatus(status: string): { label: string; cls: string } {
  switch (status) {
    case 'RUNNING':
    case 'QUEUED':
      return { label: 'Running now', cls: 'bg-[#FDF2EE] text-[#A64120] border-[#F3C4B5]' };
    case 'COMPLETED':
    case 'SUCCEEDED':
      return { label: 'Completed', cls: 'bg-[#F7F4EE] text-[#0B1F3A] border-[#E5DFD3]' };
    case 'FAILED':
    case 'ERROR':
      return { label: 'Needs attention', cls: 'bg-[#F4E1DC] text-[#A8341F] border-[#A8341F]/30' };
    default:
      return { label: status.replace(/_/g, ' '), cls: 'bg-[#F7F4EE] text-[#475569] border-[#E5DFD3]' };
  }
}

function plainProviderStatus(status: ProviderHealthCheckResult['status']): { label: string; tone: 'ok' | 'warn' | 'muted' } {
  switch (status) {
    case 'HEALTHY':
      return { label: 'Connected', tone: 'ok' };
    case 'UNCONFIGURED':
      return { label: 'Not configured', tone: 'muted' };
    case 'QUOTA_EXHAUSTED':
      return { label: 'Quota limit reached', tone: 'warn' };
    case 'AUTH_INVALID':
      return { label: 'API key issue', tone: 'warn' };
    case 'MODEL_RETIRED':
      return { label: 'Model update needed', tone: 'warn' };
    default:
      return { label: 'Check connection', tone: 'warn' };
  }
}

function formatTime(iso?: string | null): string {
  if (!iso) return 'Just now';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  return d.toLocaleString('en-GB', {
    timeZone: 'Europe/London',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function SystemHealthClient() {
  const { getIdToken } = useAuth();
  const [jobs, setJobs] = useState<CockpitJobRecord[]>([]);
  const [aiReport, setAiReport] = useState<AiProviderHealthReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [checkingAi, setCheckingAi] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadJobs = useCallback(async () => {
    setError(null);
    try {
      const token = await getIdToken();
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/cockpit/jobs/?limit=20', { headers, cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setJobs(Array.isArray(data.jobs) ? data.jobs : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load automated runs.');
    } finally {
      setLoading(false);
    }
  }, [getIdToken]);

  const loadAiHealth = useCallback(async () => {
    setCheckingAi(true);
    try {
      const token = await getIdToken();
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/cockpit/ai-health/', { headers, cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data.success && data.report) {
        setAiReport(data.report as AiProviderHealthReport);
      }
    } finally {
      setCheckingAi(false);
    }
  }, [getIdToken]);

  useEffect(() => {
    void loadJobs();
    void loadAiHealth();
  }, [loadJobs, loadAiHealth]);

  const runningCount = jobs.filter((j) => j.status === 'RUNNING' || j.status === 'QUEUED').length;
  const failedCount = jobs.filter((j) => j.status === 'FAILED').length;
  const completedCount = jobs.filter((j) => j.status === 'COMPLETED').length;

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#A64120]">
            System · Jobs &amp; Health
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#0B1F3A]">
            Jobs &amp; Health
          </h1>
          <p className="text-xs sm:text-sm text-[#475569]">
            Live background runs, AI provider connections, and safety gate status in one place.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            void loadJobs();
            void loadAiHealth();
          }}
          disabled={loading || checkingAi}
          className="self-start sm:self-auto min-h-[40px] px-4 py-2 rounded-xl bg-white hover:bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
        >
          <RefreshIcon className={`w-3.5 h-3.5 ${checkingAi ? 'animate-spin motion-reduce:animate-none' : ''}`} />
          <span>{checkingAi ? 'Checking...' : 'Refresh status'}</span>
        </button>
      </header>

      <CockpitKpiStrip
        ariaLabel="System health summary"
        items={[
          {
            label: 'Running now',
            value: runningCount,
            hint: runningCount === 0 ? 'All runners idle' : 'Live automated task active',
            accent: runningCount > 0,
          },
          {
            label: 'Completed runs',
            value: completedCount,
            hint: 'Recent finished jobs',
          },
          {
            label: 'Needs attention',
            value: failedCount,
            hint: failedCount === 0 ? 'No failed runs' : 'Click a failed run to inspect',
            accent: failedCount > 0,
          },
          {
            label: 'AI providers',
            value: aiReport ? `${aiReport.healthyCount}/${aiReport.configuredCount}` : '...',
            hint: aiReport?.allConfiguredHealthy ? 'All configured models live' : 'Checking model keys',
            accent: Boolean(aiReport && !aiReport.allConfiguredHealthy),
          },
        ]}
      />

      {error && (
        <div className="rounded-xl border border-[#D9603B]/40 bg-[#FDF2EE] px-4 py-3 text-xs text-[#A64120] flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 font-medium">
            <AlertTriangleIcon className="w-4 h-4 shrink-0" />
            <span>Could not load recent runs: {error}</span>
          </span>
          <button
            type="button"
            onClick={() => void loadJobs()}
            className="px-3 py-1 rounded-lg bg-white border border-[#D9603B]/40 text-[#A64120] font-semibold"
          >
            Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Recent Automated Runs */}
        <section className="lg:col-span-7 rounded-2xl bg-white border border-[#E5DFD3] p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">Recent Automated Runs</h2>
              <p className="text-xs text-[#475569]">
                Click any job to inspect its live step-by-step trace.
              </p>
            </div>
            <span className="font-mono text-xs tabular-nums px-2.5 py-1 rounded-full bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A]">
              {jobs.length} shown
            </span>
          </div>

          {loading ? (
            <div className="space-y-2">
              <div className="h-16 rounded-xl bg-[#F7F4EE] animate-pulse" />
              <div className="h-16 rounded-xl bg-[#F7F4EE] animate-pulse" />
            </div>
          ) : jobs.length === 0 ? (
            <p className="text-xs text-[#64748B] bg-[#F7F4EE] rounded-xl p-4 border border-dashed border-[#CBD5E1]">
              No background runs recorded yet. Runs appear here whenever an SEO scan, guide draft, or outreach job executes.
            </p>
          ) : (
            <ul className="space-y-2">
              {jobs.map((job) => {
                const badge = plainJobStatus(job.status);
                return (
                  <li key={job.id}>
                    <Link
                      href={`/cockpit/jobs/${job.id}/`}
                      className="block rounded-xl bg-[#F7F4EE]/80 hover:bg-[#EFEAE0] border border-[#E5DFD3] p-3.5 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-bold text-[#0B1F3A] truncate">
                          {job.title}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full border shrink-0 ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#64748B]">
                        <span>Step: {job.current_step || 'queued'}</span>
                        <span>Started: {formatTime(job.created_at)}</span>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Right: AI Providers & Safety Gates */}
        <div className="lg:col-span-5 space-y-4">
          <section className="rounded-2xl bg-white border border-[#E5DFD3] p-5 space-y-3.5">
            <div>
              <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">AI Model Connections</h2>
              <p className="text-xs text-[#475569]">
                Free 0-token check confirming your API keys and models are active.
              </p>
            </div>

            {!aiReport ? (
              <div className="h-24 rounded-xl bg-[#F7F4EE] animate-pulse" />
            ) : (
              <ul className="space-y-2">
                {aiReport.providers.map((p) => {
                  const st = plainProviderStatus(p.status);
                  return (
                    <li
                      key={p.provider}
                      className="rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-[#0B1F3A] capitalize block">
                          {p.provider}
                        </span>
                        <span className="font-mono text-[10px] text-[#64748B] block truncate">
                          {p.frontierModel}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full border shrink-0 ${
                          st.tone === 'ok'
                            ? 'bg-white text-[#0B1F3A] border-[#E5DFD3]'
                            : st.tone === 'warn'
                            ? 'bg-[#F4E1DC] text-[#A8341F] border-[#A8341F]/30'
                            : 'bg-white/70 text-[#64748B] border-[#E5DFD3]'
                        }`}
                      >
                        {st.label}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="rounded-2xl bg-white border border-[#E5DFD3] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldIcon className="w-4 h-4 text-[#A64120]" />
              <h2 className="font-serif text-base font-bold text-[#0B1F3A]">Active Safety Gates</h2>
            </div>
            <ul className="space-y-2 text-xs text-[#475569]">
              <li className="flex items-start gap-2">
                <CheckCircleIcon className="w-4 h-4 text-[#0B1F3A] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[#0B1F3A]">Human Sign-Off:</strong> Nothing publishes to settlementcheck.co.uk without your approval.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircleIcon className="w-4 h-4 text-[#0B1F3A] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[#0B1F3A]">CI Verify Gate:</strong> Legal, SRA, FCA, brand, and broken-link checks run before every deployment.
                </span>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
