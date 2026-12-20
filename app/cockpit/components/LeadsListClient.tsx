'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/firebase/auth-context';
import {
  CONSENT_SCOPE_LABELS,
  CRM_TABS,
  CRM_TAB_LABELS,
  DEFAULT_RECEIVED_RANGE,
  ESTIMATED_DEADLINE_NOTE,
  RECEIVED_RANGES,
  RECEIVED_RANGE_LABELS,
} from '@/lib/leads/crm-types';
import type {
  CrmTab,
  LeadListItem,
  LeadListRequest,
  LeadListResponseData,
  ReceivedRange,
} from '@/lib/leads/crm-types';
import { cockpitFetch, formatLondonDate, formatLondonDateTime, formatMoney } from './leads-api';
import { LeadStageBadge, NeedsActionList } from './LeadStageBadge';

const DEFAULT_TAB: CrmTab = 'needs_action';
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function parseTab(value: string | null): CrmTab {
  return CRM_TABS.find((t) => t === value) ?? DEFAULT_TAB;
}
function parseRange(value: string | null): ReceivedRange {
  return RECEIVED_RANGES.find((r) => r === value) ?? DEFAULT_RECEIVED_RANGE;
}
function parseDay(value: string | null): string {
  return value && DAY_PATTERN.test(value) ? value : '';
}
function parsePage(value: string | null): number {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

function deadlineText(item: LeadListItem): string {
  const d = item.estimatedDeadline;
  return d.estimatedAt ? formatLondonDate(d.estimatedAt) : 'None';
}

function DeadlineCell({ item }: { item: LeadListItem }) {
  const d = item.estimatedDeadline;
  if (!d.estimatedAt) {
    return <span>None</span>;
  }
  return (
    <span>
      {deadlineText(item)}
      <span className="block text-xs text-muted">{ESTIMATED_DEADLINE_NOTE}</span>
    </span>
  );
}

function NextActionCell({ item }: { item: LeadListItem }) {
  const { text, due } = item.nextAction;
  if (!text && !due) return <span className="text-muted">None set</span>;
  return (
    <span>
      {text ?? 'No text'}
      {due ? <span className="block text-xs text-muted">Due {due}</span> : null}
    </span>
  );
}

export default function LeadsListClient() {
  const { getIdToken } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const tab = parseTab(searchParams.get('tab'));
  const range = parseRange(searchParams.get('range'));
  const from = parseDay(searchParams.get('from'));
  const to = parseDay(searchParams.get('to'));
  const includeTest = searchParams.get('test') === '1';
  const page = parsePage(searchParams.get('page'));

  // The search term is local state only. It is never put in the web address.
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  const [data, setData] = useState<LeadListResponseData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const requestCounter = useRef(0);
  const lastFetchedQ = useRef('');

  const updateUrl = useCallback(
    (next: { tab?: CrmTab; range?: ReceivedRange; from?: string; to?: string; test?: boolean; page?: number }) => {
      const merged = {
        tab,
        range,
        from,
        to,
        test: includeTest,
        page,
        ...next,
      };
      const params = new URLSearchParams();
      params.set('tab', merged.tab);
      if (merged.range !== DEFAULT_RECEIVED_RANGE) params.set('range', merged.range);
      if (merged.range === 'custom') {
        if (merged.from) params.set('from', merged.from);
        if (merged.to) params.set('to', merged.to);
      }
      if (merged.test) params.set('test', '1');
      if (merged.page > 1) params.set('page', String(merged.page));
      const basePath = pathname ? (pathname.endsWith('/') ? pathname : `${pathname}/`) : '/cockpit/leads/';
      router.replace(`${basePath}?${params.toString()}`);
    },
    [tab, range, from, to, includeTest, page, router, pathname],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => setQ(searchInput.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const customIncomplete = range === 'custom' && (!from || !to);

  useEffect(() => {
    // A new search starts again at page 1 without firing a wasted request for the old page.
    if (q !== lastFetchedQ.current && page !== 1) {
      lastFetchedQ.current = q;
      updateUrl({ page: 1 });
      return;
    }
    lastFetchedQ.current = q;

    if (customIncomplete) {
      setData(null);
      setError(null);
      setIsLoading(false);
      return;
    }
    const id = ++requestCounter.current;
    setIsLoading(true);
    setError(null);
    const body: LeadListRequest = { tab, range, test: includeTest, page };
    if (range === 'custom') {
      body.from = from;
      body.to = to;
    }
    if (q) body.q = q;
    cockpitFetch<LeadListResponseData>(getIdToken, '/api/cockpit/leads/', { method: 'POST', body }).then((res) => {
      if (id !== requestCounter.current) return;
      if (res.success) {
        setData(res.data);
      } else {
        setData(null);
        setError(res.error);
      }
      setIsLoading(false);
    });
  }, [getIdToken, tab, range, from, to, includeTest, page, q, customIncomplete, updateUrl]);

  const items = data?.items ?? [];
  const currentPage = data?.page ?? page;
  const totalPages = Math.max(1, data?.totalPages ?? 1);
  const counts = data?.counts;

  const fieldClass =
    'min-h-11 rounded-md border border-rule-strong bg-card px-3 text-body-sm text-ink focus:outline-none focus:border-ink';
  const labelClass = 'block text-xs font-semibold text-ink-2 mb-1';

  const tabButtons = useMemo(
    () =>
      CRM_TABS.map((t) => {
        const active = t === tab;
        const count = counts ? counts[t] : null;
        return (
          <button
            key={t}
            type="button"
            aria-pressed={active}
            onClick={() => updateUrl({ tab: t, page: 1 })}
            className={`min-h-11 rounded-md px-3.5 text-body-sm font-semibold ${
              active ? 'bg-ink text-card' : 'bg-card border border-rule text-ink hover:bg-paper-2'
            }`}
          >
            {CRM_TAB_LABELS[t]}
            {count !== null ? <span className="ml-1.5 font-mono text-xs">{count}</span> : null}
          </button>
        );
      }),
    [tab, counts, updateUrl],
  );

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-serif text-2xl font-bold text-ink leading-h2">Leads</h1>
        <p className="text-body-sm text-muted mt-1">
          Leads that came in through the calculator, with those needing action first. Dates and days use UK time.
        </p>
      </header>

      <div role="group" aria-label="Lead tabs" className="flex flex-wrap gap-2">
        {tabButtons}
      </div>

      <section aria-label="Filters" className="rounded-lg border border-rule bg-card p-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="leads-search" className={labelClass}>
              Search by lead ID, first name or email
            </label>
            <input
              id="leads-search"
              type="search"
              autoComplete="off"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className={`${fieldClass} w-full`}
            />
          </div>
          <div>
            <label htmlFor="leads-range" className={labelClass}>
              Received
            </label>
            <select
              id="leads-range"
              value={range}
              onChange={(e) => updateUrl({ range: e.target.value as ReceivedRange, page: 1 })}
              className={`${fieldClass} w-full`}
            >
              {RECEIVED_RANGES.map((r) => (
                <option key={r} value={r}>
                  {RECEIVED_RANGE_LABELS[r]}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted mt-1">Days run midnight to midnight, UK time.</p>
          </div>
          <div className="flex items-end">
            <label htmlFor="leads-test" className="flex min-h-11 items-center gap-2 text-body-sm text-ink">
              <input
                id="leads-test"
                type="checkbox"
                checked={includeTest}
                onChange={(e) => updateUrl({ test: e.target.checked, page: 1 })}
                className="h-5 w-5"
              />
              Show test leads
            </label>
          </div>
        </div>

        {range === 'custom' ? (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="leads-from" className={labelClass}>
                Received from
              </label>
              <input
                id="leads-from"
                type="date"
                value={from}
                onChange={(e) => updateUrl({ from: e.target.value, page: 1 })}
                className={`${fieldClass} w-full`}
              />
            </div>
            <div>
              <label htmlFor="leads-to" className={labelClass}>
                Received to
              </label>
              <input
                id="leads-to"
                type="date"
                value={to}
                onChange={(e) => updateUrl({ to: e.target.value, page: 1 })}
                className={`${fieldClass} w-full`}
              />
            </div>
          </div>
        ) : null}
      </section>

      {customIncomplete ? (
        <p className="rounded-md bg-paper-2 p-4 text-body-sm text-ink" role="status">
          Choose both dates to see leads for a custom range.
        </p>
      ) : null}

      {error ? (
        <div role="alert" className="rounded-md bg-crimson-tint p-4 text-body-sm text-crimson">
          <p className="font-semibold">The lead list could not be loaded.</p>
          <p className="mt-1">{error}</p>
        </div>
      ) : null}

      {isLoading && !customIncomplete ? (
        <p role="status" className="text-body-sm text-muted">
          Loading leads
        </p>
      ) : null}

      {!isLoading && !error && !customIncomplete && items.length === 0 ? (
        <p className="rounded-md border border-rule bg-card p-6 text-center text-body text-ink">No leads here yet</p>
      ) : null}

      {!error && !customIncomplete && items.length > 0 ? (
        <>
          {/* Phone: cards */}
          <ul className="space-y-3 md:hidden">
            {items.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/cockpit/leads/${item.id}/`}
                  className="block rounded-lg border border-rule bg-card p-4 hover:bg-paper-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-ink">
                        {item.firstName || 'No name'} <span className="font-normal text-muted">{item.area}</span>
                      </p>
                      <p className="text-xs text-muted">Received {formatLondonDateTime(item.receivedAt)}</p>
                    </div>
                    <LeadStageBadge stage={item.stage} isTest={item.isTest} />
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-body-sm">
                    <div>
                      <dt className="text-xs text-muted">Offer</dt>
                      <dd className="text-ink">
                        {formatMoney(item.offerAmount)}
                        {item.verdict ? <span className="block text-xs text-muted">{item.verdict}</span> : null}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">Firm</dt>
                      <dd className="text-ink">{item.firmLabel ?? 'None'}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">Time in stage</dt>
                      <dd className="text-ink">{item.timeInStage.label}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">Estimated deadline</dt>
                      <dd className="text-ink">
                        <DeadlineCell item={item} />
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">Consent</dt>
                      <dd className="text-ink">{CONSENT_SCOPE_LABELS[item.consentScope]}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">Next action</dt>
                      <dd className="text-ink">
                        <NextActionCell item={item} />
                      </dd>
                    </div>
                  </dl>
                  {item.needsAction.length > 0 ? (
                    <div className="mt-3">
                      <NeedsActionList reasons={item.needsAction} />
                    </div>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>

          {/* Desktop: table */}
          <div className="hidden md:block overflow-x-auto rounded-lg border border-rule bg-card">
            <table className="w-full text-left text-body-sm">
              <caption className="sr-only">Leads</caption>
              <thead className="bg-paper-2 text-xs text-ink-2">
                <tr>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Received</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Lead</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Offer and verdict</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Stage and firm</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Time in stage</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Deadline and consent</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Next action</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="border-t border-rule align-top hover:bg-paper">
                    <td className="px-3 py-3 text-ink">
                      <Link
                        href={`/cockpit/leads/${item.id}/`}
                        className="inline-flex min-h-11 items-center font-semibold text-info underline"
                      >
                        {formatLondonDateTime(item.receivedAt)}
                      </Link>
                    </td>
                    <td className="px-3 py-3 text-ink">
                      {item.firstName || 'No name'}
                      <span className="block text-xs text-muted">{item.area}</span>
                    </td>
                    <td className="px-3 py-3 text-ink">
                      {formatMoney(item.offerAmount)}
                      {item.verdict ? <span className="block text-xs text-muted">{item.verdict}</span> : null}
                    </td>
                    <td className="px-3 py-3 text-ink">
                      <LeadStageBadge stage={item.stage} isTest={item.isTest} />
                      <span className="mt-1 block text-xs text-muted">{item.firmLabel ?? 'No firm'}</span>
                      {item.needsAction.length > 0 ? (
                        <div className="mt-2">
                          <NeedsActionList reasons={item.needsAction} />
                        </div>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 text-ink">{item.timeInStage.label}</td>
                    <td className="px-3 py-3 text-ink">
                      <DeadlineCell item={item} />
                      <span className="mt-1 block text-xs text-muted">{CONSENT_SCOPE_LABELS[item.consentScope]}</span>
                    </td>
                    <td className="px-3 py-3 text-ink">
                      <NextActionCell item={item} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <nav aria-label="Pages" className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={currentPage <= 1 || isLoading}
              onClick={() => updateUrl({ page: Math.max(1, currentPage - 1) })}
              className="min-h-11 rounded-md border border-rule-strong bg-card px-4 text-body-sm font-semibold text-ink disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-body-sm text-ink">
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages || isLoading}
              onClick={() => updateUrl({ page: currentPage + 1 })}
              className="min-h-11 rounded-md border border-rule-strong bg-card px-4 text-body-sm font-semibold text-ink disabled:opacity-50"
            >
              Next
            </button>
          </nav>
        </>
      ) : null}
    </div>
  );
}
