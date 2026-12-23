'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

interface ProspectRow {
  id: string;
  firm_name: string;
  sra_number: string;
  stage: string;
  postcode_areas: string[];
  fit_score: number | null;
  contact_email: string | null;
  updated_at: string;
}

const STAGE_LABEL: Record<string, string> = {
  new: 'New',
  researching: 'Researching',
  ineligible: 'Ineligible',
  drafted: 'Drafted',
  awaiting_approval: 'Awaiting approval',
  approved: 'Approved',
  sent: 'Sent',
  replied: 'Replied',
  followed_up: 'Followed up',
  applied: 'Applied',
  closed: 'Closed',
};

const FLAG_STATE_LABEL: Record<string, string> = {
  true: 'On',
  false: 'Off',
};

export default function OutreachHomeClient() {
  const [rows, setRows] = useState<ProspectRow[]>([]);
  const [flag, setFlag] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let aborted = false;
    async function load() {
      try {
        const res = await fetch('/api/cockpit/outreach/prospects/');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          prospects: ProspectRow[];
          sendEnabled: string;
        };
        if (!aborted) {
          setRows(data.prospects ?? []);
          setFlag(data.sendEnabled ?? 'false');
        }
      } catch (err) {
        if (!aborted) setError(err instanceof Error ? err.message : 'Load error');
      } finally {
        if (!aborted) setLoading(false);
      }
    }
    load();
    return () => {
      aborted = true;
    };
  }, []);

  if (loading) return <p className="text-body-sm text-muted">Loading prospects</p>;
  if (error) return <p className="text-body-sm text-coral">Could not load prospects: {error}</p>;

  const awaiting = rows.filter((r) => r.stage === 'awaiting_approval').length;
  const drafted = rows.filter((r) => r.stage === 'drafted').length;

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-h2 text-ink">Outreach · Prospects</h1>
        <p className="text-body-sm text-muted">
          Panel outreach to SRA-regulated firms. Fed by leads.supply_gap handshakes; pauses on
          crm.coverage_changed.
        </p>
      </header>

      <section className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded border border-border bg-card p-4">
          <p className="text-caption text-muted">Awaiting owner approval</p>
          <p className="mt-1 text-h3 text-ink">{awaiting}</p>
        </div>
        <div className="rounded border border-border bg-card p-4">
          <p className="text-caption text-muted">Drafts (blocked or pending gate)</p>
          <p className="mt-1 text-h3 text-ink">{drafted}</p>
        </div>
        <div className="rounded border border-border bg-card p-4">
          <p className="text-caption text-muted">Live send feature flag</p>
          <p className="mt-1 text-h3 text-ink">
            {flag ? FLAG_STATE_LABEL[flag] ?? flag : 'Off'}
          </p>
          <p className="mt-1 text-caption text-muted">OUTREACH_SEND_ENABLED</p>
        </div>
      </section>

      <section className="rounded border border-border bg-card">
        <table className="w-full text-body-sm">
          <thead className="bg-paper-2 text-ink">
            <tr>
              <th className="px-3 py-2 text-left">Firm</th>
              <th className="px-3 py-2 text-left">Stage</th>
              <th className="px-3 py-2 text-left">Areas</th>
              <th className="px-3 py-2 text-right">Fit</th>
              <th className="px-3 py-2 text-left">Updated</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-border">
                <td className="px-3 py-2">
                  <Link
                    href={`/cockpit/outreach/prospects/${r.id}/`}
                    className="text-ink underline"
                  >
                    {r.firm_name}
                  </Link>
                  <span className="ml-2 text-caption text-muted">SRA {r.sra_number}</span>
                </td>
                <td className="px-3 py-2 text-muted">{STAGE_LABEL[r.stage] ?? r.stage}</td>
                <td className="px-3 py-2 text-muted">{r.postcode_areas.join(', ')}</td>
                <td className="px-3 py-2 text-right text-ink">{r.fit_score ?? '-'}</td>
                <td className="px-3 py-2 text-muted">
                  {new Date(r.updated_at).toLocaleString('en-GB', {
                    timeZone: 'Europe/London',
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-muted">
                  No prospects yet. Add rows in outreach_prospects and the graph picks them up.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
