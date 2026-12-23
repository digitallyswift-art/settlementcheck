'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/lib/firebase/auth-context';

type HandshakeRow = {
  id: string;
  kind: string;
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
};

type ApiResponse = {
  pendingDepth: PendingDepthRow[];
  recent: HandshakeRow[];
  limit: number;
  filters: { kind: string | null; status: string | null; from: string | null; to: string | null };
};

const POLL_INTERVAL_MS = 15_000;

function formatLondonTime(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function statusBadge(status: HandshakeRow['status']): {
  bg: string;
  text: string;
} {
  switch (status) {
    case 'pending':
      return { bg: 'bg-[#FDF2EE]', text: 'text-[#A64120]' };
    case 'accepted':
      return { bg: 'bg-[#F7F4EE]', text: 'text-[#0B1F3A]' };
    case 'done':
      return { bg: 'bg-[#EAEFEA]', text: 'text-[#0B1F3A]' };
    case 'failed':
    case 'rejected':
      return { bg: 'bg-[#F8E1DC]', text: 'text-[#8A2E1B]' };
  }
}

export default function HandshakesClient() {
  const { getIdToken } = useAuth();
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
  }, [getIdToken, filterKind, filterStatus]);

  const totalPending = useMemo(
    () => data?.pendingDepth.reduce((sum, row) => sum + row.count, 0) ?? 0,
    [data],
  );

  return (
    <div className="space-y-6">
      <header>
        <span className="inline-block font-mono text-[10px] font-bold uppercase tracking-[0.08em] px-2 py-0.5 rounded bg-[#FDF2EE] text-[#A64120]">
          System · Handshakes
        </span>
        <h1 className="mt-2 font-serif text-2xl text-[#0B1F3A]">
          Cross-segment handshakes
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Every message passing between segments lives here. Pending depth by kind
          is on the left; the latest {data?.limit ?? '—'} rows are on the right.
          Times are Europe/London.
        </p>
      </header>

      {error && (
        <div className="rounded-xl border border-[#F3C4B5] bg-[#FDF2EE] px-4 py-3 text-sm text-[#8A2E1B]">
          Could not load handshakes: {error}
        </div>
      )}

      <section className="grid gap-4 lg:grid-cols-[1fr_2fr]">
        <div className="rounded-2xl border border-[#E5DFD3] bg-white p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[#0B1F3A]">
              Pending depth
            </h2>
            <span className="font-mono text-xs text-[#64748B]">
              {totalPending} total
            </span>
          </div>
          {loading && !data ? (
            <p className="mt-3 text-xs text-[#64748B]">Loading…</p>
          ) : data && data.pendingDepth.length === 0 ? (
            <p className="mt-3 text-xs text-[#64748B]">
              Nothing pending. All consumers are up to date.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {data?.pendingDepth
                .slice()
                .sort((a, b) => b.count - a.count)
                .map((row) => (
                  <li
                    key={row.kind}
                    className="flex items-center justify-between gap-2 rounded-lg bg-[#F7F4EE] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-[#0B1F3A] truncate">
                        {row.kind}
                      </div>
                      <div className="text-[10px] text-[#64748B]">
                        Oldest: {formatLondonTime(row.oldestPendingAt)}
                      </div>
                    </div>
                    <span className="font-mono font-semibold text-[#A64120]">
                      {row.count}
                    </span>
                  </li>
                ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-[#E5DFD3] bg-white p-5">
          <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-[#E5DFD3]">
            <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[#0B1F3A]">
              Recent
            </h2>
            <input
              type="text"
              placeholder="Filter by kind (e.g. leads.verified)"
              value={filterKind}
              onChange={(e) => setFilterKind(e.target.value.trim())}
              className="min-w-0 flex-1 rounded-lg border border-[#E5DFD3] px-2.5 py-1.5 text-xs font-mono"
            />
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="rounded-lg border border-[#E5DFD3] px-2 py-1.5 text-xs font-mono bg-white"
            >
              <option value="">All status</option>
              <option value="pending">pending</option>
              <option value="accepted">accepted</option>
              <option value="done">done</option>
              <option value="failed">failed</option>
              <option value="rejected">rejected</option>
            </select>
          </div>
          {loading && !data ? (
            <p className="mt-3 text-xs text-[#64748B]">Loading…</p>
          ) : data && data.recent.length === 0 ? (
            <p className="mt-3 text-xs text-[#64748B]">
              No handshakes yet. Phase 2 producers will start writing here as
              workers ship.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-[#E5DFD3]">
              {data?.recent.map((row) => {
                const badge = statusBadge(row.status);
                return (
                  <li key={row.id} className="py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-[#0B1F3A] truncate">
                        {row.kind}
                      </span>
                      <span
                        className={`font-mono text-[10px] font-bold uppercase tracking-[0.08em] px-1.5 py-0.5 rounded ${badge.bg} ${badge.text}`}
                      >
                        {row.status}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-3 text-[#64748B]">
                      <span className="font-mono">
                        {row.from_segment} → {row.to_segment}
                      </span>
                      <span className="font-mono">
                        {formatLondonTime(row.created_at)}
                      </span>
                    </div>
                    {row.validation_error && (
                      <div className="mt-1 text-[11px] text-[#8A2E1B]">
                        Validation failed: {row.validation_error}
                      </div>
                    )}
                    {row.reject_reason && (
                      <div className="mt-1 text-[11px] text-[#8A2E1B]">
                        Rejected: {row.reject_reason}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
