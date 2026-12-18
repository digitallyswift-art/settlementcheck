/**
 * GSC Post-Change Window Metrics
 *
 * Shared helpers for the outcomes ledger and degradation watchdog so both measure
 * an SEO change against CLEAN post-change data instead of the trailing 28-day window
 * (which mixes pre-change and post-change days and dilutes any effect by up to 75%).
 *
 * Invariants:
 * - Only `GSC_LIVE_API` data is ever used for measurement. Archive fallbacks are never
 *   scored as outcomes (EBIAP / zero-fabrication).
 * - A query/page that is absent from GSC returns `null` (DATA_MISSING), never a default.
 * - Clicks and impressions are normalised to a 28-day equivalent so they are comparable
 *   with the Day 0 baseline, which is captured from a trailing 28-day pull.
 */

import { GoogleSearchConsoleClient, type GscQueryRow } from './gsc-client';
import type { SeoMetricSnapshot } from '../types';

/** GSC data is typically finalised 2-3 days after the fact. */
export const GSC_DATA_LAG_DAYS = 3;
/** Window length used by `pullLatestSearchData()` when capturing Day 0 baselines. */
export const BASELINE_WINDOW_DAYS = 28;

const DAY_MS = 24 * 60 * 60 * 1000;

function toIsoDate(d: Date): string {
  return d.toISOString().split('T')[0];
}

export function normaliseComparablePath(urlOrPath: string | undefined | null): string {
  if (!urlOrPath) return '/';
  let p = urlOrPath.trim();
  try {
    if (p.startsWith('http://') || p.startsWith('https://')) {
      p = new URL(p).pathname;
    }
  } catch {
    // keep raw path
  }
  p = p.split('?')[0].split('#')[0];
  if (!p.startsWith('/')) p = `/${p}`;
  if (!p.endsWith('/')) p = `${p}/`;
  return p.toLowerCase();
}

/**
 * Aggregates GSC rows for a query, preferring rows whose `page` matches the target URL.
 * Falls back to all rows for the query only when no row carries a page dimension.
 * Returns `null` when the query has no rows (absent from GSC), never a default snapshot.
 */
export function aggregateRowsForTarget(
  rows: GscQueryRow[],
  query: string,
  targetUrl?: string | null
): SeoMetricSnapshot | null {
  const q = query.toLowerCase().trim();
  const queryRows = rows.filter(r => r.query.toLowerCase().trim() === q);
  if (queryRows.length === 0) return null;

  let scoped = queryRows;
  if (targetUrl) {
    const target = normaliseComparablePath(targetUrl);
    const withPage = queryRows.filter(r => typeof r.page === 'string' && r.page.length > 0);
    if (withPage.length > 0) {
      scoped = withPage.filter(r => normaliseComparablePath(r.page) === target);
      if (scoped.length === 0) return null;
    }
  }

  const impressions = scoped.reduce((acc, r) => acc + (r.impressions || 0), 0);
  const clicks = scoped.reduce((acc, r) => acc + (r.clicks || 0), 0);
  if (impressions <= 0) return null;

  const weightedPos =
    scoped.reduce((acc, r) => acc + (r.position || 0) * (r.impressions || 0), 0) / impressions;

  return {
    position: Number(weightedPos.toFixed(2)),
    impressions: Math.round(impressions),
    clicks: Math.round(clicks),
    ctr: Number(((clicks / impressions) * 100).toFixed(2)),
  };
}

/** Scales clicks/impressions from a `windowDays` window to a 28-day equivalent. Rates are unchanged. */
export function scaleTo28DayEquivalent(snapshot: SeoMetricSnapshot, windowDays: number): SeoMetricSnapshot {
  if (windowDays <= 0 || windowDays === BASELINE_WINDOW_DAYS) return { ...snapshot };
  const factor = BASELINE_WINDOW_DAYS / windowDays;
  return {
    position: snapshot.position,
    impressions: Math.round(snapshot.impressions * factor),
    clicks: Math.round(snapshot.clicks * factor),
    ctr: snapshot.ctr,
  };
}

