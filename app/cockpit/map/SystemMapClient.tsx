'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

interface ArrowRow {
  kind: string;
  from: string;
  to: string;
  paused: boolean;
  pending: number;
  oldestPendingAt: string | null;
}

const SEGMENT_META: Record<
  string,
  { label: string; href: string; description: string }
> = {
  seo: { label: 'SEO', href: '/cockpit/seo/', description: 'Existing-page opportunities + sentinels' },
  content: { label: 'Content', href: '/cockpit/content/', description: 'New-guide pipeline, PR sign-off' },
  leads: { label: 'Leads', href: '/cockpit/leads/', description: 'Employee enquiries + OTP + case dossier' },
  crm: { label: 'CRM', href: '/cockpit/crm/', description: 'Panel firms, SLA, holds, territories' },
  outreach: { label: 'Outreach', href: '/cockpit/outreach/', description: 'Prospect firms not yet on panel' },
  system: { label: 'System', href: '/cockpit/system/', description: 'Jobs, canary, handshake log' },
};

function formatRelative(iso: string | null): string {
  if (!iso) return '-';
  const ageMs = Date.now() - new Date(iso).getTime();
  if (ageMs < 60_000) return 'just now';
  if (ageMs < 3_600_000) return `${Math.round(ageMs / 60_000)}m ago`;
  if (ageMs < 86_400_000) return `${Math.round(ageMs / 3_600_000)}h ago`;
  return `${Math.round(ageMs / 86_400_000)}d ago`;
}

function buildMermaid(arrows: ArrowRow[]): string {
  const uniqueSegments = new Set<string>();
  for (const a of arrows) {
    uniqueSegments.add(a.from);
    uniqueSegments.add(a.to);
  }
  const boxes = [...uniqueSegments]
    .map((seg) => `  ${seg.toUpperCase()}[${SEGMENT_META[seg]?.label ?? seg}]`)
    .join('\n');
  const edges = arrows
    .map(
      (a) =>
        `  ${a.from.toUpperCase()} -- "${a.kind}${a.pending > 0 ? ` (${a.pending})` : ''}" --> ${a.to.toUpperCase()}`
    )
    .join('\n');
  return `flowchart LR\n${boxes}\n${edges}`;
}

export default function SystemMapClient() {
  const [arrows, setArrows] = useState<ArrowRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let aborted = false;
    async function load() {
      try {
        const res = await fetch('/api/cockpit/map/', { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const payload = (await res.json()) as { arrows: ArrowRow[] };
        if (!aborted) setArrows(payload.arrows ?? []);
      } catch (err) {
        if (!aborted) setError(err instanceof Error ? err.message : 'Load error');
      } finally {
        if (!aborted) setLoading(false);
      }
    }
    load();
    const t = setInterval(load, 15000);
    return () => {
      aborted = true;
      clearInterval(t);
    };
  }, []);

  const mermaid = arrows.length > 0 ? buildMermaid(arrows) : '';

  const segments = [...new Set(arrows.flatMap((a) => [a.from, a.to]))].sort();

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <span className="font-mono text-[10px] font-bold uppercase tracking-eyebrow text-coral">
          Cockpit · System map
        </span>
        <h1 className="font-serif text-2xl font-bold text-ink">Whole-system map</h1>
        <p className="text-xs sm:text-sm text-muted">
          One box per segment, one arrow per handshake kind. Live pending counts update every 15
          seconds.
        </p>
      </header>

      {error && (
        <p className="rounded border border-coral bg-paper px-3 py-2 text-caption text-coral-ink">
          Could not load map: {error}
        </p>
      )}

      <section className="rounded-2xl border border-rule bg-card p-4 sm:p-5">
        <h2 className="font-serif text-base font-bold text-ink">Segments</h2>
        <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {segments.map((seg) => {
            const meta = SEGMENT_META[seg];
            if (!meta) return null;
            return (
              <li key={seg}>
                <Link
                  href={meta.href}
                  className="block rounded border border-rule bg-paper p-3 transition hover:border-coral"
                >
                  <p className="font-serif text-sm font-bold text-ink">{meta.label}</p>
                  <p className="text-caption text-muted">{meta.description}</p>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="rounded-2xl border border-rule bg-card">
        <header className="border-b border-rule px-4 py-3">
          <h2 className="font-serif text-base font-bold text-ink">Handshakes (arrows)</h2>
          <p className="text-caption text-muted">
            Each row is one <code>kind</code> of handshake. Pending is the count sitting in{' '}
            <code>segment_handshakes.status = 'pending'</code>.
          </p>
        </header>
        <table className="w-full text-body-sm">
          <thead className="bg-paper-2 text-ink">
            <tr>
              <th className="px-3 py-2 text-left">From</th>
              <th className="px-3 py-2 text-left">Arrow (kind)</th>
              <th className="px-3 py-2 text-left">To</th>
              <th className="px-3 py-2 text-right">Pending</th>
              <th className="px-3 py-2 text-left">Oldest pending</th>
            </tr>
          </thead>
          <tbody>
            {arrows.map((a) => (
              <tr key={a.kind} className="border-t border-rule">
                <td className="px-3 py-2">{SEGMENT_META[a.from]?.label ?? a.from}</td>
                <td className="px-3 py-2 font-mono text-caption text-ink">
                  {a.kind}
                  {a.paused && <span className="ml-2 font-sans text-muted">Paused</span>}
                </td>
                <td className="px-3 py-2">{SEGMENT_META[a.to]?.label ?? a.to}</td>
                <td className={`px-3 py-2 text-right ${a.pending > 0 ? 'text-coral-ink font-bold' : 'text-muted'}`}>
                  {a.pending}
                </td>
                <td className="px-3 py-2 text-muted">{formatRelative(a.oldestPendingAt)}</td>
              </tr>
            ))}
            {loading && arrows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-muted">
                  Loading arrows
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      {mermaid && (
        <section className="rounded-2xl border border-rule bg-card p-4 sm:p-5">
          <h2 className="font-serif text-base font-bold text-ink">Mermaid source</h2>
          <p className="text-caption text-muted">
            Paste into any Mermaid renderer (GitHub preview, mermaid.live) to visualise. Live
            pending counts are embedded in each arrow label.
          </p>
          <pre className="mt-3 overflow-auto rounded border border-rule bg-paper p-3 text-caption text-ink">
{mermaid}
          </pre>
        </section>
      )}
    </div>
  );
}
