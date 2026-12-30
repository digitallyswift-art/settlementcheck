/**
 * GET /api/cockpit/map/
 *
 * Returns live pending-count per handshake kind, for the system map arrows.
 * Reads from the same segment_handshakes table /cockpit/system/handshakes/ uses.
 *
 * Admin-only (enforced by middleware.ts).
 */

import { NextRequest, NextResponse } from 'next/server';
import { verifyCockpitReader } from '@/lib/security/admin-auth';
import { pendingDepthByKind, type HandshakeKind } from '@/lib/cockpit/handshakes';
import { HANDSHAKE_DIRECTIONS, isHandshakeRetired } from '@/lib/cockpit/handshakes/contracts';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { error } = await verifyCockpitReader(req);
  if (error) return error;

  try {
    const depth = await pendingDepthByKind();
    const depthByKind = new Map(depth.map((d) => [d.kind, d]));
    const kinds = Object.keys(HANDSHAKE_DIRECTIONS) as HandshakeKind[];
    const arrows = kinds.map((kind) => ({
      kind,
      from: HANDSHAKE_DIRECTIONS[kind].from,
      to: HANDSHAKE_DIRECTIONS[kind].to,
      paused: isHandshakeRetired(kind),
      pending: depthByKind.get(kind)?.count ?? 0,
      oldestPendingAt: depthByKind.get(kind)?.oldestPendingAt ?? null,
    }));
    return NextResponse.json({
      arrows,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[cockpit/map] query error', err);
    return NextResponse.json({ arrows: [], generatedAt: new Date().toISOString() });
  }
}
