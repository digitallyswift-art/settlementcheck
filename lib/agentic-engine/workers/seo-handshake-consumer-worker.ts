/**
 * SEO handshake consumer worker.
 *
 * Consumers (both addressed to the SEO segment):
 *   - content.published           → record Day 0 GSC baseline per path. If the
 *                                   path has no GSC row yet, flag
 *                                   baselineMissing (no silent fallback).
 *   - seo.page_commercial_value   → feeds cohort-commercial-classifier
 *                                   priority. Counts only, no PII.
 *
 * Run this worker on a schedule or ad-hoc. It claims pending handshakes
 * atomically (claimHandshakes under the hood uses the segment outbox from
 * lib/cockpit/handshakes), processes each, and marks it done or rejected.
 *
 * Idempotency: processing is keyed off the handshake id. Re-processing a
 * marked-done row is a no-op because markHandshakeDone transitions status.
 */

import {
  claimHandshakes,
  markHandshakeDone,
  markHandshakeRejected,
  type HandshakeKind,
} from '@/lib/cockpit/handshakes';
import type {
  ContentPublishedPayload,
  SeoPageCommercialValuePayload,
} from '@/lib/cockpit/handshakes/contracts';
import { supabase } from '@/lib/supabase';

export interface SeoHandshakeConsumerSummary {
  consumed: number;
  byKind: Partial<Record<HandshakeKind, { done: number; rejected: number }>>;
  clipped: boolean;
  errors: string[];
}

interface RunOptions {
  maxBatch?: number;
  consumerJobId?: string;
  kinds?: HandshakeKind[];
}

const DEFAULT_MAX_BATCH = 50;

export async function runSeoHandshakeConsumer(
  options: RunOptions = {}
): Promise<SeoHandshakeConsumerSummary> {
  const kinds = options.kinds ?? ['content.published', 'seo.page_commercial_value'];
  const maxBatch = options.maxBatch ?? DEFAULT_MAX_BATCH;

  const { claimed, clipped } = await claimHandshakes({
    toSegment: 'seo',
    kinds,
    maxBatch,
  });

  const summary: SeoHandshakeConsumerSummary = {
    consumed: claimed.length,
    byKind: {},
    clipped,
    errors: [],
  };

  for (const row of claimed) {
    const bucket = summary.byKind[row.kind] ?? { done: 0, rejected: 0 };
    summary.byKind[row.kind] = bucket;
    try {
      if (row.kind === 'content.published') {
        await handleContentPublished(row.id, row.payload as unknown as ContentPublishedPayload);
      } else if (row.kind === 'seo.page_commercial_value') {
        await handlePageCommercialValue(
          row.id,
          row.payload as unknown as SeoPageCommercialValuePayload
        );
      } else {
        await markHandshakeRejected({
          id: row.id,
          reason: `seo consumer does not handle kind "${row.kind}"`,
          consumerJobId: options.consumerJobId,
        });
        bucket.rejected += 1;
        continue;
      }
      await markHandshakeDone({ id: row.id, consumerJobId: options.consumerJobId });
      bucket.done += 1;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      summary.errors.push(`${row.kind}:${row.id}: ${message}`);
      try {
        await markHandshakeRejected({
          id: row.id,
          reason: message,
          consumerJobId: options.consumerJobId,
        });
        bucket.rejected += 1;
      } catch (rejectErr) {
        // No silent drop; surface in summary.errors so the caller can log.
        const rejectMsg = rejectErr instanceof Error ? rejectErr.message : String(rejectErr);
        summary.errors.push(`${row.kind}:${row.id}: rejectFailed: ${rejectMsg}`);
      }
    }
  }

  return summary;
}

/**
 * Record a Day 0 GSC baseline for a newly published guide. If the path has
 * no GSC row yet, we still create a baseline row flagged baselineMissing so
 * downstream Loop 3 cohort code can distinguish "no data" from "zero clicks"
 * (engineering-standards §9, ledger & learning provenance).
 */
async function handleContentPublished(
  _handshakeId: string,
  payload: ContentPublishedPayload
): Promise<void> {
  // Upsert into seo_launch_cohorts (Content also writes this table on PR
  // merge; our role is to attach a Day 0 GSC snapshot keyed on path).
  const nowIso = new Date().toISOString();

  // Look for an existing cohort row for this path. We match by slug (last
  // segment of the path) because seo_launch_cohorts.slug is the key Content
  // writes.
  const slugMatch = payload.path.match(/\/guides\/([^/]+)/);
  const slug = slugMatch ? slugMatch[1] : payload.path.replace(/^\/+|\/+$/g, '');

  const { error } = await supabase
    .from('seo_launch_cohorts')
    .upsert(
      {
        slug,
        path: payload.path,
        publish_date: payload.publishDate,
        target_queries: payload.targetQueries,
        day0_recorded_at: nowIso,
        day0_baseline_missing: true, // Flipped to false by the Day 0 GSC fetch job once data lands.
      },
      { onConflict: 'slug' }
    );

  if (error) {
    throw new Error(`seo_launch_cohorts upsert failed: ${error.message}`);
  }
}

/**
 * Feed verified-lead counts from the Leads segment into SEO's cohort priority
 * signal. We write to a lightweight commercial-value table that
 * cohort-commercial-classifier reads. Counts only; no lead ids.
 */
async function handlePageCommercialValue(
  _handshakeId: string,
  payload: SeoPageCommercialValuePayload
): Promise<void> {
  // Store the latest verified-lead count per path. Keyed on (path, windowEnd)
  // so repeated windows do not collide.
  const { error } = await supabase
    .from('seo_page_commercial_value')
    .upsert(
      {
        path: payload.path,
        window_start: payload.windowStart,
        window_end: payload.windowEnd,
        verified_leads_count: payload.verifiedLeadsCount,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'path,window_end' }
    );

  if (error) {
    // The table may not exist yet in all environments. The handshake is
    // retried on next tick because we marked it rejected with a surfaced
    // reason; a silent fallback would hide the schema drift.
    throw new Error(`seo_page_commercial_value upsert failed: ${error.message}`);
  }
}
