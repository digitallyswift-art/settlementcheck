'use client';

/**
 * Content Published - shipped guides from seo_launch_cohorts with
 * Day 0 baseline status and links to the outcomes ledger.
 */

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/firebase/auth-context';
import type { SeoLaunchCohortRecord } from '@/lib/agentic-engine/types';
import { ExternalLinkIcon, RefreshIcon } from './CockpitIcons';

interface CohortsResponse {
  success: boolean;
  cohorts?: SeoLaunchCohortRecord[];
  error?: string;
}

function formatDate(iso?: string | null): string {
  if (!iso) return 'Unknown';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function daysSince(iso?: string | null): number | null {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(ms) || ms < 0) return null;
  return Math.floor(ms / (24 * 60 * 60 * 1000));
}

function plainCohortLabel(status: SeoLaunchCohortRecord['cohort_status']): string {
  switch (status) {
    case 'GRADUATED_TO_G1':
      return 'Tracking in SEO';
    case 'INDEX_ALERT':
      return 'Needs indexing check';
    case 'ARCHIVED':
      return 'Archived';
    default:
      return '28-day watch';
  }
}

function cohortBadgeClass(status: SeoLaunchCohortRecord['cohort_status']): string {
  switch (status) {
    case 'GRADUATED_TO_G1':
      return 'bg-[#F7F4EE] text-[#0B1F3A] border-[#E5DFD3]';
    case 'INDEX_ALERT':
      return 'bg-[#FDF2EE] text-[#A64120] border-[#F3C4B5]';
    case 'ARCHIVED':
      return 'bg-white text-[#64748B] border-[#E5DFD3]';
    default:
      return 'bg-[#FDF2EE] text-[#A64120] border-[#F3C4B5]';
  }
}

function baselineStatus(cohort: SeoLaunchCohortRecord): { label: string; tone: 'ok' | 'wait' | 'warn' } {
  // Day 0 is the published_at row itself; a missing published_at is a data
  // problem flagged separately. We surface the most recent checkpoint seen.
  if (cohort.day60_checked_at) {
    return { label: 'Day 60 checkpoint recorded', tone: 'ok' };
  }
  if (cohort.day28_checked_at) {
    return { label: 'Day 28 checkpoint recorded', tone: 'ok' };
  }
  if (cohort.day14_checked_at) {
    return { label: 'Day 14 checkpoint recorded', tone: 'ok' };
  }
  if (cohort.day7_checked_at) {
    return { label: 'Day 7 checkpoint recorded', tone: 'ok' };
  }
  const age = daysSince(cohort.published_at);
  if (age === null) {
    return { label: 'No publish date on record', tone: 'warn' };
  }
  if (age < 7) {
    return { label: `Day 0 baseline (Day ${age}, next check at Day 7)`, tone: 'wait' };
  }
  return { label: `Day 0 only (${age}d since publish, Day 7 overdue)`, tone: 'warn' };
}

