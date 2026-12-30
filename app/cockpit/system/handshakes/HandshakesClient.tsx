'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/lib/firebase/auth-context';
import { useCockpitRole } from '@/app/cockpit/components/CockpitAccess';
import CockpitKpiStrip from '@/app/cockpit/components/CockpitKpiStrip';
import { AlertTriangleIcon } from '@/app/cockpit/components/CockpitIcons';

type HandshakeRow = {
  id: string;
  kind: string;
  payload: { postcodeArea?: string } | null;
  from_segment: string;
  to_segment: string;
  status: 'pending' | 'accepted' | 'rejected' | 'done' | 'failed';
  reject_reason: string | null;
  validation_error: string | null;
  created_at: string;
  accepted_at: string | null;
  done_at: string | null;
};

type PendingDepthRow = {
  kind: string;
  count: number;
  oldestPendingAt: string | null;
  retired: boolean;
};

type ApiResponse = {
  pendingDepth: PendingDepthRow[];
  needsReview: HandshakeRow[];
  recent: HandshakeRow[];
  limit: number;
  filters: { kind: string | null; status: string | null; from: string | null; to: string | null };
};

const POLL_INTERVAL_MS = 15_000;

const PLAIN_KIND_LABELS: Record<string, string> = {
  'seo.gap_topic': 'SEO spotted a missing guide topic',
  'content.published': 'Guide draft ready (SEO tracks it once live)',
  'seo.page_commercial_value': 'Verified lead value sent to SEO',
  'leads.verified': 'Verified enquiry ready for matching',
  'leads.supply_gap': 'Unmatched enquiry in uncovered postcode',
  'crm.claim_outcome': 'Solicitor outcome recorded',
  'crm.coverage_changed': 'Postcode panel coverage changed',
  'outreach.applied': 'Solicitor firm applied to join panel',
  'system.canary_result': '14-day SEO trial result recorded',
};

function plainKind(kind: string): string {
  return PLAIN_KIND_LABELS[kind] || kind.replace(/[._]/g, ' ');
}