export interface PostChangeWindow {
  startDate: string;
  endDate: string;
  windowDays: number;
}

/**
 * Returns the clean post-change window for a checkpoint, or `null` if the window is not yet
 * complete (allowing for GSC data lag).
 *
 * - `checkpointDay` set: fixed window [appliedAt + 1, appliedAt + checkpointDay] (immutable checkpoint).
 * - `checkpointDay` omitted: rolling window of the last `rollingDays` complete days after the change.
 */
export function resolvePostChangeWindow(
  appliedAtIso: string,
  opts: { checkpointDay?: number; rollingDays?: number; now?: number }
): PostChangeWindow | null {
  const appliedMs = new Date(appliedAtIso).getTime();
  if (Number.isNaN(appliedMs)) return null;
  const now = opts.now ?? Date.now();
  const lastCompleteMs = now - GSC_DATA_LAG_DAYS * DAY_MS;
  const firstPostChangeMs = appliedMs + DAY_MS;

  if (opts.checkpointDay) {
    const endMs = appliedMs + opts.checkpointDay * DAY_MS;
    if (endMs > lastCompleteMs) return null;
    return {
      startDate: toIsoDate(new Date(firstPostChangeMs)),
      endDate: toIsoDate(new Date(endMs)),
      windowDays: opts.checkpointDay,
    };
  }

  const rollingDays = opts.rollingDays ?? 7;
  const startMs = Math.max(firstPostChangeMs, lastCompleteMs - (rollingDays - 1) * DAY_MS);
  const days = Math.floor((lastCompleteMs - startMs) / DAY_MS) + 1;
  if (days < rollingDays) return null;
  return {
    startDate: toIsoDate(new Date(startMs)),
    endDate: toIsoDate(new Date(lastCompleteMs)),
    windowDays: days,
  };
}

/**
 * Per-run cache of live GSC [query, page] pulls keyed by window, so N ledger entries sharing
 * a window cost one API call. Returns `null` when GSC is not configured or the call fails.
 */
export class GscWindowCache {
  private cache = new Map<string, GscQueryRow[] | null>();

  async getRows(window: PostChangeWindow): Promise<GscQueryRow[] | null> {
    const key = `${window.startDate}_${window.endDate}`;
    if (this.cache.has(key)) return this.cache.get(key)!;

    if (!GoogleSearchConsoleClient.isConfigured()) {
      console.warn('[GscWindowCache] GSC credentials not configured; post-change window metrics unavailable.');
      this.cache.set(key, null);
      return null;
    }

    try {
      const rows = await GoogleSearchConsoleClient.querySearchAnalytics({
        startDate: window.startDate,
        endDate: window.endDate,
        dimensions: ['query', 'page'],
        rowLimit: 2500,
      });
      this.cache.set(key, rows);
      return rows;
    } catch (err: any) {
      console.error(
        `[GscWindowCache] Live GSC pull failed for ${window.startDate}..${window.endDate}:`,
        err?.message || err
      );
      this.cache.set(key, null);
      return null;
    }
  }

  /** Convenience: 28-day-normalised snapshot for a query/target in a window, or `null`. */
  async getSnapshot(
    window: PostChangeWindow,
    query: string,
    targetUrl?: string | null
  ): Promise<{ snapshot: SeoMetricSnapshot | null; raw: SeoMetricSnapshot | null; unavailable: boolean }> {
    const rows = await this.getRows(window);
    if (!rows) return { snapshot: null, raw: null, unavailable: true };
    const raw = aggregateRowsForTarget(rows, query, targetUrl);
    return {
      snapshot: raw ? scaleTo28DayEquivalent(raw, window.windowDays) : null,
      raw,
      unavailable: false,
    };
  }
}
