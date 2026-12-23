'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/firebase/auth-context';
import type {
  ComplianceAlert,
  FirmMetricsRow,
  FirmsDirectoryResponseData,
} from '@/lib/crm/firm-metrics';
import { cockpitFetch, formatDayKey, formatLondonDate } from '@/app/cockpit/components/leads-api';

const cardClass = 'rounded-lg border border-rule bg-card p-4 sm:p-5';
const h2Class = 'font-serif text-lg font-bold text-ink leading-h3';
const inputClass =
  'min-h-11 w-full rounded-md border border-rule-strong bg-card px-3 text-body-sm text-ink focus:outline-none focus:border-ink';
const labelClass = 'block text-xs font-semibold text-ink-2 mb-1';
const primaryButton =
  'min-h-11 rounded-md bg-coral-btn px-4 text-body-sm font-semibold text-card hover:bg-coral-hover disabled:opacity-50';
const secondaryButton =
  'min-h-11 rounded-md border border-rule-strong bg-card px-4 text-body-sm font-semibold text-ink hover:bg-paper-2 disabled:opacity-50';

interface EditDraft {
  sraCheckedAt: string;
  piiExpiryDate: string;
  termsVersion: string;
  termsSignedAt: string;
}

function isoToDateInput(iso: string | null | undefined): string {
  if (!iso) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function statusPillClass(status: string): string {
  if (status === 'active') return 'bg-info-tint text-info border border-info/20';
  if (status === 'pending_verification') return 'bg-paper-2 text-ink border border-rule-strong';
  return 'bg-crimson-tint text-crimson border border-crimson/20';
}

function alertBadgeClass(alert: ComplianceAlert): string {
  if (alert.severity === 'expired') {
    return 'bg-crimson-tint text-crimson border border-crimson/20';
  }
  return 'bg-amber-tint text-coral-ink border border-coral/30';
}

export default function FirmsDirectoryClient() {
  const { getIdToken } = useAuth();
  const [data, setData] = useState<FirmsDirectoryResponseData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [editingFirmId, setEditingFirmId] = useState<string | null>(null);
  const [draft, setDraft] = useState<EditDraft>({
    sraCheckedAt: '',
    piiExpiryDate: '',
    termsVersion: '',
    termsSignedAt: '',
  });
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ firmId: string; kind: 'ok' | 'error'; text: string } | null>(null);

  const loadDirectory = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    const res = await cockpitFetch<FirmsDirectoryResponseData>(getIdToken, '/api/cockpit/firms/');
    if (res.success) {
      setData(res.data);
    } else {
      setLoadError(res.error);
    }
    setIsLoading(false);
  }, [getIdToken]);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  const startEditing = (firm: FirmMetricsRow) => {
    setEditingFirmId(firm.id);
    setFeedback(null);
    setDraft({
      sraCheckedAt: isoToDateInput(firm.compliance.sraCheckedAt),
      piiExpiryDate: isoToDateInput(firm.compliance.piiExpiryDate),
      termsVersion: firm.compliance.termsVersion ?? '',
      termsSignedAt: isoToDateInput(firm.compliance.termsSignedAt),
    });
  };

  const saveCompliance = async (firmId: string) => {
    if (savingId) return;
    setSavingId(firmId);
    setFeedback(null);
    const res = await cockpitFetch<{ id: string }>(
      getIdToken,
      `/api/cockpit/firms/${encodeURIComponent(firmId)}/compliance/`,
      {
        method: 'PATCH',
        body: {
          sraCheckedAt: draft.sraCheckedAt || null,
          piiExpiryDate: draft.piiExpiryDate || null,
          termsVersion: draft.termsVersion.trim() || null,
          termsSignedAt: draft.termsSignedAt || null,
        },
      },
    );
    setSavingId(null);
    if (res.success) {
      setEditingFirmId(null);
      setFeedback({ firmId, kind: 'ok', text: 'Compliance dates updated.' });
      await loadDirectory();
    } else {
      setFeedback({ firmId, kind: 'error', text: res.error });
    }
  };

  if (isLoading) {
    return (
      <p role="status" className="text-body-sm text-muted">
        Loading panel firms
      </p>
    );
  }

  if (loadError || !data) {
    return (
      <div className="space-y-3">
        <div role="alert" className="rounded-md bg-crimson-tint p-4 text-body-sm text-crimson">
          <p className="font-semibold">Panel firms could not be loaded.</p>
          <p className="mt-1">{loadError ?? 'No data came back.'}</p>
        </div>
        <button type="button" onClick={loadDirectory} className={secondaryButton}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-ink leading-h2">Panel firms</h1>
          <p className="mt-1 text-body-sm text-muted">
            Deterministic allocation metrics (excluding test leads) and 30-day compliance expiry tracking.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/cockpit/leads/" className={secondaryButton + ' inline-flex items-center'}>
            Back to leads
          </Link>
          <button type="button" onClick={loadDirectory} className={secondaryButton}>
            Refresh
          </button>
        </div>
      </div>

      {/* 30-day compliance alerts banner */}
      {data.alerts.length > 0 ? (
        <section className="rounded-lg border border-coral bg-amber-tint p-4 sm:p-5" aria-labelledby="compliance-alerts-heading">
          <h2 id="compliance-alerts-heading" className="font-serif text-lg font-bold text-ink">
            Compliance alerts (30-day window): {data.alerts.length}
          </h2>
          <p className="mt-1 text-body-sm text-ink-2">
            These active or pending firms have missing, overdue, or soon-to-expire compliance records.
          </p>
          <ul className="mt-3 space-y-2">
            {data.alerts.map((alert, idx) => (
              <li
                key={`${alert.firmId}-${alert.kind}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-card px-3 py-2 text-body-sm border border-rule"
              >
                <div>
                  <span className="font-semibold text-ink">{alert.firmName}</span>
                  <span className="text-ink-2">: {alert.item}</span>
                  {alert.dueDate ? (
                    <span className="ml-2 text-xs text-muted">({formatDayKey(alert.dueDate)})</span>
                  ) : null}
                </div>
                <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${alertBadgeClass(alert)}`}>
                  {alert.severity === 'expired' ? 'Action required' : 'Due within 30 days'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <section className={cardClass}>
          <p className="text-body-sm text-ink-2">No compliance expiry alerts in the next 30 days.</p>
        </section>
      )}

      {/* Firms list */}
      {data.firms.length === 0 ? (
        <section className={cardClass}>
          <h2 className={h2Class}>Directory</h2>
          <p className="mt-2 text-body-sm text-muted">No panel firms recorded yet.</p>
        </section>
      ) : (
        <div className="space-y-4">
          {data.firms.map((firm) => {
            const isEditing = editingFirmId === firm.id;
            const firmFeedback = feedback?.firmId === firm.id ? feedback : null;
            return (
              <section key={firm.id} className={cardClass} aria-labelledby={`firm-${firm.id}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 id={`firm-${firm.id}`} className={h2Class}>
                        {firm.firmName}
                      </h2>
                      <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusPillClass(firm.status)}`}>
                        {firm.status.replace(/_/g, ' ')}
                      </span>
                      <span className="inline-block rounded-full bg-paper-2 px-2.5 py-0.5 text-xs font-semibold text-ink">
                        SRA {firm.sraNumber}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      {firm.contactName} ({firm.email}) | {firm.officePostcode}
                      {firm.officeRegion ? `, ${firm.officeRegion}` : ''} | Tier: {firm.tier}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => (isEditing ? setEditingFirmId(null) : startEditing(firm))}
                    className={secondaryButton}
                  >
                    {isEditing ? 'Close editor' : 'Edit compliance'}
                  </button>
                </div>

                {/* Deterministic allocation metrics */}
                <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <div className="rounded-md bg-paper p-3">
                    <dt className="text-xs text-muted">Leads sent</dt>
                    <dd className="mt-0.5 text-lg font-bold text-ink">{firm.metrics.leadsSent}</dd>
                  </div>
                  <div className="rounded-md bg-paper p-3">
                    <dt className="text-xs text-muted">Accepted</dt>
                    <dd className="mt-0.5 text-lg font-bold text-ink">{firm.metrics.accepted}</dd>
                  </div>
                  <div className="rounded-md bg-paper p-3">
                    <dt className="text-xs text-muted">Declined</dt>
                    <dd className="mt-0.5 text-lg font-bold text-ink">{firm.metrics.declined}</dd>
                  </div>
                  <div className="rounded-md bg-paper p-3">
                    <dt className="text-xs text-muted">Expired</dt>
                    <dd className="mt-0.5 text-lg font-bold text-ink">{firm.metrics.expired}</dd>
                  </div>
                  <div className="rounded-md bg-paper p-3 col-span-2 sm:col-span-1">
                    <dt className="text-xs text-muted">Median accept time</dt>
                    <dd className="mt-0.5 text-body-sm font-semibold text-ink">
                      {firm.metrics.medianAcceptLabel}
                    </dd>
                  </div>
                </dl>

                {/* Decline reason breakdown */}
                {firm.metrics.declineReasons.length > 0 ? (
                  <div className="mt-3">
                    <h3 className="text-xs font-semibold text-ink-2">Decline reasons</h3>
                    <ul className="mt-1 flex flex-wrap gap-2">
                      {firm.metrics.declineReasons.map((r) => (
                        <li
                          key={r.reason}
                          className="rounded-md border border-rule bg-paper px-2.5 py-1 text-xs text-ink"
                        >
                          {r.reason}: <span className="font-semibold">{r.count}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {/* Compliance summary */}
                <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-rule pt-4 sm:grid-cols-4">
                  <div>
                    <dt className="text-xs text-muted">SRA check date</dt>
                    <dd className="text-body-sm text-ink">{formatLondonDate(firm.compliance.sraCheckedAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Indemnity insurance expiry</dt>
                    <dd className="text-body-sm text-ink">
                      {firm.compliance.piiExpiryDate ? formatDayKey(firm.compliance.piiExpiryDate) : 'Not recorded'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Terms version</dt>
                    <dd className="text-body-sm text-ink">{firm.compliance.termsVersion ?? 'Not recorded'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Terms signed date</dt>
                    <dd className="text-body-sm text-ink">{formatLondonDate(firm.compliance.termsSignedAt)}</dd>
                  </div>
                </dl>

                {/* Per-firm alerts */}
                {firm.alerts.length > 0 ? (
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {firm.alerts.map((alert, idx) => (
                      <li
                        key={`${alert.kind}-${idx}`}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold ${alertBadgeClass(alert)}`}
                      >
                        {alert.item}
                        {alert.dueDate ? ` (${formatDayKey(alert.dueDate)})` : ''}
                      </li>
                    ))}
                  </ul>
                ) : null}

                {firmFeedback ? (
                  <p
                    role={firmFeedback.kind === 'error' ? 'alert' : 'status'}
                    className={`mt-3 rounded-md p-3 text-body-sm ${
                      firmFeedback.kind === 'error'
                        ? 'bg-crimson-tint text-crimson'
                        : 'bg-info-tint text-info'
                    }`}
                  >
                    {firmFeedback.text}
                  </p>
                ) : null}

                {/* Inline compliance editor */}
                {isEditing ? (
                  <form
                    className="mt-4 rounded-md border border-rule-strong bg-paper p-4 space-y-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      saveCompliance(firm.id);
                    }}
                  >
                    <h3 className="text-body-sm font-semibold text-ink">Update compliance record</h3>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <label htmlFor={`sra-${firm.id}`} className={labelClass}>
                          SRA check date
                        </label>
                        <input
                          id={`sra-${firm.id}`}
                          type="date"
                          value={draft.sraCheckedAt}
                          onChange={(e) => setDraft((prev) => ({ ...prev, sraCheckedAt: e.target.value }))}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label htmlFor={`pii-${firm.id}`} className={labelClass}>
                          Indemnity insurance expiry
                        </label>
                        <input
                          id={`pii-${firm.id}`}
                          type="date"
                          value={draft.piiExpiryDate}
                          onChange={(e) => setDraft((prev) => ({ ...prev, piiExpiryDate: e.target.value }))}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label htmlFor={`terms-ver-${firm.id}`} className={labelClass}>
                          Terms version (incl. fee-shield)
                        </label>
                        <input
                          id={`terms-ver-${firm.id}`}
                          type="text"
                          maxLength={60}
                          placeholder="e.g. v2026.1-fee-shield"
                          value={draft.termsVersion}
                          onChange={(e) => setDraft((prev) => ({ ...prev, termsVersion: e.target.value }))}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label htmlFor={`terms-date-${firm.id}`} className={labelClass}>
                          Terms signed date
                        </label>
                        <input
                          id={`terms-date-${firm.id}`}
                          type="date"
                          value={draft.termsSignedAt}
                          onChange={(e) => setDraft((prev) => ({ ...prev, termsSignedAt: e.target.value }))}
                          className={inputClass}
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="submit" disabled={savingId === firm.id} className={primaryButton}>
                        {savingId === firm.id ? 'Saving' : 'Save compliance record'}
                      </button>
                      <button
                        type="button"
                        disabled={savingId === firm.id}
                        onClick={() => setEditingFirmId(null)}
                        className={secondaryButton}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : null}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
