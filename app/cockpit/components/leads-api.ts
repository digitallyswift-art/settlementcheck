'use client';

import type { ApiResponse } from '@/lib/leads/crm-types';

type GetIdToken = () => Promise<string | null>;

/**
 * Calls a cockpit leads API with the admin ID token. Paths must end with a trailing slash.
 * Never put personal data or search terms in `path`; use the POST body.
 * A non-JSON or non-OK response becomes { success: false, error }.
 */
export async function cockpitFetch<T>(
  getIdToken: GetIdToken,
  path: string,
  init?: { method?: 'GET' | 'POST' | 'PATCH'; body?: unknown },
): Promise<ApiResponse<T>> {
  const method = init?.method ?? 'GET';
  try {
    const token = await getIdToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch(path, {
      method,
      headers,
      cache: 'no-store',
      body: method === 'POST' || method === 'PATCH' ? JSON.stringify(init?.body ?? {}) : undefined,
    });

    let json: unknown = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }
    const parsed = json as Partial<ApiResponse<T>> | null;

    if (res.status === 401) {
      return { success: false, error: 'Sign in again to see leads.' };
    }
    if (res.status === 403) {
      return { success: false, error: 'This account does not have access to leads.' };
    }
    if (parsed && typeof parsed === 'object' && 'success' in parsed) {
      if (parsed.success === false) {
        return {
          success: false,
          error: typeof parsed.error === 'string' && parsed.error ? parsed.error : `The request failed (HTTP ${res.status}).`,
          partial: parsed.partial,
        };
      }
      if (res.ok && parsed.success === true && 'data' in parsed) {
        return parsed as ApiResponse<T>;
      }
    }
    return { success: false, error: `The server sent an unexpected response (HTTP ${res.status}).` };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Unknown error';
    return { success: false, error: `We could not reach the server. ${reason}` };
  }
}

export function formatMoney(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return 'Not given';
  return `£${Math.round(value).toLocaleString('en-GB')}`;
}

export function formatLondonDateTime(iso: string | null | undefined): string {
  if (!iso) return 'Not recorded';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not recorded';
  return d.toLocaleString('en-GB', {
    timeZone: 'Europe/London',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatLondonDate(iso: string | null | undefined): string {
  if (!iso) return 'Not recorded';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    // A plain 'YYYY-MM-DD' day.
    return iso;
  }
  return d.toLocaleDateString('en-GB', {
    timeZone: 'Europe/London',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** 'YYYY-MM-DD' (a UK calendar day) to '20 Dec 2026'. Parsed as UTC noon so no zone shifts the day. */
export function formatDayKey(day: string | null | undefined): string {
  if (!day) return 'None';
  const d = new Date(`${day}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return day;
  return d.toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
}
