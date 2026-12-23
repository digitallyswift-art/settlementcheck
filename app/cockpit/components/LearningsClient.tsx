'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/firebase/auth-context';
import type {
  LearnedStrategyProfile,
  OutcomesLedgerEntry,
  SeoLaunchCohortRecord,
} from '@/lib/agentic-engine/types';
import type { SeoActionsApiResponse, WorkflowMapApiResponse } from '../types';
import OutcomesTab from './OutcomesTab';
import PolicyDrawer from './PolicyDrawer';
import { CheckCircleIcon, ChevronDownIcon, ChevronUpIcon } from './CockpitIcons';

export default function LearningsClient() {
  const { getIdToken } = useAuth();
  const [outcomesLedger, setOutcomesLedger] = useState<OutcomesLedgerEntry[]>([]);
  const [learnedProfile, setLearnedProfile] = useState<LearnedStrategyProfile | null>(null);
  const [cohorts, setCohorts] = useState<SeoLaunchCohortRecord[]>([]);
  const [policies, setPolicies] = useState<any[]>([]);
  const [isAuditing, setIsAuditing] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [watchdogReport, setWatchdogReport] = useState<any | null>(null);
  const [showPolicies, setShowPolicies] = useState(false);
  const [showHowItWorks, setShowHowItWorks] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const token = await getIdToken();
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const [seoRes, wfRes] = await Promise.all([
        fetch('/api/portal/seo-actions/', { headers, cache: 'no-store' }),
        fetch(`/api/cockpit/workflow-map/?_t=${Date.now()}`, { headers, cache: 'no-store' }),
      ]);

      if (seoRes.ok) {
        const seoJson = (await seoRes.json()) as SeoActionsApiResponse;
        if (seoJson.success) {
          setOutcomesLedger(seoJson.outcomesLedger || []);
          setLearnedProfile(seoJson.learnedProfile || null);
          setPolicies(seoJson.policies || []);
        }
      } else {
        setError(`Could not load SEO results (HTTP ${seoRes.status}).`);
      }
      if (wfRes.ok) {
        const wfJson = (await wfRes.json()) as WorkflowMapApiResponse;
        if (wfJson.success) {
          setCohorts(wfJson.launchCohorts.items || []);
        }
      }
    } catch (err: any) {
      setError(err?.message || 'Network error loading SEO results.');
    }
  }, [getIdToken]);

  const handlePromotePolicy = async (rule: {
    scopeType: 'GLOBAL' | 'ROUTE' | 'INTENT';
    scopeValue: string;
    ruleTitle: string;
    constraintDescription: string;
    lockTitleOverwrite: boolean;
  }) => {
    try {
      const token = await getIdToken();
      const res = await fetch('/api/portal/seo-actions/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ action: 'PROMOTE_POLICY', rule }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setPolicies(data.policies || []);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAuditOutcomes = async () => {
    setIsAuditing(true);
    try {
      const token = await getIdToken();
      await fetch('/api/portal/seo-actions/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ action: 'AUDIT_OUTCOMES' }),
      });
      await loadAll();
    } finally {
      setIsAuditing(false);
    }
  };

  const handleRunWatchdog = async () => {
    setActionLoadingId('RUN_WATCHDOG');
    try {
      const token = await getIdToken();
      const res = await fetch('/api/portal/seo-actions/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ action: 'RUN_DEGRADATION_WATCHDOG', autoRollbackEnabled: true }),
      });
      const data = await res.json();
      if (data.success && data.report) setWatchdogReport(data.report);
      await loadAll();
    } finally {
      setActionLoadingId(null);
    }
  };

  const improvedCount = outcomesLedger.filter((e) => e.status === 'PERMANENT' || e.status === 'APPLIED').length;
  const trialCount = outcomesLedger.filter((e) => e.status === 'CANARY').length;

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#A64120]">
            SEO · Results &amp; History
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#0B1F3A]">
            SEO Outcomes
          </h1>
          <p className="text-xs sm:text-sm text-[#475569]">
            See whether approved changes and new guides actually improved your Google visibility.
          </p>
        </div>

        <Link
          href="/cockpit/system/memory/"
          className="min-h-[40px] px-4 py-2 rounded-xl bg-white hover:bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A] text-xs font-semibold inline-flex items-center self-start sm:self-auto transition-colors"
        >
          View saved SEO rules
        </Link>
      </header>

      {error && (
        <div className="p-4 rounded-xl bg-[#F4E1DC] border border-[#A8341F]/30 text-xs text-[#A8341F] font-semibold flex items-center justify-between gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={loadAll}
            className="px-3 py-1 rounded-lg bg-white border border-[#A8341F]/30 text-[#A8341F] text-xs font-semibold shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* 4 At-a-Glance Visual KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3" aria-label="SEO results summary">
        <KpiTile label="Changes tracked" value={outcomesLedger.length} hint="Total approved updates" />
        <KpiTile label="Confirmed wins" value={improvedCount} hint="Kept after 14-day check" accent={improvedCount > 0} />
        <KpiTile label="In 14-day trial" value={trialCount} hint="Being monitored now" />
        <KpiTile label="New guides tracked" value={cohorts.length} hint="Watched from Day 0 to 28" />
      </section>

      {/* Collapsible plain-English explainer (replaces duplicate 3-loop diagram) */}
      <div className="rounded-2xl bg-white/80 border border-[#E5DFD3] px-4 py-3">
        <button
          type="button"
          onClick={() => setShowHowItWorks((v) => !v)}
          className="w-full flex items-center justify-between gap-2 text-left text-xs font-semibold text-[#0B1F3A]"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircleIcon className="w-4 h-4 text-[#A64120]" />
            <span>How we measure whether a change worked</span>
          </span>
          {showHowItWorks ? (
            <ChevronUpIcon className="w-4 h-4 text-[#64748B]" />
          ) : (
            <ChevronDownIcon className="w-4 h-4 text-[#64748B]" />
          )}
        </button>
        {showHowItWorks && (
          <div className="mt-3 pt-3 border-t border-[#E5DFD3] grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-[#475569]">
            <div className="rounded-xl bg-[#F7F4EE] p-3 space-y-1">
              <strong className="text-[#0B1F3A] block">1. 14-day safety trial</strong>
              <p>Every approved title or FAQ change is watched against Google Search Console for 14 days.</p>
            </div>
            <div className="rounded-xl bg-[#F7F4EE] p-3 space-y-1">
              <strong className="text-[#0B1F3A] block">2. Automatic protection</strong>
              <p>If clicks or rankings drop unexpectedly, the watchdog flags it so you can undo in one click.</p>
            </div>
            <div className="rounded-xl bg-[#F7F4EE] p-3 space-y-1">
              <strong className="text-[#0B1F3A] block">3. New guide tracking</strong>
              <p>New guides are checked at Day 7, 14, and 28 to verify Google has indexed them and visitors are arriving.</p>
            </div>
          </div>
        )}
      </div>

      {/* New Guides Performance Table */}
      <section className="rounded-2xl bg-white border border-[#E5DFD3] p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">New Guides Performance</h2>
            <p className="text-xs text-[#475569]">
              Tracks Google views for newly published guides across their first 28 days.
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums px-2.5 py-1 rounded-full bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A]">
            {cohorts.length} tracked
          </span>
        </div>

        {cohorts.length === 0 ? (
          <p className="text-xs text-[#64748B] bg-[#F7F4EE] p-4 rounded-xl border border-dashed border-[#CBD5E1]">
            No newly published guides tracked yet. Once you approve a guide in the Content tab, its Day 7, 14, and 28 Google views will appear here.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E5DFD3] font-mono text-[10px] uppercase text-[#64748B]">
                  <th className="py-2 pr-3">Guide page</th>
                  <th className="py-2 pr-3">Stage</th>
                  <th className="py-2 pr-3">Day 7 views</th>
                  <th className="py-2 pr-3">Day 14 views</th>
                  <th className="py-2">Day 28 views</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE0]">
                {cohorts.map((c) => (
                  <tr key={c.slug}>
                    <td className="py-2.5 pr-3 font-mono text-[11px] font-semibold text-[#0B1F3A]">
                      /guides/{c.slug}/
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#FDF2EE] text-[#A64120] border border-[#F3C4B5]">
                        {c.cohort_status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums">{c.day7_impressions ?? '–'}</td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums">{c.day14_impressions ?? '–'}</td>
                    <td className="py-2.5 font-mono tabular-nums">{c.day28_impressions ?? '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <OutcomesTab
        outcomesLedger={outcomesLedger}
        learnedProfile={learnedProfile}
        watchdogReport={watchdogReport}
        highlightedPackageId={null}
        isAuditingOutcomes={isAuditing}
        actionLoadingId={actionLoadingId}
        activePoliciesCount={policies.length}
        onAuditOutcomes={handleAuditOutcomes}
        onRunWatchdog={handleRunWatchdog}
        onOpenPolicies={() => setShowPolicies(true)}
      />

      <PolicyDrawer
        isOpen={showPolicies}
        policies={policies}
        onClose={() => setShowPolicies(false)}
        onPromotePolicy={handlePromotePolicy}
      />
    </div>
  );
}

function KpiTile({
  label,
  value,
  hint,
  accent = false,
}: {
  label: string;
  value: number;
  hint: string;
  accent?: boolean;
}) {
  return (
    <div className="rounded-2xl bg-white border border-[#E5DFD3] p-4 space-y-1">
      <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#64748B]">
        {label}
      </span>
      <span
        className={`block font-serif text-2xl sm:text-3xl font-bold tabular-nums leading-tight ${
          accent ? 'text-[#A64120]' : 'text-[#0B1F3A]'
        }`}
      >
        {value}
      </span>
      <span className="block text-[11px] text-[#64748B]">{hint}</span>
    </div>
  );
}
