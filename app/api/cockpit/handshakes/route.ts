import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import {
  closeReviewedHandshakes,
  isHandshakeRetired,
  listHandshakesNeedingReview,
  pendingDepthByKind,
  type HandshakeKind,
  type HandshakeRow,
} from '@/lib/cockpit/handshakes';
import { verifyAdminRequest, verifyCockpitReader } from '@/lib/security/admin-auth';

/**
 * GET /api/cockpit/handshakes/
 *
 * Returns:
 *   - `pendingDepth`: per-kind pending count + oldest-pending timestamp.
 *   - `recent`: latest N handshake rows (default 50), optionally filtered by
 *     kind, status, from_segment or to_segment via query params.
 *
 * Admins and viewers. Viewers get no payload or idempotency key, because both can carry an enquiry
 * id. No caching.
 *
 * POST /api/cockpit/handshakes/ { ids, reason }
 *   Admin only. Closes the listed messages after review.
 */
export const dynamic = 'force-dynamic';

const RECENT_LIMIT_DEFAULT = 50;
const RECENT_LIMIT_MAX = 200;

/** What a viewer may see: which message, when and how it ended. Reasons are free text, so they go. */
function forViewer({ id, kind, from_segment, to_segment, status, created_at, accepted_at, done_at }: HandshakeRow) {
  return {
    id, kind, from_segment, to_segment, status, created_at, accepted_at, done_at,
    payload: null,
    reject_reason: null,
    validation_error: status === 'failed' ? 'Did not pass its check' : null,
  };
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  const { error: authError, role } = await verifyCockpitReader(request);
  if (authError) return authError;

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
    const [recentResult, depth, review] = await Promise.all([
      query,
      pendingDepthByKind(),
      listHandshakesNeedingReview(),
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

    const rows = (recentResult.data ?? []) as HandshakeRow[];
    const show = (list: HandshakeRow[]) => (role === 'admin' ? list : list.map(forViewer));
    return NextResponse.json(
      {
        pendingDepth: depth.map((d) => ({ ...d, retired: isHandshakeRetired(d.kind) })),
        needsReview: show(review),
        recent: show(rows),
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

export async function POST(request: NextRequest) {
  const authError = await verifyAdminRequest(request);
  if (authError) return authError;

  const body = await request.json().catch(() => null);
  const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
  if (reason.length < 5 || reason.length > 200) {
    return NextResponse.json(
      { error: 'REASON_REQUIRED', message: 'Give a reason between 5 and 200 characters.' },
      { status: 400 },
    );
  }

  const ids: unknown = body?.ids;
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 200 || !ids.every((id) => typeof id === 'string' && UUID.test(id))) {
    return NextResponse.json({ error: 'IDS_REQUIRED', message: 'Choose which messages to close.' }, { status: 400 });
  }

  try {
    const closed = await closeReviewedHandshakes(ids, reason);
    return NextResponse.json({ closed });
  } catch (err) {
    console.error('[cockpit/handshakes] close failed', err instanceof Error ? err.message : err);
    return NextResponse.json(
      { error: 'HANDSHAKES_CLOSE_FAILED', message: 'We could not close those messages. Please try again.' },
      { status: 500 },
    );
  }
}

// Narrow the return-row type for callers that import it.
export interface HandshakesApiResponse {
  pendingDepth: Array<{ kind: HandshakeKind; count: number; oldestPendingAt: string | null }>;
  needsReview: Array<Record<string, unknown>>;
  recent: Array<Record<string, unknown>>;
  filters: { kind: string | null; status: string | null; from: string | null; to: string | null };
  limit: number;
}
