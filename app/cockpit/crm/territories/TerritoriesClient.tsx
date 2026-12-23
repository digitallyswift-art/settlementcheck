'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/firebase/auth-context';
import type {
  FirmMetricsRow,
  FirmsDirectoryResponseData,
} from '@/lib/crm/firm-metrics';
import { cockpitFetch } from '@/app/cockpit/components/leads-api';

const cardClass = 'rounded-lg border border-rule bg-card p-4 sm:p-5';
const primaryButton =
  'min-h-11 rounded-md bg-coral-btn px-4 text-body-sm font-semibold text-card hover:bg-coral-hover disabled:opacity-50';
const secondaryButton =
  'min-h-11 rounded-md border border-rule-strong bg-card px-4 text-body-sm font-semibold text-ink hover:bg-paper-2 disabled:opacity-50';
const inputClass =
  'min-h-11 w-full rounded-md border border-rule-strong bg-card px-3 text-body-sm text-ink focus:outline-none focus:border-ink';

interface TerritoryDraft {
  radius: string;
  codes: string;
}

export default function TerritoriesClient() {
  const { getIdToken } = useAuth();
  const [firms, setFirms] = useState<FirmMetricsRow[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<TerritoryDraft>({ radius: '', codes: '' });
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ firmId: string; kind: 'ok' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    const res = await cockpitFetch<FirmsDirectoryResponseData>(getIdToken, '/api/cockpit/firms/');
    if (res.success) {
      setFirms(res.data.firms);
    } else {
      setLoadError(res.error);
    }
    setIsLoading(false);
  }, [getIdToken]);

  useEffect(() => {
    load();
  }, [load]);

  const startEdit = (f: FirmMetricsRow) => {
    setEditing(f.id);
    setFeedback(null);
    setDraft({
      radius: f.coverageRadiusMiles != null ? String(f.coverageRadiusMiles) : '',
      codes: f.exclusiveOutwardCodes.join(', '),
    });
  };

  const save = async (firmId: string) => {
    if (savingId) return;
    setSavingId(firmId);
    setFeedback(null);
    const radius = draft.radius.trim();
    const radiusValue = radius === '' ? null : Number(radius);
    const codes = draft.codes
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    const res = await cockpitFetch<{ id: string }>(
      getIdToken,
      `/api/cockpit/firms/${encodeURIComponent(firmId)}/territory/`,
      {
        method: 'PATCH',
        body: {
          coverageRadiusMiles: radiusValue,
          exclusiveOutwardCodes: codes.length === 0 ? null : codes,
        },
      },
    );
    setSavingId(null);
    if (res.success) {
      setEditing(null);
      setFeedback({ firmId, kind: 'ok', text: 'Coverage updated. Outreach segment notified.' });
      await load();
    } else {
      setFeedback({ firmId, kind: 'error', text: res.error });
    }
  };

  const summary = useMemo(() => {
    const byArea = new Map<string, number>();
    for (const f of firms) {
      if (f.status !== 'active') continue;
      for (const code of f.exclusiveOutwardCodes) {
        byArea.set(code, (byArea.get(code) ?? 0) + 1);
      }
    }
    return Array.from(byArea.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([area, count]) => ({ area, count }));
  }, [firms]);

  if (isLoading) return <p role="status" className="text-body-sm text-muted">Loading territories</p>;

  if (loadError) {
    return (
      <div className="space-y-3">
        <div role="alert" className="rounded-md bg-crimson-tint p-4 text-body-sm text-crimson">
          Territories could not be loaded: {loadError}
        </div>
        <button type="button" onClick={load} className={secondaryButton}>Try again</button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-ink leading-h2">Territories</h1>
          <p className="mt-1 text-body-sm text-muted">
            Edit each firm&apos;s coverage radius and exclusive postcode areas. Saves emit crm.coverage_changed to Outreach.
          </p>
        </div>
        <Link href="/cockpit/crm/" className={secondaryButton + ' inline-flex items-center'}>
          Back to firms
        </Link>
      </div>

      <section className={cardClass} aria-labelledby="coverage-summary-heading">
        <h2 id="coverage-summary-heading" className="font-serif text-lg font-bold text-ink">
          Active coverage summary
        </h2>
        {summary.length === 0 ? (
          <p className="mt-2 text-body-sm text-muted">No active firms hold exclusive outward codes.</p>
        ) : (
          <ul className="mt-3 flex flex-wrap gap-2">
            {summary.map((s) => (
              <li key={s.area} className="rounded-md border border-rule bg-paper px-2.5 py-1 text-xs text-ink">
                {s.area}: <span className="font-semibold">{s.count}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="space-y-4">
        {firms.map((f) => {
          const isEdit = editing === f.id;
          const fb = feedback?.firmId === f.id ? feedback : null;
          return (
            <section key={f.id} className={cardClass}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-serif text-lg font-bold text-ink">{f.firmName}</h3>
                  <p className="text-xs text-muted">
                    Office postcode {f.officePostcode}{f.officeRegion ? `, ${f.officeRegion}` : ''} | Status: {f.status}
                  </p>
                </div>
                <button type="button" onClick={() => (isEdit ? setEditing(null) : startEdit(f))} className={secondaryButton}>
                  {isEdit ? 'Close' : 'Edit coverage'}
                </button>
              </div>
              <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted">Coverage radius (miles)</dt>
                  <dd className="text-body-sm text-ink">
                    {f.coverageRadiusMiles != null ? f.coverageRadiusMiles : 'Not set (defaults to 25)'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Exclusive outward codes</dt>
                  <dd className="text-body-sm text-ink">
                    {f.exclusiveOutwardCodes.length > 0 ? f.exclusiveOutwardCodes.join(', ') : 'None'}
                  </dd>
                </div>
              </dl>
              {fb ? (
                <p
                  role={fb.kind === 'error' ? 'alert' : 'status'}
                  className={`mt-3 rounded-md p-3 text-body-sm ${fb.kind === 'error' ? 'bg-crimson-tint text-crimson' : 'bg-info-tint text-info'}`}
                >
                  {fb.text}
                </p>
              ) : null}
              {isEdit ? (
                <form
                  className="mt-4 rounded-md border border-rule-strong bg-paper p-4 space-y-3"
                  onSubmit={(e) => { e.preventDefault(); save(f.id); }}
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor={`radius-${f.id}`} className="block text-xs font-semibold text-ink-2 mb-1">
                        Coverage radius (miles)
                      </label>
                      <input
                        id={`radius-${f.id}`}
                        type="number"
                        min={0}
                        max={500}
                        value={draft.radius}
                        onChange={(e) => setDraft((p) => ({ ...p, radius: e.target.value }))}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor={`codes-${f.id}`} className="block text-xs font-semibold text-ink-2 mb-1">
                        Exclusive outward codes (comma separated)
                      </label>
                      <input
                        id={`codes-${f.id}`}
                        type="text"
                        placeholder="SW1, M1, B2"
                        value={draft.codes}
                        onChange={(e) => setDraft((p) => ({ ...p, codes: e.target.value }))}
                        className={inputClass}
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="submit" disabled={savingId === f.id} className={primaryButton}>
                      {savingId === f.id ? 'Saving' : 'Save coverage'}
                    </button>
                    <button type="button" disabled={savingId === f.id} onClick={() => setEditing(null)} className={secondaryButton}>
                      Cancel
                    </button>
                  </div>
                </form>
              ) : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}
