/**
 * Content segment · seo.gap_topic consumer worker.
 *
 * SEO -> Content handshake. For each claimed seo.gap_topic row:
 *   1. Normalise the GSC query into a candidate slug.
 *   2. Run the deterministic topic-dedupe-checker against the live
 *      site index and the current seo_topic_queue.
 *   3. If the recommendation is PROCEED_NEW_GUIDE, upsert the slug
 *      into seo_topic_queue with status = QUEUED and mark the handshake
 *      done. Otherwise mark the handshake rejected with the dedupe
 *      recommendation and reason.
 *
 * No LLM calls. No lead PII crosses this boundary (the payload carries
 * only query, impressions, position and a GSC window).
 *
 * Service-role only. Never call from a browser.
 */

import {
  claimHandshakes,
  markHandshakeDone,
  markHandshakeRejected,
  type HandshakeRow,
} from '@/lib/cockpit/handshakes';
import {
  validateHandshakePayload,
  type SeoGapTopicPayload,
} from '@/lib/cockpit/handshakes/contracts';
import { SeoStorageService } from '../services/seo-storage-service';
import { buildSiteTopicIndex } from '../tools/live-page-reader';
import { checkTopicDuplicate } from '../tools/topic-dedupe-checker';
import type { SeoTopicQueueRecord, SeoTopicQueueStatus } from '../types';

const DEFAULT_MAX_BATCH = 20;

export interface ConsumeGapTopicsOptions {
  maxBatch?: number;
  dryRun?: boolean;
}

export interface ConsumeGapTopicsResult {
  claimed: number;
  enqueued: number;
  rejected: number;
  failed: number;
  clipped: boolean;
  details: Array<{
    handshakeId: string;
    slug: string | null;
    outcome: 'enqueued' | 'rejected' | 'failed';
    reason: string;
  }>;
}

function slugifyQuery(query: string): string {
  return query
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

function computePriorityScore(payload: SeoGapTopicPayload): number {
  // Higher impressions and worse (higher) position both raise the score;
  // mirrors the lightweight ranking already used for topic-queue inserts.
  const impressionsScore = Math.min(100, Math.log10(Math.max(1, payload.impressions)) * 25);
  const positionScore = Math.min(50, Math.max(0, payload.position - 10));
  return Number((impressionsScore + positionScore).toFixed(2));
}

function buildQueueRecord(payload: SeoGapTopicPayload, slug: string): SeoTopicQueueRecord {
  const status: SeoTopicQueueStatus = 'QUEUED';
  return {
    slug,
    primary_query: payload.query,
    supporting_queries: [payload.query],
    source: 'gsc_unmapped',
    impressions_28d: payload.impressions,
    clicks_28d: 0,
    lead_value_score: 1.0,
    priority_score: computePriorityScore(payload),
    status,
    decision_reason: `Seeded from seo.gap_topic handshake (GSC window ${payload.windowStart} to ${payload.windowEnd}, position ${payload.position.toFixed(1)}).`,
  };
}

async function processOne(
  handshake: HandshakeRow,
  options: { siteIndex: ReturnType<typeof buildSiteTopicIndex>; queueSnapshot: SeoTopicQueueRecord[]; dryRun: boolean },
): Promise<ConsumeGapTopicsResult['details'][number]> {
  const validation = validateHandshakePayload('seo.gap_topic', handshake.payload);
  if (!validation.ok) {
    await markHandshakeRejected({
      id: handshake.id,
      reason: `Invalid seo.gap_topic payload: ${validation.error}`,
    });
    return {
      handshakeId: handshake.id,
      slug: null,
      outcome: 'rejected',
      reason: `invalid_payload: ${validation.error}`,
    };
  }

  const payload = validation.value;
  const slug = slugifyQuery(payload.query);
  if (!slug) {
    await markHandshakeRejected({
      id: handshake.id,
      reason: 'Query could not be slugified (empty after normalisation).',
    });
    return {
      handshakeId: handshake.id,
      slug: null,
      outcome: 'rejected',
      reason: 'empty_slug',
    };
  }

  const dedupe = checkTopicDuplicate(slug, payload.query, {
    siteIndex: options.siteIndex,
    queueRecords: options.queueSnapshot,
  });

  if (dedupe.recommendation !== 'PROCEED_NEW_GUIDE') {
    await markHandshakeRejected({
      id: handshake.id,
      reason: `${dedupe.recommendation}: ${dedupe.reason}`,
    });
    return {
      handshakeId: handshake.id,
      slug,
      outcome: 'rejected',
      reason: dedupe.recommendation,
    };
  }

  const record = buildQueueRecord(payload, slug);
  const enqueue = await SeoStorageService.enqueueMissingTopics([record], {
    dryRun: options.dryRun,
  });

  if (enqueue.enqueued === 0 && enqueue.skippedSuppressed > 0) {
    await markHandshakeRejected({
      id: handshake.id,
      reason: `Slug "${slug}" is suppressed, published or already in flight.`,
    });
    return {
      handshakeId: handshake.id,
      slug,
      outcome: 'rejected',
      reason: 'suppressed_or_active',
    };
  }

  await markHandshakeDone({ id: handshake.id });
  return {
    handshakeId: handshake.id,
    slug,
    outcome: 'enqueued',
    reason: `enqueued (backend=${enqueue.backend})`,
  };
}

export async function consumeSeoGapTopics(
  options: ConsumeGapTopicsOptions = {},
): Promise<ConsumeGapTopicsResult> {
  const maxBatch = options.maxBatch ?? DEFAULT_MAX_BATCH;
  const dryRun = options.dryRun ?? false;

  const { claimed, clipped } = await claimHandshakes({
    toSegment: 'content',
    kinds: ['seo.gap_topic'],
    maxBatch,
  });

  if (claimed.length === 0) {
    return {
      claimed: 0,
      enqueued: 0,
      rejected: 0,
      failed: 0,
      clipped,
      details: [],
    };
  }

  const siteIndex = buildSiteTopicIndex();
  const queueSnapshot = await SeoStorageService.fetchTopicQueue({
    statuses: [
      'QUEUED',
      'IN_PROGRESS',
      'DUPLICATE_REDIRECT_G1',
      'AWAITING_SIGN_OFF',
      'PUBLISHED',
      'HUMAN_REJECTED',
      'FAILED_COMPLIANCE',
    ],
    limit: 200,
  });

  const details: ConsumeGapTopicsResult['details'] = [];
  let enqueued = 0;
  let rejected = 0;
  let failed = 0;

  for (const handshake of claimed) {
    try {
      const detail = await processOne(handshake, { siteIndex, queueSnapshot, dryRun });
      details.push(detail);
      if (detail.outcome === 'enqueued') enqueued++;
      else if (detail.outcome === 'rejected') rejected++;
      else failed++;
    } catch (err) {
      failed++;
      const reason = err instanceof Error ? err.message : String(err);
      console.error('[seo.gap_topic consumer] processing threw:', {
        handshakeId: handshake.id,
        error: reason,
      });
      try {
        await markHandshakeRejected({
          id: handshake.id,
          reason: `consumer_error: ${reason}`,
        });
      } catch (markErr) {
        console.error('[seo.gap_topic consumer] failed to mark rejection:', markErr);
      }
      details.push({
        handshakeId: handshake.id,
        slug: null,
        outcome: 'failed',
        reason,
      });
    }
  }

  return {
    claimed: claimed.length,
    enqueued,
    rejected,
    failed,
    clipped,
    details,
  };
}
