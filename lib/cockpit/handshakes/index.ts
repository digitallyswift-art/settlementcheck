/**
 * Cockpit Handshake Outbox — producer and consumer helpers.
 *
 *   emitHandshake({ kind, payload, idempotencyKey, producerJobId? })
 *     Validates the payload against its contract. On valid: inserts a
 *     row with status = 'pending'. On a duplicate idempotency_key: returns
 *     the existing row and reports `duplicate: true` (no error). On
 *     validation failure: inserts a row with status = 'failed' and the
 *     validation_error, then returns it so the producer can log the fault.
 *     No silent drop (engineering-standards §9).
 *
 *   claimHandshakes({ toSegment, kinds?, maxBatch })
 *     Atomically claims up to `maxBatch` pending handshakes addressed to
 *     `toSegment`, using FOR UPDATE SKIP LOCKED inside a Postgres RPC.
 *     Returns the claimed rows and the number that were clipped by the
 *     batch limit (visible back-pressure — inventory row U).
 *
 *   markHandshakeDone({ id, consumerJobId? }) / markHandshakeFailed({...})
 *     Terminal state transitions.
 *
 * Service-role only. Never call from a browser.
 */

import { supabase } from '@/lib/supabase';
import {
  HANDSHAKE_DIRECTIONS,
  type HandshakeKind,
  type HandshakePayloadByKind,
  isHandshakeRetired,
  validateHandshakePayload,
} from './contracts';
import type { SegmentId } from '@/lib/cockpit/segments/registry';

export type HandshakeStatus = 'pending' | 'accepted' | 'rejected' | 'done' | 'failed';

export interface HandshakeRow {
  id: string;
  kind: HandshakeKind;
  from_segment: SegmentId;
  to_segment: SegmentId;
  payload: Record<string, unknown>;
  idempotency_key: string;
  status: HandshakeStatus;
  reject_reason: string | null;
  producer_job_id: string | null;
  consumer_job_id: string | null;
  created_at: string;
  accepted_at: string | null;
  done_at: string | null;
  validation_error: string | null;
}

export interface EmitHandshakeInput<K extends HandshakeKind> {
  kind: K;
  payload: HandshakePayloadByKind[K] | Record<string, unknown>;
  idempotencyKey: string;
  producerJobId?: string;
}

export type EmitHandshakeResult =
  | { ok: true; row: HandshakeRow; duplicate: boolean; retired?: false }
  | { ok: true; row: null; duplicate: false; retired: true }
  | { ok: false; row: HandshakeRow; error: string };

export async function emitHandshake<K extends HandshakeKind>(
  input: EmitHandshakeInput<K>,
): Promise<EmitHandshakeResult> {
  const direction = HANDSHAKE_DIRECTIONS[input.kind];
  if (!direction) {
    throw new Error(`emitHandshake: unknown handshake kind "${input.kind}"`);
  }

  // One gate for every producer: a retired kind is never written.
  if (isHandshakeRetired(input.kind)) {
    return { ok: true, row: null, duplicate: false, retired: true };
  }

  // Idempotency: look up before insert. Cheaper than hitting the unique index.
  const { data: existing, error: lookupError } = await supabase
    .from('segment_handshakes')
    .select('*')
    .eq('idempotency_key', input.idempotencyKey)
    .maybeSingle();

  if (lookupError) {
    throw new Error(`emitHandshake lookup failed: ${lookupError.message}`);
  }
  if (existing) {
    return { ok: true, row: existing as HandshakeRow, duplicate: true };
  }

  const validation = validateHandshakePayload(input.kind, input.payload);

  const baseRow = {
    kind: input.kind,
    from_segment: direction.from,
    to_segment: direction.to,
    payload: input.payload as Record<string, unknown>,
    idempotency_key: input.idempotencyKey,
    producer_job_id: input.producerJobId ?? null,
  };

  if (!validation.ok) {
    // Persist the failure so no handshake is silently dropped.
    const { data, error } = await supabase
      .from('segment_handshakes')
      .insert({
        ...baseRow,
        status: 'failed',
        validation_error: validation.error,
      })
      .select('*')
      .single();
    if (error) {
      // The row could not even be persisted. Caller MUST log this.
      console.error('[handshake] failed to persist validation failure', {
        kind: input.kind,
        idempotencyKey: input.idempotencyKey,
        insertError: error.message,
        validationError: validation.error,
      });
      throw new Error(`emitHandshake could not persist failure: ${error.message}`);
    }
    return { ok: false, row: data as HandshakeRow, error: validation.error };
  }

  const { data, error } = await supabase
    .from('segment_handshakes')
    .insert({
      ...baseRow,
      status: 'pending',
    })
    .select('*')
    .single();

  if (error) {
    // Unique violation = racing producer wrote the same key between our lookup
    // and insert. Re-read and treat as duplicate.
    if (error.code === '23505') {
      const { data: dup, error: reReadErr } = await supabase
        .from('segment_handshakes')
        .select('*')
        .eq('idempotency_key', input.idempotencyKey)
        .single();
      if (reReadErr || !dup) {
        throw new Error(`emitHandshake race recovery failed: ${reReadErr?.message ?? 'no row'}`);
      }
      return { ok: true, row: dup as HandshakeRow, duplicate: true };
    }
    throw new Error(`emitHandshake insert failed: ${error.message}`);
  }

  return { ok: true, row: data as HandshakeRow, duplicate: false };
}

