/**
 * Content consumer: seo.gap_topic -> make sure the missing topic is in seo_topic_queue.
 *
 * The SEO graph normally queues the topic itself, with full scoring, and then sends the message.
 * So the usual job here is to confirm the topic is queued. If that first write failed, this adds it.
 *
 * Safe to repeat: it only ever inserts, and an existing row for the slug is never changed. A
 * database error puts the message back in the queue and is reported, and messages left mid-run by a
 * crash are picked up again. Only a decision about the topic itself rejects a message.
 *
 * No language model calls. The payload holds a search query and counts, never personal data.
 * Service-role only. Never call from a browser.
 */

import {
  claimHandshakes,
  markHandshakeDone,
  markHandshakeRejected,
  peekHandshakes,
  releaseHandshake,
  requeueStaleHandshakes,
  type HandshakeRow,
} from '@/lib/cockpit/handshakes';
import { validateHandshakePayload, type SeoGapTopicPayload } from '@/lib/cockpit/handshakes/contracts';
import { supabase } from '@/lib/supabase';
import { estimateLeadValueScore, slugifyTopicQuery } from '../services/topic-gap-discovery';
import { buildSiteTopicIndex } from '../tools/live-page-reader';
import { checkTopicDuplicate } from '../tools/topic-dedupe-checker';
import type { SeoTopicQueueRecord, SiteTopicIndexEntry } from '../types';

const DEFAULT_MAX_BATCH = 20;
const STALE_AFTER_MS = 15 * 60 * 1000;
const WAITING_OR_ACTIVE = ['QUEUED', 'IN_PROGRESS', 'AWAITING_SIGN_OFF'];

export interface ConsumeGapTopicsOptions {
  maxBatch?: number;
  /** Report what would happen. Claims nothing and writes nothing. */
  dryRun?: boolean;
}

export type GapTopicOutcome = 'enqueued' | 'already_queued' | 'rejected';

export interface ConsumeGapTopicsResult {
  dryRun: boolean;
  claimed: number;
  enqueued: number;
  alreadyQueued: number;
  rejected: number;
  clipped: boolean;
  errors: string[];
  details: Array<{ handshakeId: string; slug: string | null; outcome: GapTopicOutcome; reason: string }>;
}

interface Decision {
  outcome: GapTopicOutcome;
  slug: string | null;
  reason: string;
  record?: SeoTopicQueueRecord;
}

function buildQueueRecord(payload: SeoGapTopicPayload, slug: string): SeoTopicQueueRecord {
  const leadValueScore = estimateLeadValueScore(payload.query);
  // The SEO graph sends 0 when it does not know the position.
  const position = payload.position > 0 ? `, position ${payload.position.toFixed(1)}` : '';
  return {
    slug,
    primary_query: payload.query,
    supporting_queries: [payload.query],
    source: 'gsc_unmapped',
    impressions_28d: payload.impressions,
    clicks_28d: 0,
    lead_value_score: leadValueScore,
    // Same scale as topic-gap-discovery, so the two sources rank together.
    priority_score: Number((payload.impressions * leadValueScore).toFixed(2)),
    status: 'QUEUED',
    decision_reason: `Added from a seo.gap_topic message (search data ${payload.windowStart} to ${payload.windowEnd}${position}).`,
  };
}

function decide(
  handshake: HandshakeRow,
  siteIndex: SiteTopicIndexEntry[],
  queue: SeoTopicQueueRecord[],
): Decision {
  const validation = validateHandshakePayload('seo.gap_topic', handshake.payload);
  if (!validation.ok) {
    return { outcome: 'rejected', slug: null, reason: `Invalid payload: ${validation.error}` };
  }
  const payload = validation.value;
  if (!/[a-z0-9]/i.test(payload.query)) {
    return { outcome: 'rejected', slug: null, reason: 'Query has no letters or numbers.' };
  }

  const slug = slugifyTopicQuery(payload.query);
  const existing = queue.find((row) => row.slug === slug);
  if (existing && WAITING_OR_ACTIVE.includes(existing.status)) {
    return { outcome: 'already_queued', slug, reason: `Already in the topic queue as ${existing.status}.` };
  }

  const dedupe = checkTopicDuplicate(slug, payload.query, { siteIndex, queueRecords: queue });
  if (dedupe.recommendation !== 'PROCEED_NEW_GUIDE') {
    return { outcome: 'rejected', slug, reason: `${dedupe.recommendation}: ${dedupe.reason}` };
  }
  if (existing) {
    // A past decision stands. Reopening it is the SEO graph's or a person's call.
    return { outcome: 'rejected', slug, reason: `Topic was already decided: ${existing.status}.` };
  }
  return {
    outcome: 'enqueued',
    slug,
    reason: 'Not in the queue or on the site.',
    record: buildQueueRecord(payload, slug),
  };
}

