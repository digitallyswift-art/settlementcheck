/**
 * Nightly cron — aggregates verified leads by source_url path and emits one
 * seo.page_commercial_value handshake per path for the day's window.
 *
 * Producer: Leads → SEO. Payload is counts only: path, verifiedLeadsCount,
 * windowStart, windowEnd. No lead id, email, name or postcode (PII hard rule,
 * inventory §9). Idempotent on
 * `seo.page_commercial_value:${path}:${windowEnd}`, so re-running the cron
 * on the same UK day collapses to one row per path.
 *
 * Window: UK-day aligned via londonDateKey, so a run at 02:00 UTC in BST sees
 * the UK day that just ended. Reads leads.source_url for OTP-verified leads
 * (email_verified=true) created in the window.
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { constantTimeEqual } from '@/lib/security/otp-tokens';
import { cleanEnv } from '@/lib/security/admin-auth';
import { emitHandshake } from '@/lib/cockpit/handshakes';
import { londonDateKey } from '@/lib/leads/london-time';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const PAGE_SIZE = 500;

export async function GET(req: NextRequest) {
  return handle(req);
}
export async function POST(req: NextRequest) {
  return handle(req);
}

/**
 * Normalise a source_url to a served path with trailing slash. Strips origin,
 * query, hash. Returns null when the value cannot be parsed to a path.
 */
function toPath(sourceUrl: string | null | undefined): string | null {
  if (!sourceUrl || typeof sourceUrl !== 'string') return null;
  const raw = sourceUrl.trim();
  if (raw.length === 0) return null;
  let pathname: string;
  try {
    // Absolute URL branch.
    const u = new URL(raw);
    pathname = u.pathname;
  } catch {
    // Relative path branch.
    pathname = raw.split('?')[0].split('#')[0];
    if (!pathname.startsWith('/')) pathname = '/' + pathname;
  }
  if (!pathname.endsWith('/')) pathname = pathname + '/';
  return pathname;
}

async function handle(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    const cronSecret = cleanEnv(process.env.CRON_SECRET);
    if (!cronSecret || !authHeader || !constantTimeEqual(authHeader, `Bearer ${cronSecret}`)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Valid cron authorization required.' },
        { status: 401 }
      );
    }

    const dryRun = req.nextUrl.searchParams.get('dryRun') === '1';

    // Window is the UK day that just ended, aligned via londonDateKey.
    const now = new Date();
    const endOfToday = new Date(now);
    endOfToday.setUTCHours(0, 0, 0, 0);
    const dayEnd = new Date(endOfToday.getTime() - 1); // one ms before UTC-midnight: last moment of yesterday UTC
    // The UK day boundary differs from UTC under BST; londonDateKey handles that.
    const windowEnd = londonDateKey(dayEnd);
    const windowStartDate = new Date(dayEnd);
    windowStartDate.setUTCDate(windowStartDate.getUTCDate() - 1);
    const windowStart = londonDateKey(windowStartDate);

    // Paged scan of verified leads with a source_url in the window.
    const byPath = new Map<string, number>();
    let scanned = 0;
    let cursorCreatedAt = `${windowStart}T00:00:00.000Z`;
    let cursorId = '00000000-0000-0000-0000-000000000000';
    const upperBound = `${windowEnd}T23:59:59.999Z`;

    for (;;) {
      const { data: rows, error } = await supabase
        .from('leads')
        .select('id, created_at, source_url')
        .eq('consent', true)
        .eq('email_verified', true)
        .gte('created_at', `${windowStart}T00:00:00.000Z`)
        .lte('created_at', upperBound)
        .or(`created_at.gt.${cursorCreatedAt},and(created_at.eq.${cursorCreatedAt},id.gt.${cursorId})`)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .limit(PAGE_SIZE);

      if (error) {
        // No silent fallback: surface the error rather than returning an empty report.
        console.error('seo.page_commercial_value: leads query failed:', error.message);
        return NextResponse.json(
          { success: false, error: `Leads query failed: ${error.message}`, scanned },
          { status: 500 }
        );
      }

      const leads = rows ?? [];
      if (leads.length === 0) break;

      for (const lead of leads) {
        scanned += 1;
        const path = toPath(lead.source_url as string | null);
        if (!path) continue;
        byPath.set(path, (byPath.get(path) ?? 0) + 1);
      }

      const last = leads[leads.length - 1];
      cursorCreatedAt = last.created_at;
      cursorId = last.id;
      if (leads.length < PAGE_SIZE) break;
    }

    const emitted: Array<{ path: string; verifiedLeadsCount: number; duplicate: boolean }> = [];
    const failures: Array<{ path: string; error: string }> = [];

    if (!dryRun) {
      for (const [path, verifiedLeadsCount] of byPath.entries()) {
        try {
          const result = await emitHandshake({
            kind: 'seo.page_commercial_value',
            payload: { path, verifiedLeadsCount, windowStart, windowEnd },
            idempotencyKey: `seo.page_commercial_value:${path}:${windowEnd}`,
          });
          if (result.ok && result.retired) continue;
          if (result.ok) {
            emitted.push({ path, verifiedLeadsCount, duplicate: result.duplicate });
          } else {
            failures.push({ path, error: result.error });
            console.warn('seo.page_commercial_value: validation failed:', path, result.error);
          }
        } catch (emitErr) {
          const msg = emitErr instanceof Error ? emitErr.message : 'unknown';
          failures.push({ path, error: msg });
          console.error('seo.page_commercial_value: emit failed:', path, msg);
        }
      }
    }

    const status = failures.length > 0 ? 500 : 200;
    return NextResponse.json(
      {
        success: failures.length === 0,
        report: {
          windowStart,
          windowEnd,
          scanned,
          paths: byPath.size,
          emitted: emitted.length,
          duplicates: emitted.filter((e) => e.duplicate).length,
          failed: failures.length,
          failures,
          dryRun,
          emittedPaths: emitted,
        },
      },
      { status }
    );
  } catch (err: any) {
    console.error('seo.page_commercial_value cron failed:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'unknown' },
      { status: 500 }
    );
  }
}
