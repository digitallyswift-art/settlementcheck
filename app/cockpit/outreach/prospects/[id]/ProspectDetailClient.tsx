'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';

interface ProspectDetail {
  id: string;
  firm_name: string;
  sra_number: string;
  stage: string;
  postcode_areas: string[];
  practice_areas: string[];
  fit_score: number | null;
  fit_score_breakdown: Record<string, unknown> | null;
  contact_email: string | null;
  updated_at: string;
  demand_signals: Array<{
    postcodeArea: string;
    caseType?: string;
    count: number;
    windowStart: string;
    windowEnd: string;
  }>;
  draft: null | {
    id: string;
    subject: string;
    body: string;
    send_status: string;
    feature_flag_state: string | null;
    compliance_report: Record<string, unknown> | null;
    created_at: string;
  };
}

export default function ProspectDetailClient({ prospectId }: { prospectId: string }) {
  const [data, setData] = useState<ProspectDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actioning, setActioning] = useState(false);
  const [editedBody, setEditedBody] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/cockpit/outreach/prospects/${prospectId}/`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = (await res.json()) as ProspectDetail;
      setData(payload);
      setEditedBody(payload.draft?.body ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Load error');
    }
  }, [prospectId]);

  useEffect(() => {
    load();
  }, [load]);

  async function callAction(action: 'draft' | 'approve' | 'reject') {
    setActioning(true);
    try {
      const res = await fetch(`/api/cockpit/outreach/prospects/${prospectId}/actions/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, editedBody }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action error');
    } finally {
      setActioning(false);
    }
  }

  if (error) return <p className="text-body-sm text-coral">Error: {error}</p>;
  if (!data) return <p className="text-body-sm text-muted">Loading prospect</p>;

  const complianceBlock = (() => {
    const cr = data.draft?.compliance_report as
      | { status?: string; blockingReasons?: string[] }
      | null;
    if (!cr) return null;
    const reasons = Array.isArray(cr.blockingReasons) ? cr.blockingReasons : [];
    return { status: cr.status ?? 'unknown', reasons };
  })();

  return (
    <div className="space-y-6">
      <nav className="text-caption text-muted">
        <Link href="/cockpit/outreach/" className="underline">
          Outreach
        </Link>
        <span className="mx-1">/</span>
        {data.firm_name}
      </nav>

      <header className="space-y-1">
        <h1 className="text-h2 text-ink">{data.firm_name}</h1>
        <p className="text-caption text-muted">
          SRA {data.sra_number} · stage {data.stage} · fit {data.fit_score ?? '-'}
        </p>
      </header>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded border border-border bg-card p-4">
          <p className="text-caption text-muted">Coverage</p>
          <p className="mt-1 text-body-sm text-ink">{data.postcode_areas.join(', ') || '-'}</p>
          <p className="mt-3 text-caption text-muted">Practice areas</p>
          <p className="mt-1 text-body-sm text-ink">{data.practice_areas.join(', ') || '-'}</p>
          <p className="mt-3 text-caption text-muted">Contact email</p>
          <p className="mt-1 text-body-sm text-ink">{data.contact_email ?? '-'}</p>
        </div>
        <div className="rounded border border-border bg-card p-4">
          <p className="text-caption text-muted">Demand signals (leads.supply_gap)</p>
          {data.demand_signals.length === 0 ? (
            <p className="mt-1 text-body-sm text-muted">No open supply gaps in coverage areas.</p>
          ) : (
            <ul className="mt-1 space-y-1 text-body-sm text-ink">
              {data.demand_signals.map((s, idx) => (
                <li key={idx}>
                  {s.postcodeArea}: {s.count} unmatched ({s.caseType ?? 'any'})
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="rounded border border-border bg-card p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-h3 text-ink">Draft email</h2>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => callAction('draft')}
              disabled={actioning}
              className="rounded border border-border bg-paper px-3 py-1 text-caption text-ink"
            >
              Regenerate draft
            </button>
            <button
              type="button"
              onClick={() => callAction('approve')}
              disabled={actioning || complianceBlock?.status === 'BLOCK' || !data.draft}
              className="rounded bg-coral px-3 py-1 text-caption text-card"
            >
              Approve and send
            </button>
            <button
              type="button"
              onClick={() => callAction('reject')}
              disabled={actioning || !data.draft}
              className="rounded border border-coral px-3 py-1 text-caption text-coral-ink"
            >
              Reject
            </button>
          </div>
        </div>
        {complianceBlock && (
          <p
            className={`mt-2 text-caption ${
              complianceBlock.status === 'BLOCK' ? 'text-coral' : 'text-muted'
            }`}
          >
            Compliance gate: {complianceBlock.status}
            {complianceBlock.reasons.length > 0 && (
              <> · {complianceBlock.reasons.slice(0, 3).join('; ')}</>
            )}
          </p>
        )}
        {data.draft ? (
          <div className="mt-3 space-y-2">
            <p className="text-caption text-muted">Subject</p>
            <p className="text-body-sm text-ink">{data.draft.subject}</p>
            <p className="text-caption text-muted">Body (editable)</p>
            <textarea
              value={editedBody ?? ''}
              onChange={(e) => setEditedBody(e.target.value)}
              rows={14}
              className="w-full rounded border border-border bg-paper p-2 text-body-sm text-ink"
            />
            <p className="text-caption text-muted">
              Send status: {data.draft.send_status} · flag at last attempt:{' '}
              {data.draft.feature_flag_state ?? 'n/a'}
            </p>
          </div>
        ) : (
          <p className="mt-2 text-body-sm text-muted">
            No draft yet. Click Regenerate draft to run the graph through compliance_gate.
          </p>
        )}
      </section>
    </div>
  );
}