function formatLondonTime(iso: string | null): string {
  if (!iso) return '–';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function statusBadge(status: HandshakeRow['status']): { label: string; cls: string } {
  switch (status) {
    case 'pending':
      return { label: 'Waiting', cls: 'bg-[#FDF2EE] text-[#A64120] border-[#F3C4B5]' };
    case 'accepted':
      return { label: 'In progress', cls: 'bg-[#F7F4EE] text-[#0B1F3A] border-[#E5DFD3]' };
    case 'done':
      return { label: 'Completed', cls: 'bg-[#F7F4EE] text-[#475569] border-[#E5DFD3]' };
    case 'failed':
      return { label: 'Failed check', cls: 'bg-[#F4E1DC] text-[#A8341F] border-[#A8341F]/30' };
    case 'rejected':
      return { label: 'Rejected', cls: 'bg-[#F4E1DC] text-[#A8341F] border-[#A8341F]/30' };
  }
}

export default function HandshakesClient() {
  const { getIdToken } = useAuth();
  const role = useCockpitRole();
  const [reason, setReason] = useState('');
  const [closing, setClosing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [data, setData] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterKind, setFilterKind] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    const fetchData = async () => {
      try {
        const token = await getIdToken();
        const params = new URLSearchParams();
        if (filterKind) params.set('kind', filterKind);
        if (filterStatus) params.set('status', filterStatus);
        const res = await fetch(`/api/cockpit/handshakes/?${params.toString()}`, {
          cache: 'no-store',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.message ?? `HTTP ${res.status}`);
        }
        const body = (await res.json()) as ApiResponse;
        if (!cancelled) {
          setData(body);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void fetchData();
    const timer = window.setInterval(fetchData, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [getIdToken, filterKind, filterStatus, reloadKey]);

  const totalPending = useMemo(
    () => data?.pendingDepth.reduce((sum, row) => sum + row.count, 0) ?? 0,
    [data],
  );
  // Loaded separately from the filtered list, so an older failure cannot drop out of view.
  const needsReview = data?.needsReview ?? [];
  const failedRows = needsReview.filter((r) => r.status === 'failed');
  const leftovers = needsReview.length - failedRows.length;
  const doneCount = useMemo(
    () => (data?.recent ?? []).filter((r) => r.status === 'done').length,
    [data],
  );

  const closeReviewed = async (event: React.FormEvent) => {
    event.preventDefault();
    setClosing(true);
    setNotice(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/cockpit/handshakes/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ ids: needsReview.map((r) => r.id), reason }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.message || body.error || 'Please try again.');
      setNotice(`${body.closed} message${body.closed === 1 ? '' : 's'} closed.`);
      setReason('');
      setReloadKey((n) => n + 1);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setClosing(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#A64120]">
          System · Cross-Section Messages
        </span>
        <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#0B1F3A]">
          Handshakes
        </h1>
        <p className="text-xs sm:text-sm text-[#475569]">
          Automatic handoffs between sections of your cockpit (for example, SEO sending a missing topic to Content, or Leads flagging an uncovered postcode to Outreach).
        </p>
      </header>

      <CockpitKpiStrip
        ariaLabel="Handshakes summary"
        items={[
          {
            label: 'Waiting to process',
            value: totalPending,
            hint: totalPending === 0 ? 'All caught up' : 'Queued for next run',
            accent: totalPending > 0,
          },
          {
            label: 'Needs attention',
            value: failedRows.length,
            hint: failedRows.length === 0 ? 'No problems' : 'Needs attention',
            accent: failedRows.length > 0,
          },
          {
            label: 'Completed recently',
            value: doneCount,
            hint: `From latest ${data?.recent.length ?? 0} messages`,
          },
        ]}
      />

      {error && (
        <div className="rounded-xl border border-[#F3C4B5] bg-[#FDF2EE] px-4 py-3 text-xs text-[#8A2E1B]">
          Could not load messages: {error}
        </div>
      )}

      {failedRows.length > 0 && (
        <div className="rounded-xl border border-[#A8341F]/30 bg-[#F4E1DC] p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#A8341F]">
            <AlertTriangleIcon className="w-4 h-4 shrink-0" />
            <span>
              {failedRows.length} message{failedRows.length === 1 ? ' needs' : 's need'} attention
            </span>
          </div>
          <ul className="space-y-1 text-xs text-[#0B1F3A]">
            {failedRows.slice(0, 3).map((r) => (
              <li key={r.id}>
                <strong>{plainKind(r.kind)}</strong> ({r.from_segment} → {r.to_segment}):{' '}
                {r.validation_error || r.reject_reason || 'Validation failed'}
              </li>
            ))}
          </ul>
        </div>
      )}

      {role === 'admin' && needsReview.length > 0 && (
        <form onSubmit={closeReviewed} className="rounded-lg border border-rule bg-card p-4 space-y-3">
          <p className="text-sm text-muted">
            This closes the {needsReview.length} message{needsReview.length === 1 ? '' : 's'} waiting for
            you{leftovers > 0 ? `, including ${leftovers} for a part that is paused` : ''}. They stay in
            the log with your reason.
          </p>
          <label htmlFor="close-reason" className="block text-sm font-semibold text-ink">
            Reason for closing
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              id="close-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              minLength={5}
              maxLength={200}
              placeholder="Test messages, nothing to follow up"
              className="min-h-11 flex-1 rounded-md border border-rule-strong bg-paper px-3 text-sm text-ink"
            />
            <button
              type="submit"
              disabled={closing}
              className="min-h-11 px-4 rounded-md bg-ink text-white text-sm font-semibold disabled:opacity-50"
            >
              {closing ? 'Closing' : 'Close reviewed messages'}
            </button>
          </div>
        </form>
      )}
      {notice && (
        <p role="status" className="text-sm text-ink">
          {notice}
        </p>
      )}

      <section className="grid gap-4 lg:grid-cols-[1fr_2fr]">
        {/* Left: Waiting Queue */}
        <div className="rounded-2xl border border-[#E5DFD3] bg-white p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="font-serif text-base font-bold text-[#0B1F3A]">Waiting queue</h2>
            <span className="font-mono text-xs tabular-nums text-[#64748B]">
              {totalPending} waiting
            </span>
          </div>
          {loading && !data ? (
            <p className="mt-3 text-xs text-[#64748B]">Loading...</p>
          ) : data && data.pendingDepth.length === 0 ? (
            <p className="mt-3 text-xs text-[#64748B] bg-[#F7F4EE] p-3.5 rounded-xl border border-dashed border-[#CBD5E1]">
              Nothing waiting. Every section is up to date.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {data?.pendingDepth
                .slice()
                .sort((a, b) => b.count - a.count)
                .map((row) => (
                  <li
                    key={row.kind}
                    className="flex items-center justify-between gap-2 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#0B1F3A]">{plainKind(row.kind)}</div>
                      <div className="font-mono text-[10px] text-[#64748B] mt-0.5">
                        {row.kind} · Oldest {formatLondonTime(row.oldestPendingAt)}
                        {row.retired ? ' · Paused' : ''}
                      </div>
                    </div>
                    <span className="font-mono font-bold tabular-nums text-[#A64120] shrink-0">
                      {row.count}
                    </span>
                  </li>
                ))}
            </ul>
          )}
        </div>

        {/* Right: Recent Activity */}
        <div className="rounded-2xl border border-[#E5DFD3] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-serif text-base font-bold text-[#0B1F3A]">Recent messages</h2>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by status"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="min-h-[34px] rounded-lg border border-[#E5DFD3] bg-[#F7F4EE] px-2.5 py-1 text-xs text-[#0B1F3A]"
              >
                <option value="">All statuses</option>
                <option value="pending">Waiting</option>
                <option value="accepted">In progress</option>
                <option value="done">Completed</option>
                <option value="failed">Failed check</option>
                <option value="rejected">Rejected</option>
              </select>
              <select
                aria-label="Filter by message type"
                value={filterKind}
                onChange={(e) => setFilterKind(e.target.value)}
                className="min-h-[34px] rounded-lg border border-[#E5DFD3] bg-[#F7F4EE] px-2.5 py-1 text-xs text-[#0B1F3A]"
              >
                <option value="">All types</option>
                {Object.entries(PLAIN_KIND_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loading && !data ? (
            <p className="text-xs text-[#64748B]">Loading...</p>
          ) : (data?.recent ?? []).length === 0 ? (
            <p className="text-xs text-[#64748B] bg-[#F7F4EE] p-4 rounded-xl border border-dashed border-[#CBD5E1]">
              No messages match the current filter.
            </p>
          ) : (
            <div className="space-y-2">
              {data?.recent.map((row) => {
                const badge = statusBadge(row.status);
                return (
                  <div
                    key={row.id}
                    className="rounded-xl bg-[#F7F4EE]/70 border border-[#E5DFD3] p-3.5 text-xs space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#0B1F3A]">{plainKind(row.kind)}</span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                      <span className="capitalize">
                        {row.from_segment} → {row.to_segment}
                      </span>
                      <span>{formatLondonTime(row.created_at)}</span>
                    </div>
                    {row.kind === 'leads.verified' && row.payload?.postcodeArea === 'UNKNOWN' && (
                      <p className="text-[11px] font-semibold text-[#A64120] bg-[#FDF2EE] rounded-lg px-2.5 py-1.5 mt-1">
                        Postcode missing. Review this enquiry by hand.
                      </p>
                    )}
                    {(row.validation_error || row.reject_reason) && (
                      <p className="text-[11px] text-[#A8341F] bg-[#F4E1DC] rounded-lg px-2.5 py-1.5 mt-1">
                        {row.validation_error || row.reject_reason}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
