'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

interface CardRow {
  segment: 'seo' | 'content' | 'leads' | 'crm' | 'outreach' | 'system';
  label: string;
  count: number;
  detail: string;
  href: string;
}

// Phase 4: OverviewClient is action-inbox only. All segment logic lives elsewhere.
const SEGMENT_LABEL: Record<CardRow['segment'], string> = {
  seo: 'SEO',
  content: 'Content',
  leads: 'Leads',
  crm: 'CRM',
  outreach: 'Outreach',
  system: 'System',
};

export default function OverviewClient() {
  const [cards, setCards] = useState<CardRow[]>([]);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let aborted = false;
    async function load() {
      try {
        const res = await fetch('/api/cockpit/overview/', { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const payload = (await res.json()) as { cards: CardRow[]; generatedAt: string };
        if (!aborted) {
          setCards(payload.cards ?? []);
          setGeneratedAt(payload.generatedAt);
        }
      } catch (err) {
        if (!aborted) setError(err instanceof Error ? err.message : 'Load error');
      } finally {
        if (!aborted) setLoading(false);
      }
    }
    load();
    const t = setInterval(load, 60000);
    return () => {
      aborted = true;
      clearInterval(t);
    };
  }, []);

  const total = cards.reduce((n, c) => n + c.count, 0);

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <span className="font-mono text-[10px] font-bold uppercase tracking-eyebrow text-coral">
          Owner cockpit · Overview
        </span>
        <h1 className="font-serif text-2xl font-bold text-ink">Action inbox</h1>
        <p className="text-xs sm:text-sm text-muted">
          One card per segment. Counts come from each segment's own API, never from this page.
          Click any card to jump to the segment.
        </p>
        <p className="text-caption text-muted">
          {loading
            ? 'Loading'
            : `${total} action${total === 1 ? '' : 's'} across 6 segments${
                generatedAt
                  ? ` · updated ${new Date(generatedAt).toLocaleTimeString('en-GB', {
                      timeZone: 'Europe/London',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}`
                  : ''
              }`}
        </p>
      </header>

      {error && (
        <p className="rounded border border-coral bg-paper px-3 py-2 text-caption text-coral-ink">
          Could not load overview counts: {error}
        </p>
      )}

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => (
          <Link
            key={card.segment}
            href={card.href}
            className="rounded-2xl border border-rule bg-card p-4 transition hover:border-coral"
          >
            <div className="flex items-baseline justify-between">
              <span className="font-mono text-[10px] font-bold uppercase tracking-eyebrow text-coral">
                {SEGMENT_LABEL[card.segment]}
              </span>
              <span className="font-serif text-3xl font-bold text-ink">{card.count}</span>
            </div>
            <p className="mt-2 font-serif text-base font-bold text-ink">{card.label}</p>
            <p className="mt-1 text-caption text-muted">{card.detail}</p>
          </Link>
        ))}
        {!loading && cards.length === 0 && (
          <p className="col-span-full text-caption text-muted">
            No segment counts available yet. Check that the segment APIs are reachable.
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-rule bg-card p-4 sm:p-5">
        <h2 className="font-serif text-base font-bold text-ink">Workflows</h2>
        <p className="mt-1 text-caption text-muted">
          How each segment's graph runs, and how handshakes move between them.
        </p>
        <ul className="mt-2 grid grid-cols-1 gap-1 text-caption sm:grid-cols-2">
          <li>
            <Link href="/cockpit/map/" className="text-ink underline">
              Whole-system map
            </Link>
          </li>
          <li>
            <Link href="/cockpit/seo/workflow/" className="text-ink underline">
              SEO workflow
            </Link>
          </li>
          <li>
            <Link href="/cockpit/content/workflow/" className="text-ink underline">
              Content workflow
            </Link>
          </li>
          <li>
            <Link href="/cockpit/leads/workflow/" className="text-ink underline">
              Leads workflow
            </Link>
          </li>
          <li>
            <Link href="/cockpit/crm/workflow/" className="text-ink underline">
              CRM workflow
            </Link>
          </li>
          <li>
            <Link href="/cockpit/outreach/workflow/" className="text-ink underline">
              Outreach workflow
            </Link>
          </li>
        </ul>
      </section>
    </div>
  );
}
