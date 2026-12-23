'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/firebase/auth-context';
import type {
  FirmMetricsRow,
  FirmsDirectoryResponseData,
} from '@/lib/crm/firm-metrics';
import { cockpitFetch, formatDayKey, formatLondonDate } from '@/app/cockpit/components/leads-api';

const cardClass = 'rounded-lg border border-rule bg-card p-4 sm:p-5';
const h2Class = 'font-serif text-lg font-bold text-ink leading-h3';
const secondaryButton =
  'min-h-11 rounded-md border border-rule-strong bg-card px-4 text-body-sm font-semibold text-ink hover:bg-paper-2 disabled:opacity-50';

function statusPillClass(status: string): string {
  if (status === 'active') return 'bg-info-tint text-info border border-info/20';
  if (status === 'pending_verification') return 'bg-paper-2 text-ink border border-rule-strong';
  return 'bg-crimson-tint text-crimson border border-crimson/20';
}

export default function FirmDetailClient({ firmId }: { firmId: string }) {
  const { getIdToken } = useAuth();
  const [firm, setFirm] = useState<FirmMetricsRow | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    const res = await cockpitFetch<FirmsDirectoryResponseData>(getIdToken, '/api/cockpit/firms/');
    if (res.success) {
      const found = res.data.firms.find((f) => f.id === firmId) ?? null;
      setFirm(found);
      if (!found) setLoadError('This firm is not on the panel directory.');
    } else {
      setLoadError(res.error);
    }
    setIsLoading(false);
  }, [getIdToken, firmId]);

  useEffect(() => {
    load();
  }, [load]);

  if (isLoading) {
    return <p role="status" className="text-body-sm text-muted">Loading firm</p>;
  }

  if (loadError || !firm) {
    return (
      <div className="space-y-3">
        <div role="alert" className="rounded-md bg-crimson-tint p-4 text-body-sm text-crimson">
          <p className="font-semibold">Firm detail could not be loaded.</p>
          <p className="mt-1">{loadError ?? 'Not found.'}</p>
        </div>
        <Link href="/cockpit/crm/" className={secondaryButton + ' inline-flex items-center'}>
          Back to firms
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/cockpit/crm/" className="text-body-sm text-ink-2 underline">
            Back to firms
          </Link>
          <h1 className="mt-1 font-serif text-2xl font-bold text-ink leading-h2">
            {firm.firmName}
          </h1>
          <p className="mt-1 text-xs text-muted">
            <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusPillClass(firm.status)}`}>
              {firm.status.replace(/_/g, ' ')}
            </span>
            {' '}SRA {firm.sraNumber} | {firm.contactName} ({firm.email}) | {firm.officePostcode}
            {firm.officeRegion ? `, ${firm.officeRegion}` : ''}
          </p>
        </div>
      </div>

      <section className={cardClass}>
        <h2 className={h2Class}>Deterministic allocation metrics</h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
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
            <dd className="mt-0.5 text-body-sm font-semibold text-ink">{firm.metrics.medianAcceptLabel}</dd>
          </div>
        </dl>
        {firm.metrics.declineReasons.length > 0 ? (
          <div className="mt-3">
            <h3 className="text-xs font-semibold text-ink-2">Decline reasons</h3>
            <ul className="mt-1 flex flex-wrap gap-2">
              {firm.metrics.declineReasons.map((r) => (
                <li key={r.reason} className="rounded-md border border-rule bg-paper px-2.5 py-1 text-xs text-ink">
                  {r.reason}: <span className="font-semibold">{r.count}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <section className={cardClass}>
        <h2 className={h2Class}>Compliance record</h2>
        <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
        {firm.alerts.length > 0 ? (
          <ul className="mt-3 space-y-1 text-body-sm text-crimson">
            {firm.alerts.map((a, i) => (
              <li key={`${a.kind}-${i}`}>{a.item}{a.dueDate ? ` (${formatDayKey(a.dueDate)})` : ''}</li>
            ))}
          </ul>
        ) : null}
        <p className="mt-3 text-xs text-muted">
          Edit compliance dates from the directory on the main CRM page.
        </p>
      </section>
    </div>
  );
}
