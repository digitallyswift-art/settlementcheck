'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangleIcon, CheckCircleIcon, RefreshIcon } from './CockpitIcons';

interface CardRow {
  segment: 'seo' | 'content' | 'leads' | 'crm' | 'outreach' | 'system';
  label: string;
  count: number;
  detail: string;
  href: string;
}

interface OverviewPayload {
  cards: CardRow[];
  warnings?: string[];
  generatedAt: string;
}

const SEGMENT_LABEL: Record<CardRow['segment'], string> = {
  seo: 'SEO',
  content: 'Content',
  leads: 'Leads',
  crm: 'CRM',
  outreach: 'Outreach',
  system: 'System',
};

function countToneClasses(count: number): string {
  if (count === 0) return 'text-[#94A3B8]';
  if (count >= 4) return 'text-[#A64120]';
  return 'text-[#0B1F3A]';
}

export default function OverviewClient() {
  const [cards, setCards] = useState<CardRow[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    setError(null);
    try {
      const res = await fetch('/api/cockpit/overview/', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = (await res.json()) as OverviewPayload;
      setCards(payload.cards ?? []);
      setWarnings(Array.isArray(payload.warnings) ? payload.warnings : []);
      setGeneratedAt(payload.generatedAt ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach the overview endpoint.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load(false);
    const t = setInterval(() => load(false), 60000);
    return () => clearInterval(t);
  }, [load]);

  const total = cards.reduce((n, c) => n + c.count, 0);
  const pendingCards = [...cards]
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count);
  const clearCards = cards.filter((c) => c.count === 0);

  const updatedLabel = generatedAt
    ? new Date(generatedAt).toLocaleTimeString('en-GB', {
        timeZone: 'Europe/London',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#A64120]">
            Owner Cockpit · Inbox
          </span>
          <h1 className="font-serif text-3xl font-bold tracking-[-0.02em] text-[#0B1F3A]">
            Action inbox
          </h1>
          <p className="text-xs sm:text-sm text-[#475569]">
            {loading
              ? 'Checking all six segments...'
              : total === 0
              ? 'Nothing awaiting your decision right now.'
              : `${total} item${total === 1 ? '' : 's'} awaiting your review across ${pendingCards.length} segment${pendingCards.length === 1 ? '' : 's'}.`}
            {updatedLabel ? ` Updated ${updatedLabel}.` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={() => load(true)}
          disabled={loading || refreshing}
          className="self-start sm:self-auto min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A] text-xs font-semibold inline-flex items-center gap-1.5 transition-[background-color,transform] duration-150 active:scale-[0.98] motion-reduce:active:scale-100 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D9603B] focus-visible:outline-offset-2"
        >
          <RefreshIcon className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`} />
          <span>{refreshing ? 'Refreshing' : 'Refresh'}</span>
        </button>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#D9603B]/50 bg-[#FDF2EE] px-4 py-3 text-xs text-[#A64120] flex items-center justify-between gap-3"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <AlertTriangleIcon className="w-4 h-4 shrink-0" />
            <span>Could not load inbox counts: {error}</span>
          </span>
          <button
            type="button"
            onClick={() => load(true)}
            className="px-3 py-1 rounded-lg bg-white border border-[#D9603B]/40 text-[#A64120] font-semibold shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {warnings.length > 0 && (
        <div
          role="status"
          className="rounded-xl border border-[#D9603B]/40 bg-[#FDF2EE] px-4 py-3 text-xs text-[#A64120] flex items-start gap-2.5"
        >
          <AlertTriangleIcon className="w-4 h-4 shrink-0 mt-0.5" />
          <p>
            Could not load counts for: <strong>{warnings.join(', ')}</strong>. Showing 0 for those
            cards until the source is reachable.
          </p>
        </div>
      )}

      <div aria-live="polite" className="space-y-6">
        {loading ? (
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading inbox">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-32 rounded-2xl border border-[#E5DFD3] bg-white p-5 animate-pulse motion-reduce:animate-none"
              />
            ))}
          </section>
        ) : pendingCards.length > 0 ? (
          <>
            <section
              aria-label="Items needing your decision"
              className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3"
            >
              {pendingCards.map((card) => (
                <InboxCard key={card.segment} card={card} />
              ))}
            </section>

            {clearCards.length > 0 && (
              <section
                aria-label="All clear segments"
                className="rounded-2xl border border-[#E5DFD3] bg-white/70 p-4"
              >
                <div className="flex items-center gap-2 mb-3">
                  <CheckCircleIcon className="w-4 h-4 text-[#0B1F3A]" />
                  <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[#475569]">
                    All clear ({clearCards.length})
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {clearCards.map((card) => (
                    <Link
                      key={card.segment}
                      href={card.href}
                      aria-label={`${card.label}: 0 pending`}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#F7F4EE]/80 hover:bg-[#EFEAE0] border border-[#E5DFD3]/80 transition-colors active:scale-[0.99] motion-reduce:active:scale-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D9603B] focus-visible:outline-offset-2"
                    >
                      <div className="min-w-0">
                        <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#A64120]">
                          {SEGMENT_LABEL[card.segment]}
                        </span>
                        <span className="block text-xs font-semibold text-[#0B1F3A] leading-snug">
                          {card.label}
                        </span>
                      </div>
                      <span className="font-mono text-sm font-semibold tabular-nums text-[#64748B] shrink-0">
                        0
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </>
        ) : cards.length > 0 ? (
          <section
            aria-label="All segments clear"
            className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3"
          >
            {cards.map((card) => (
              <InboxCard key={card.segment} card={card} />
            ))}
          </section>
        ) : (
          <p className="text-xs text-[#64748B]">
            No segment counts available yet. Check that the segment services are reachable.
          </p>
        )}
      </div>
    </div>
  );
}

function InboxCard({ card }: { card: CardRow }) {
  const highVolume = card.count >= 4;
  const hasWork = card.count > 0;

  return (
    <Link
      href={card.href}
      aria-label={`${card.label}: ${card.count} pending`}
      className={`group block rounded-2xl border p-5 transition-[border-color,box-shadow,transform] duration-150 ease-out active:scale-[0.985] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D9603B] focus-visible:outline-offset-2 ${
        highVolume
          ? 'bg-white border-[#D9603B]/50 shadow-sm hover:border-[#D9603B] hover:shadow-md'
          : hasWork
          ? 'bg-white border-[#0B1F3A]/20 shadow-sm hover:border-[#D9603B] hover:shadow-md'
          : 'bg-white/85 border-[#E5DFD3] hover:border-[#D9603B]/60'
      }`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#A64120]">
          {SEGMENT_LABEL[card.segment]}
        </span>
        <span
          className={`font-serif text-3xl font-bold tabular-nums leading-none ${countToneClasses(
            card.count,
          )}`}
        >
          {card.count}
        </span>
      </div>
      <p className="mt-2.5 font-serif text-base font-bold text-[#0B1F3A] group-hover:text-[#A64120] transition-colors">
        {card.label}
      </p>
      <p className="mt-1 text-xs text-[#475569] leading-relaxed">{card.detail}</p>
    </Link>
  );
}