export interface ClaimHandshakesInput {
  toSegment: SegmentId;
  kinds?: HandshakeKind[];
  maxBatch: number;
}

export interface ClaimHandshakesResult {
  claimed: HandshakeRow[];
  /**
   * True when there were more pending than `maxBatch` could carry. Back-pressure
   * visibility (inventory row U). Consumers log a warning and schedule another
   * tick when this fires.
   */
  clipped: boolean;
}

/**
 * Claim up to `maxBatch` oldest pending handshakes for a consumer segment.
 *
 * Implementation: a Postgres RPC `claim_segment_handshakes(to_segment, kinds,
 * max_batch)` wraps `select ... for update skip locked` and atomically
 * transitions matched rows to `accepted`. The RPC is defined in Phase 1's
 * follow-up migration (not this one) — until then this function falls back to
 * a two-step read + update. That fallback path is NOT atomic and MUST only be
 * used until the RPC migration lands. When volume rises we move to the RPC.
 *
 * At current volume (4 leads, 0 firms) the read+update path is safe: there is
 * exactly one consumer per segment on cron ticks, no parallel workers.
 */
export async function claimHandshakes(
  input: ClaimHandshakesInput,
): Promise<ClaimHandshakesResult> {
  if (input.maxBatch <= 0) {
    throw new Error(`claimHandshakes: maxBatch must be > 0, got ${input.maxBatch}`);
  }

  // The same gate for consumers. Leftovers of a retired kind are closed by hand in the cockpit.
  const kinds = (input.kinds ?? (Object.keys(HANDSHAKE_DIRECTIONS) as HandshakeKind[])).filter(
    (kind) => !isHandshakeRetired(kind),
  );
  if (kinds.length === 0) return { claimed: [], clipped: false };

  // Oldest pending + 1 extra to detect clipping without a second query.
  const probeSize = input.maxBatch + 1;

  const { data: pending, error: readError } = await supabase
    .from('segment_handshakes')
    .select('*')
    .eq('to_segment', input.toSegment)
    .in('kind', kinds)
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(probeSize);
  if (readError) {
    throw new Error(`claimHandshakes read failed: ${readError.message}`);
  }
  const rows = (pending ?? []) as HandshakeRow[];
  if (rows.length === 0) {
    return { claimed: [], clipped: false };
  }

  const clipped = rows.length > input.maxBatch;
  const toClaim = rows.slice(0, input.maxBatch);
  const claimedIds = toClaim.map((r) => r.id);

  const nowIso = new Date().toISOString();
  const { data: updated, error: updateError } = await supabase
    .from('segment_handshakes')
    .update({ status: 'accepted', accepted_at: nowIso })
    .in('id', claimedIds)
    .eq('status', 'pending') // guard against a race where another consumer grabbed it
    .select('*');

  if (updateError) {
    throw new Error(`claimHandshakes update failed: ${updateError.message}`);
  }

  if (clipped) {
    console.warn('[handshake] claim clipped by maxBatch', {
      toSegment: input.toSegment,
      kinds: input.kinds ?? 'all',
      maxBatch: input.maxBatch,
      pendingAtRead: rows.length,
    });
  }

  return { claimed: (updated ?? []) as HandshakeRow[], clipped };
}

export interface MarkHandshakeDoneInput {
  id: string;
  consumerJobId?: string;
}

export async function markHandshakeDone(input: MarkHandshakeDoneInput): Promise<void> {
  const { error } = await supabase
    .from('segment_handshakes')
    .update({
      status: 'done',
      done_at: new Date().toISOString(),
      consumer_job_id: input.consumerJobId ?? null,
    })
    .eq('id', input.id);
  if (error) {
    throw new Error(`markHandshakeDone failed: ${error.message}`);
  }
}

export interface MarkHandshakeRejectedInput {
  id: string;
  reason: string;
  consumerJobId?: string;
}

export async function markHandshakeRejected(
  input: MarkHandshakeRejectedInput,
): Promise<void> {
  const { error } = await supabase
    .from('segment_handshakes')
    .update({
      status: 'rejected',
      reject_reason: input.reason,
      done_at: new Date().toISOString(),
      consumer_job_id: input.consumerJobId ?? null,
    })
    .eq('id', input.id);
  if (error) {
    throw new Error(`markHandshakeRejected failed: ${error.message}`);
  }
}

