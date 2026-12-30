/**
 * SEO consumer for messages addressed to the SEO section.
 *
 *   content.published           Confirm the guide has a launch record in seo_launch_cohorts, so its
 *                               day 7 to 60 search results are tracked.
 *   seo.page_commercial_value   Store enquiry counts per page. Retired while introductions are
 *                               closed: the handshake library never hands these over.
 *
 * The guide graph sends content.published when a draft is ready, before a person merges it. The
 * post-merge learner (run-graph2-post-pr-learner.ts) writes the launch record. This job only reads
 * it: it holds the real word count and edit distance, and a row made here would have to invent them.
 *   - record exists             -> done
 *   - guide live, no record     -> error, and the message stays in the queue until a person fixes it
 *   - guide not live yet        -> back in the queue, counted as waiting
 *   - draft turned down, or not live after 30 days -> rejected with the reason
 *
 * Safe to repeat: content.published writes nothing but the message status, and the page value write
 * is an upsert on (path, window_end). Errors put the message back in the queue and are reported.
 */

import {
  claimHandshakes,
  markHandshakeDone,
  markHandshakeRejected,
  peekHandshakes,
  releaseHandshake,
  requeueStaleHandshakes,
  type HandshakeKind,
  type HandshakeRow,
} from '@/lib/cockpit/handshakes';
import {
  validateHandshakePayload,
  type SeoPageCommercialValuePayload,
} from '@/lib/cockpit/handshakes/contracts';
import { loadPublishedGuideRegistryEntries } from '@/lib/guides-registry';
import { supabase } from '@/lib/supabase';

const DEFAULT_MAX_BATCH = 50;
const STALE_AFTER_MS = 15 * 60 * 1000;
const GIVE_UP_AFTER_DAYS = 30;

type SeoConsumerKind = Extract<HandshakeKind, 'content.published' | 'seo.page_commercial_value'>;
type Outcome = 'done' | 'waiting' | 'rejected';

export interface SeoHandshakeConsumerSummary {
  dryRun: boolean;
  claimed: number;
  done: number;
  waiting: number;
  rejected: number;
  clipped: boolean;
  errors: string[];
  details: Array<{ handshakeId: string; kind: HandshakeKind; outcome: Outcome; reason: string }>;
}

interface RunOptions {
  maxBatch?: number;
  kinds?: SeoConsumerKind[];
  /** Report what would happen. Claims nothing and writes nothing. */
  dryRun?: boolean;
}

interface Decision {
  outcome: Outcome;
  reason: string;
}

export async function runSeoHandshakeConsumer(
  options: RunOptions = {},
): Promise<SeoHandshakeConsumerSummary> {
  const kinds = options.kinds ?? ['content.published', 'seo.page_commercial_value'];
  const maxBatch = options.maxBatch ?? DEFAULT_MAX_BATCH;
  const dryRun = options.dryRun ?? false;

  const liveGuides = new Set(loadPublishedGuideRegistryEntries().map((guide) => guide.slug));

  let rows: HandshakeRow[] = [];
  let clipped = false;
  if (dryRun) {
    for (const kind of kinds) {
      rows.push(...(await peekHandshakes({ kind, staleAfterMs: STALE_AFTER_MS, limit: maxBatch + 1 })));
    }
    clipped = rows.length > maxBatch;
    rows = rows.slice(0, maxBatch);
  } else {
    for (const kind of kinds) await requeueStaleHandshakes({ kind, olderThanMs: STALE_AFTER_MS });
    ({ claimed: rows, clipped } = await claimHandshakes({ toSegment: 'seo', kinds, maxBatch }));
  }

  const summary: SeoHandshakeConsumerSummary = {
    dryRun,
    claimed: dryRun ? 0 : rows.length,
    done: 0,
    waiting: 0,
    rejected: 0,
    clipped,
    errors: [],
    details: [],
  };

  for (const row of rows) {
    try {
      const { outcome, reason } =
        row.kind === 'content.published'
          ? await checkPublishedGuide(row, liveGuides)
          : await storePageValue(row, dryRun);

      if (!dryRun) {
        if (outcome === 'done') await markHandshakeDone({ id: row.id });
        else if (outcome === 'rejected') await markHandshakeRejected({ id: row.id, reason });
        else await releaseHandshake(row.id);
      }
      summary[outcome]++;
      summary.details.push({ handshakeId: row.id, kind: row.kind, outcome, reason });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[seo consumer] message left in the queue:', row.kind, row.id, message);
      summary.errors.push(`${row.kind}:${row.id}: ${message}`);
      if (dryRun) continue;
      try {
        await releaseHandshake(row.id);
      } catch (releaseErr) {
        // The stale requeue on a later run picks it up.
        summary.errors.push(
          `${row.kind}:${row.id}: ${releaseErr instanceof Error ? releaseErr.message : String(releaseErr)}`,
        );
      }
    }
  }

  return summary;
}

/** Reads only. */
async function checkPublishedGuide(row: HandshakeRow, liveGuides: Set<string>): Promise<Decision> {
  const validation = validateHandshakePayload('content.published', row.payload);
  if (!validation.ok) return { outcome: 'rejected', reason: `Invalid payload: ${validation.error}` };

  const slug = validation.value.path.match(/^\/guides\/([^/]+)\/?$/)?.[1];
  if (!slug) return { outcome: 'rejected', reason: `Not a guide path: ${validation.value.path}` };

  const { data: cohort, error: cohortErr } = await supabase
    .from('seo_launch_cohorts')
    .select('slug')
    .eq('slug', slug)
    .maybeSingle();
  if (cohortErr) throw new Error(`seo_launch_cohorts lookup failed: ${cohortErr.message}`);
  if (cohort) return { outcome: 'done', reason: `${slug}: search results are being tracked.` };

  if (liveGuides.has(slug)) {
    throw new Error(
      `${slug} is live but has no launch record. Run scripts/sentinel/run-graph2-post-pr-learner.ts --merged --slug=${slug}`,
    );
  }

  const { data: topic, error: topicErr } = await supabase
    .from('seo_topic_queue')
    .select('status')
    .eq('slug', slug)
    .maybeSingle();
  if (topicErr) throw new Error(`seo_topic_queue lookup failed: ${topicErr.message}`);
  if (topic?.status === 'HUMAN_REJECTED') {
    return { outcome: 'rejected', reason: `${slug}: a person turned the draft down.` };
  }

  const ageDays = (Date.now() - Date.parse(row.created_at)) / 86_400_000;
  if (ageDays > GIVE_UP_AFTER_DAYS) {
    return { outcome: 'rejected', reason: `${slug}: not live after ${GIVE_UP_AFTER_DAYS} days.` };
  }
  return { outcome: 'waiting', reason: `${slug}: waiting for a person to merge the guide.` };
}

/** Counts only, no enquiry ids. */
async function storePageValue(row: HandshakeRow, dryRun: boolean): Promise<Decision> {
  const validation = validateHandshakePayload('seo.page_commercial_value', row.payload);
  if (!validation.ok) return { outcome: 'rejected', reason: `Invalid payload: ${validation.error}` };
  const payload: SeoPageCommercialValuePayload = validation.value;

  if (!dryRun) {
    const { error } = await supabase.from('seo_page_commercial_value').upsert(
      {
        path: payload.path,
        window_start: payload.windowStart,
        window_end: payload.windowEnd,
        verified_leads_count: payload.verifiedLeadsCount,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'path,window_end' },
    );
    if (error) throw new Error(`seo_page_commercial_value upsert failed: ${error.message}`);
  }
  return { outcome: 'done', reason: `${payload.path}: count stored.` };
}
