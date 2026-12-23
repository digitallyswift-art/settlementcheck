import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { pendingDepthByKind, type HandshakeKind } from '@/lib/cockpit/handshakes';

/**
 * GET /api/cockpit/handshakes/
 *
 * Returns:
 *   - `pendingDepth`: per-kind pending count + oldest-pending timestamp.
 *   - `recent`: latest N handshake rows (default 50), optionally filtered by
 *     kind, status, from_segment or to_segment via query params.
 *
 * Admin-only (enforced by middleware.ts on /api/cockpit/**). No caching.
 */
export const dynamic = 'force-dynamic';

const RECENT_LIMIT_DEFAULT = 50;
const RECENT_LIMIT_MAX = 200;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const limitRaw = Number(searchParams.get('limit') ?? RECENT_LIMIT_DEFAULT);
  const limit = Number.isFinite(limitRaw)
    ? Math.min(Math.max(1, Math.floor(limitRaw)), RECENT_LIMIT_MAX)
    : RECENT_LIMIT_DEFAULT;

  const filters = {
    kind: searchParams.get('kind'),
    status: searchParams.get('status'),
    from: searchParams.get('from'),
    to: searchParams.get('to'),
  };

  let query = supabase
    .from('segment_handshakes')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (filters.kind) query = query.eq('kind', filters.kind);
  if (filters.status) query = query.eq('status', filters.status);
  if (filters.from) query = query.eq('from_segment', filters.from);
  if (filters.to) query = query.eq('to_segment', filters.to);

  try {
    const [recentResult, depth] = await Promise.all([
      query,
      pendingDepthByKind(),
    ]);

    if (recentResult.error) {
      console.error('[cockpit/handshakes] recent query failed', recentResult.error);
      return NextResponse.json(
        {
          error: 'HANDSHAKES_READ_FAILED',
          message: recentResult.error.message,
        },
        { status: 500 },
      );
    }

    return NextResponse.json(
      {
        pendingDepth: depth,
        recent: recentResult.data ?? [],
        filters,
        limit,
      },
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[cockpit/handshakes] handler threw', message);
    return NextResponse.json(
      { error: 'HANDSHAKES_HANDLER_ERROR', message },
      { status: 500 },
    );
  }
}

// Narrow the return-row type for callers that import it.
export interface HandshakesApiResponse {
  pendingDepth: Array<{ kind: HandshakeKind; count: number; oldestPendingAt: string | null }>;
  recent: Array<Record<string, unknown>>;
  filters: { kind: string | null; status: string | null; from: string | null; to: string | null };
  limit: number;
}
