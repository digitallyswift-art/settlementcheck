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
import VisualWorkflowDiagram, { type VisualWorkflowStage } from './VisualWorkflowDiagram';
import PolicyDrawer from './PolicyDrawer';

const LEARNING_LOOPS: VisualWorkflowStage[] = [
  {
    id: 'loop1',
    stepNumber: 'Loop 1',
    title: 'Per-Draft Compliance Patch',
    subtitle: 'Immediate self-correction',
    kind: 'code',
    reads: 'Draft JSON + AntiAiQualityGuard',
    writes: 'Targeted field patch (max 2 retries)',
    handsOffTo: 'Review-Required PR',
    plainEnglish:
      'Runs during every guide draft and revision. Catches em dashes, banned buzzwords, or missing April 2026 statutory caps before you ever see the draft.',
  },
  {
    id: 'loop2',
    stepNumber: 'Loop 2',
    title: 'Post-PR Human Diff Learner',
    subtitle: 'Learns from your edits',
    kind: 'human',
    reads: 'Git diff between agent draft & merged PR',
    writes: 'Day 0 Cohort + Auto-Digest PR',
    handsOffTo: 'Memory Vault (.md) & Loop 3',
    plainEnglish:
      'Runs automatically when a guide PR closes or merges. Measures how much you edited the draft and distils your preferences into an Auto-Digest PR.',
  },
  {
    id: 'loop3',
    stepNumber: 'Loop 3',
    title: 'Weekly Cohort Learner',
    subtitle: 'Day 7 / 14 / 28 / 60 GSC checks',
    kind: 'code',
    reads: 'Live GSC impressions, clicks & position',
    writes: 'Cohort graduation + pattern digest',
    handsOffTo: 'Graph 1 at Day 28',
    plainEnglish:
      'Runs Sundays at 06:00 UTC. Checks whether new guides got indexed by Day 14 and graduates them into Graph 1 at Day 28.',
  },
];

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
        setError(`Failed to load outcomes ledger (HTTP ${seoRes.status}).`);
      }
      if (wfRes.ok) {
        const wfJson = (await wfRes.json()) as WorkflowMapApiResponse;
        if (wfJson.success) {
          setCohorts(wfJson.launchCohorts.items || []);
        }
      }
    } catch (err: any) {
      setError(err?.message || 'Network error loading learnings data.');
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#D9603B]">
            Feedback Loops &amp; Historical Outcomes
          </span>
          <h1 className="font-serif text-2xl font-bold text-[#0B1F3A]">Learnings &amp; Loops</h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Inspect how Loops 1, 2 &amp; 3 learn from edits and real Google Search Console performance.
          </p>
        </div>

        <Link
          href="/cockpit/memory/"
          className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0B1F3A] text-white text-xs font-semibold inline-flex items-center self-start"
        >
          Open Memory Vault (.md) →
        </Link>
      </div>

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

      <VisualWorkflowDiagram
        heading="The 3 Learning & Feedback Loops"
        subheading="Every published article and optimisation feeds empirical data back into the system."
        stages={LEARNING_LOOPS}
      />

      {/* New-Page Launch Cohorts History */}
      <section className="rounded-2xl bg-white border border-[#E5DFD3] p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">
              New-Page Launch Cohorts (Loop 2 &amp; Loop 3)
            </h2>
            <p className="text-xs text-[#475569]">
              Tracks Day 0 publish → Day 7/14 indexing → Day 28 graduation into Graph 1.
            </p>
          </div>
          <span className="font-mono text-xs px-2.5 py-1 rounded bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A]">
            {cohorts.length} tracked
          </span>
        </div>

        {cohorts.length === 0 ? (
          <p className="text-xs text-[#64748B] bg-[#F7F4EE] p-3.5 rounded-xl border border-dashed border-[#CBD5E1]">
            No Graph 2 guides published yet. Once your first guide PR merges, its Day 0–60 cohort appears here.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E5DFD3] font-mono text-[10px] uppercase text-[#64748B]">
                  <th className="py-2 pr-3">Guide</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Edit Distance</th>
                  <th className="py-2 pr-3">Day 7 Impr</th>
                  <th className="py-2 pr-3">Day 14 Impr</th>
                  <th className="py-2">Day 28 Impr</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE0]">
                {cohorts.map((c) => (
                  <tr key={c.slug}>
                    <td className="py-2.5 pr-3 font-mono text-[11px] font-semibold text-[#0B1F3A]">
                      /guides/{c.slug}/
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#FDF2EE] text-[#D9603B] border border-[#F3C4B5]">
                        {c.cohort_status}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono">{c.human_edit_distance}</td>
                    <td className="py-2.5 pr-3 font-mono">{c.day7_impressions ?? '—'}</td>
                    <td className="py-2.5 pr-3 font-mono">{c.day14_impressions ?? '—'}</td>
                    <td className="py-2.5 font-mono">{c.day28_impressions ?? '—'}</td>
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
