'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/firebase/auth-context';
import type { SeoActionsApiResponse } from '@/app/cockpit/types';

interface SeoHomeState {
  pendingCount: number;
  stagedCount: number;
  canaryCount: number;
  regressionCount: number;
  topPending: Array<{ id: string; query: string; targetCanonicalUrl: string; deploymentRisk?: string }>;
  lastSyncedAt: string | null;
  error: string | null;
  loading: boolean;
}

const INITIAL_STATE: SeoHomeState = {
  pendingCount: 0,
  stagedCount: 0,
  canaryCount: 0,
  regressionCount: 0,
  topPending: [],
  lastSyncedAt: null,
  error: null,
  loading: true,
};

export default function SeoHomeClient() {
  const { getIdToken } = useAuth();
  const [state, setState] = useState<SeoHomeState>(INITIAL_STATE);

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const token = await getIdToken();
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch('/api/portal/seo-actions/', { headers, cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const json = (await res.json()) as SeoActionsApiResponse;
      if (!json.success) {
        throw new Error(json.error || 'Failed to load SEO summary.');
      }
      const packages = json.packages || [];
      const pending = packages.filter((p) => p.status === 'STAGED');
      setState({
        pendingCount: pending.length,
        stagedCount: json.summary?.stagedCount ?? 0,
        canaryCount: json.summary?.canaryCount ?? 0,
        regressionCount: json.summary?.regressionCount ?? 0,
        topPending: pending.slice(0, 5).map((p) => ({
          id: p.id,
          query: p.query,
          targetCanonicalUrl: p.targetCanonicalUrl,
          deploymentRisk: p.deploymentRisk,
        })),
        lastSyncedAt: json.lastSyncedAt || null,
        error: null,
        loading: false,
      });
    } catch (err: any) {
      setState((s) => ({ ...s, error: err?.message || 'Network error.', loading: false }));
    }
  }, [getIdToken]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="font-mono text-[10px] font-bold uppercase tracking-eyebrow text-coral">
            SEO Segment · Home
          </span>
          <h1 className="font-serif text-2xl font-bold text-ink">SEO</h1>
          <p className="text-xs sm:text-sm text-muted mt-0.5">
            Approvals queue, outcomes ledger and the workflow that connects them.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/cockpit/seo/opportunities/"
            className="min-h-[42px] px-4 py-2 rounded-xl bg-ink text-white text-xs font-semibold inline-flex items-center"
          >
            Open opportunities queue →
          </Link>
        </div>
      </header>

      {state.error && (
        <div className="p-4 rounded-xl bg-crimson-tint border border-crimson/30 text-xs text-crimson font-semibold flex items-center justify-between gap-2">
          <span>{state.error}</span>
          <button
            type="button"
            onClick={load}
            className="px-3 py-1 rounded-lg bg-card border border-crimson/30 text-crimson text-xs font-semibold shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <SummaryTile label="Pending approvals" value={state.pendingCount} href="/cockpit/seo/opportunities/" />
        <SummaryTile label="Staged" value={state.stagedCount} />
        <SummaryTile label="In canary" value={state.canaryCount} />
        <SummaryTile label="Regressions" value={state.regressionCount} tone={state.regressionCount > 0 ? 'warn' : 'default'} />
      </section>

      <section className="rounded-2xl bg-card border border-rule p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="font-mono text-[10px] font-bold uppercase tracking-eyebrow text-coral">
              Existing Pages · Graph 1
            </span>
            <h2 className="font-serif text-lg font-bold text-ink">
              Top pending opportunities ({state.pendingCount})
            </h2>
          </div>
          <Link href="/cockpit/seo/opportunities/" className="text-xs font-semibold text-coral hover:underline">
            Open queue →
          </Link>
        </div>

        {state.loading ? (
          <p className="text-xs text-muted bg-paper rounded-xl p-3 border border-dashed border-rule">
            Loading...
          </p>
        ) : state.topPending.length === 0 ? (
          <p className="text-xs text-muted bg-paper rounded-xl p-3 border border-dashed border-rule">
            All staged existing-page optimisations have been reviewed.
          </p>
        ) : (
          <div className="space-y-2">
            {state.topPending.map((pkg) => (
              <Link
                key={pkg.id}
                href="/cockpit/seo/opportunities/"
                className="block p-3 rounded-xl bg-paper hover:bg-paper-2 border border-rule transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-ink truncate">{pkg.query}</span>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-card text-ink border border-rule shrink-0">
                    {pkg.deploymentRisk || 'REVIEW'}
                  </span>
                </div>
                <span className="block font-mono text-[10px] text-muted mt-1">
                  {pkg.targetCanonicalUrl}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <NavCard
          title="Opportunities"
          body="Approve, reject or inline-edit staged title, meta and FAQ changes."
          href="/cockpit/seo/opportunities/"
        />
        <NavCard
          title="Outcomes"
          body="Ledger of applied changes, GSC checkpoint data and learned strategy weights."
          href="/cockpit/seo/outcomes/"
        />
        <NavCard
          title="Workflow"
          body="Plain-English stage map of the SEO graph, with handoffs to Content and Leads."
          href="/cockpit/seo/workflow/"
        />
      </section>

      {state.lastSyncedAt && (
        <p className="text-[10px] font-mono text-muted">
          Last synced: {state.lastSyncedAt}
        </p>
      )}
    </div>
  );
}

function SummaryTile({
  label,
  value,
  href,
  tone = 'default',
}: {
  label: string;
  value: number;
  href?: string;
  tone?: 'default' | 'warn';
}) {
  const body = (
    <div
      className={`p-3.5 rounded-xl border bg-card ${
        tone === 'warn' ? 'border-crimson/40' : 'border-rule'
      }`}
    >
      <span className="block font-mono text-[9px] uppercase text-muted">{label}</span>
      <span
        className={`block font-serif text-2xl font-bold mt-1 ${
          tone === 'warn' ? 'text-crimson' : 'text-ink'
        }`}
      >
        {value}
      </span>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

function NavCard({ title, body, href }: { title: string; body: string; href: string }) {
  return (
    <Link
      href={href}
      className="block p-4 rounded-2xl bg-card border border-rule hover:border-coral/60 transition-colors"
    >
      <h3 className="font-serif text-base font-bold text-ink">{title}</h3>
      <p className="text-xs text-muted mt-1">{body}</p>
      <span className="block mt-2 text-xs font-semibold text-coral">Open →</span>
    </Link>
  );
}