export default function ContentPublishedClient() {
  const { getIdToken } = useAuth();
  const [cohorts, setCohorts] = useState<SeoLaunchCohortRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getIdToken();
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch(`/api/cockpit/content/published/?_t=${Date.now()}`, {
        headers,
        cache: 'no-store',
      });
      const json = (await res.json()) as CohortsResponse;
      if (res.ok && json.success && Array.isArray(json.cohorts)) {
        setCohorts(json.cohorts);
      } else {
        setError(json.error || 'Could not load published guides.');
      }
    } catch (err: any) {
      setError(err?.message || 'Network error loading published guides.');
    } finally {
      setIsLoading(false);
    }
  }, [getIdToken]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
            Content Segment
          </span>
          <h1 className="font-serif text-2xl text-[#0B1F3A]">Published guides</h1>
          <p className="text-sm text-[#475569] mt-0.5">
            Shipped by the research-publisher graph. Each row is a Day 0 launch cohort
            tracked until Day 28 graduation. The outcomes ledger picks up from there.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B1F3A] border border-[#E5DFD3] rounded-xl px-3 py-1.5 bg-white hover:bg-[#F7F4EE] disabled:opacity-60"
        >
          <RefreshIcon className="w-3.5 h-3.5" />
          {isLoading ? 'Refreshing' : 'Refresh'}
        </button>
      </header>

      {error && (
        <div className="rounded-xl border border-[#F3C4B5] bg-[#FDF2EE] text-[#A64120] px-3 py-2 text-xs">
          {error}
        </div>
      )}

      {isLoading && cohorts.length === 0 ? (
        <div className="h-48 rounded-2xl bg-white border border-[#E5DFD3] animate-pulse" />
      ) : cohorts.length === 0 ? (
        <div className="rounded-2xl bg-white border border-dashed border-[#E5DFD3] p-6 text-center">
          <p className="font-serif text-lg text-[#0B1F3A]">No launch cohorts yet.</p>
          <p className="text-sm text-[#475569] mt-1">
            Once a guide PR merges, Day 0 baseline is recorded here automatically.
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {cohorts.map((c) => {
            const baseline = baselineStatus(c);
            const toneClass =
              baseline.tone === 'warn'
                ? 'text-[#A64120]'
                : baseline.tone === 'wait'
                  ? 'text-[#0B1F3A]'
                  : 'text-[#475569]';
            return (
              <li
                key={c.slug}
                className="rounded-2xl bg-white border border-[#E5DFD3] p-4 sm:p-5 space-y-2"
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-serif text-base font-bold text-[#0B1F3A] truncate">
                      {c.primary_query || c.slug}
                    </h2>
                    <p className="font-mono text-[10px] text-[#475569] truncate">
                      {c.canonical_url}
                    </p>
                  </div>
                  <span
                    className={`font-mono text-[10px] px-2 py-0.5 rounded border shrink-0 ${cohortBadgeClass(c.cohort_status)}`}
                  >
                    {plainCohortLabel(c.cohort_status)}
                  </span>
                </div>
                <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="rounded-lg bg-[#F7F4EE] px-2 py-1.5">
                    <dt className="font-mono text-[9px] uppercase tracking-[0.08em] text-[#64748B]">
                      Published
                    </dt>
                    <dd className="font-mono text-[#0B1F3A]">{formatDate(c.published_at)}</dd>
                  </div>
                  <div className="rounded-lg bg-[#F7F4EE] px-2 py-1.5">
                    <dt className="font-mono text-[9px] uppercase tracking-[0.08em] text-[#64748B]">
                      Archetype
                    </dt>
                    <dd className="font-mono text-[#0B1F3A] truncate">{c.archetype || '-'}</dd>
                  </div>
                  <div className="rounded-lg bg-[#F7F4EE] px-2 py-1.5">
                    <dt className="font-mono text-[9px] uppercase tracking-[0.08em] text-[#64748B]">
                      Words
                    </dt>
                    <dd className="font-mono text-[#0B1F3A]">{c.word_count || '-'}</dd>
                  </div>
                  <div className="rounded-lg bg-[#F7F4EE] px-2 py-1.5">
                    <dt className="font-mono text-[9px] uppercase tracking-[0.08em] text-[#64748B]">
                      Human edits
                    </dt>
                    <dd className="font-mono text-[#0B1F3A]">
                      {typeof c.human_edit_distance === 'number' ? c.human_edit_distance : '-'}
                    </dd>
                  </div>
                </dl>
                <p className={`text-xs ${toneClass}`}>Baseline: {baseline.label}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link
                    href={c.canonical_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#D9603B] hover:underline"
                  >
                    <ExternalLinkIcon className="w-3 h-3" />
                    View live
                  </Link>
                  {c.pr_url && (
                    <Link
                      href={c.pr_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B1F3A] hover:underline"
                    >
                      <ExternalLinkIcon className="w-3 h-3" />
                      PR
                    </Link>
                  )}
                  <Link
                    href="/cockpit/learnings/"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B1F3A] hover:underline"
                  >
                    Outcomes ledger
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