/** Matches what waits for a person: failed messages, and unfinished ones of a retired kind. */
function needsReviewFilter(): string {
  const retired = (Object.keys(HANDSHAKE_DIRECTIONS) as HandshakeKind[]).filter(isHandshakeRetired);
  if (retired.length === 0) return 'status.eq.failed';
  const kinds = retired.map((kind) => `"${kind}"`).join(',');
  return `status.eq.failed,and(status.in.(pending,accepted),kind.in.(${kinds}))`;
}

export async function listHandshakesNeedingReview(limit = 200): Promise<HandshakeRow[]> {
  const { data, error } = await supabase
    .from('segment_handshakes')
    .select('*')
    .or(needsReviewFilter())
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(`listHandshakesNeedingReview failed: ${error.message}`);
  return (data ?? []) as HandshakeRow[];
}

/**
 * Close the messages a person has reviewed and will not act on. Only the ids given, and only if they
 * still need review. The row and its validation_error stay as the record. Returns how many closed.
 */
export async function closeReviewedHandshakes(ids: string[], reason: string): Promise<number> {
  const { data, error } = await supabase
    .from('segment_handshakes')
    .update({
      status: 'rejected',
      reject_reason: `Closed after review: ${reason}`,
      done_at: new Date().toISOString(),
    })
    .in('id', ids)
    .or(needsReviewFilter())
    .select('id');
  if (error) throw new Error(`closeReviewedHandshakes failed: ${error.message}`);
  return (data ?? []).length;
}

/** Put a claimed handshake back in the queue after a temporary failure. */
export async function releaseHandshake(id: string): Promise<void> {
  const { error } = await supabase
    .from('segment_handshakes')
    .update({ status: 'pending', accepted_at: null })
    .eq('id', id)
    .eq('status', 'accepted');
  if (error) {
    throw new Error(`releaseHandshake failed: ${error.message}`);
  }
}

/**
 * Requeue handshakes a consumer claimed but never finished (crash or timeout).
 * Only for consumers that are safe to run twice on the same message.
 */
export async function requeueStaleHandshakes(input: {
  kind: HandshakeKind;
  olderThanMs: number;
}): Promise<void> {
  if (isHandshakeRetired(input.kind)) return;
  const { error } = await supabase
    .from('segment_handshakes')
    .update({ status: 'pending', accepted_at: null })
    .eq('kind', input.kind)
    .eq('status', 'accepted')
    .lt('accepted_at', new Date(Date.now() - input.olderThanMs).toISOString());
  if (error) {
    throw new Error(`requeueStaleHandshakes failed: ${error.message}`);
  }
}

/**
 * Read what a consumer run would pick up, without claiming anything: pending messages, plus claimed
 * ones old enough for `requeueStaleHandshakes` to put back. For dry runs.
 */
export async function peekHandshakes(input: {
  kind: HandshakeKind;
  staleAfterMs: number;
  limit: number;
}): Promise<HandshakeRow[]> {
  if (isHandshakeRetired(input.kind)) return [];
  const staleBefore = new Date(Date.now() - input.staleAfterMs).toISOString();
  const { data, error } = await supabase
    .from('segment_handshakes')
    .select('*')
    .eq('kind', input.kind)
    .or(`status.eq.pending,and(status.eq.accepted,accepted_at.lt."${staleBefore}")`)
    .order('created_at', { ascending: true })
    .limit(input.limit);
  if (error) throw new Error(`peekHandshakes failed: ${error.message}`);
  return (data ?? []) as HandshakeRow[];
}

/**
 * Per-kind pending-depth counts, powering the dashboard card at
 * /cockpit/system/handshakes/. Separate query so it can be polled cheaply.
 */
export interface PendingDepthByKind {
  kind: HandshakeKind;
  count: number;
  oldestPendingAt: string | null;
}

export async function pendingDepthByKind(): Promise<PendingDepthByKind[]> {
  const { data, error } = await supabase
    .from('segment_handshakes')
    .select('kind, created_at')
    .eq('status', 'pending')
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(`pendingDepthByKind failed: ${error.message}`);
  }

  const rows = (data ?? []) as Array<{ kind: HandshakeKind; created_at: string }>;
  const byKind = new Map<HandshakeKind, { count: number; oldest: string }>();
  for (const row of rows) {
    const existing = byKind.get(row.kind);
    if (!existing) {
      byKind.set(row.kind, { count: 1, oldest: row.created_at });
    } else {
      existing.count += 1;
    }
  }

  return Array.from(byKind.entries()).map(([kind, v]) => ({
    kind,
    count: v.count,
    oldestPendingAt: v.oldest,
  }));
}

/**
 * Counts cross-segment handshakes that failed validation (`status = 'failed'`).
 */
export async function countFailedHandshakes(): Promise<number> {
  const { count, error } = await supabase
    .from('segment_handshakes')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'failed');

  if (error) {
    throw new Error(`countFailedHandshakes failed: ${error.message}`);
  }
  return count ?? 0;
}

export { HANDSHAKE_DIRECTIONS, isHandshakeRetired } from './contracts';
export type { HandshakeKind } from './contracts';