/** Reads directly: SeoStorageService falls back to a local file on error, which would hide it here. */
async function fetchQueue(): Promise<SeoTopicQueueRecord[]> {
  const { data, error } = await supabase
    .from('seo_topic_queue')
    .select('*')
    .order('updated_at', { ascending: false })
    .limit(1000);
  if (error) throw new Error(`seo_topic_queue read failed: ${error.message}`);
  return (data ?? []) as SeoTopicQueueRecord[];
}

/** Insert only. If another run or the SEO graph added the slug first, its row is kept. */
async function insertTopic(record: SeoTopicQueueRecord): Promise<void> {
  const { error } = await supabase
    .from('seo_topic_queue')
    .upsert(record, { onConflict: 'slug', ignoreDuplicates: true });
  if (error) throw new Error(`seo_topic_queue insert failed: ${error.message}`);
}

export async function consumeSeoGapTopics(
  options: ConsumeGapTopicsOptions = {},
): Promise<ConsumeGapTopicsResult> {
  const maxBatch = options.maxBatch ?? DEFAULT_MAX_BATCH;
  const dryRun = options.dryRun ?? false;

  // Everything that can fail for the whole batch runs before anything is claimed.
  const siteIndex = buildSiteTopicIndex();
  const queue = await fetchQueue();

  let rows: HandshakeRow[];
  let clipped: boolean;
  if (dryRun) {
    const peeked = await peekHandshakes({
      kind: 'seo.gap_topic',
      staleAfterMs: STALE_AFTER_MS,
      limit: maxBatch + 1,
    });
    rows = peeked.slice(0, maxBatch);
    clipped = peeked.length > maxBatch;
  } else {
    await requeueStaleHandshakes({ kind: 'seo.gap_topic', olderThanMs: STALE_AFTER_MS });
    const claim = await claimHandshakes({ toSegment: 'content', kinds: ['seo.gap_topic'], maxBatch });
    rows = claim.claimed;
    clipped = claim.clipped;
  }

  const result: ConsumeGapTopicsResult = {
    dryRun,
    claimed: dryRun ? 0 : rows.length,
    enqueued: 0,
    alreadyQueued: 0,
    rejected: 0,
    clipped,
    errors: [],
    details: [],
  };

  for (const row of rows) {
    try {
      const { outcome, slug, reason, record } = decide(row, siteIndex, queue);
      if (!dryRun) {
        if (record) await insertTopic(record);
        if (outcome === 'rejected') await markHandshakeRejected({ id: row.id, reason });
        else await markHandshakeDone({ id: row.id });
      }
      if (record) queue.push(record); // Later messages in this batch see it.

      if (outcome === 'enqueued') result.enqueued++;
      else if (outcome === 'already_queued') result.alreadyQueued++;
      else result.rejected++;
      result.details.push({ handshakeId: row.id, slug, outcome, reason });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[seo.gap_topic consumer] message left in the queue:', row.id, message);
      result.errors.push(`${row.id}: ${message}`);
      if (dryRun) continue;
      try {
        await releaseHandshake(row.id);
      } catch (releaseErr) {
        // The stale requeue on a later run picks it up.
        result.errors.push(`${row.id}: ${releaseErr instanceof Error ? releaseErr.message : String(releaseErr)}`);
      }
    }
  }

  return result;
}
