import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/security/admin-auth';
import { GoogleSearchConsoleClient } from '@/lib/agentic-engine/services/gsc-client';
import { BANNED_US_TERM_REGEX } from '@/lib/agentic-engine/services/seo-opportunity-selector';
import { SeoStorageService } from '@/lib/agentic-engine/services/seo-storage-service';
import {
  slugifyTopicQuery,
  TopicGapDiscoveryService,
} from '@/lib/agentic-engine/services/topic-gap-discovery';
import { buildSiteTopicIndex } from '@/lib/agentic-engine/tools/live-page-reader';
import { checkTopicDuplicate } from '@/lib/agentic-engine/tools/topic-dedupe-checker';
import type { SeoTopicQueueRecord, SeoTopicQueueStatus } from '@/lib/agentic-engine/types';

export const dynamic = 'force-dynamic';

const ALL_QUEUE_STATUSES: SeoTopicQueueStatus[] = [
  'QUEUED',
  'IN_PROGRESS',
  'DUPLICATE_REDIRECT_G1',
  'AWAITING_SIGN_OFF',
  'PUBLISHED',
  'HUMAN_REJECTED',
];

export async function POST(req: NextRequest) {
  const authError = await verifyAdminRequest(req);
  if (authError) return authError;

  try {
    const body = (await req.json().catch(() => ({}))) as {
      mode?: 'discover_gsc' | 'add_manual';
      query?: string;
      slug?: string;
    };
    const mode = body.mode || 'discover_gsc';
    const runId = `cockpit_discover_${Date.now()}`;

    const [existingQueue, siteIndex] = await Promise.all([
      SeoStorageService.fetchTopicQueue({ statuses: ALL_QUEUE_STATUSES, limit: 150 }),
      Promise.resolve(buildSiteTopicIndex()),
    ]);

    if (mode === 'add_manual') {
      const rawQuery = (body.query || '').trim();
      if (rawQuery.length < 4) {
        return NextResponse.json(
          { success: false, error: 'Please enter a UK search topic of at least 4 characters.' },
          { status: 400 }
        );
      }
      if (BANNED_US_TERM_REGEX.test(rawQuery)) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Non-UK employment terminology detected. Please use UK employment terms (e.g. settlement agreement, redundancy, solicitor).',
          },
          { status: 400 }
        );
      }

      const slug = body.slug?.trim()
        ? slugifyTopicQuery(body.slug)
        : slugifyTopicQuery(rawQuery);

      const dedupe = checkTopicDuplicate(slug, rawQuery, {
        siteIndex,
        queueRecords: existingQueue,
      });

      if (dedupe.isDuplicate) {
        return NextResponse.json(
          {
            success: false,
            duplicate: true,
            matchedRoute: dedupe.matchedRoute,
            overlapScore: dedupe.overlapScore,
            error: dedupe.reason,
          },
          { status: 409 }
        );
      }

      const candidate: SeoTopicQueueRecord = {
        slug,
        primary_query: rawQuery,
        supporting_queries: [rawQuery],
        source: 'manual',
        fallback_route: null,
        route_fit_score: dedupe.overlapScore,
        impressions_28d: 0,
        clicks_28d: 0,
        lead_value_score: 1.4,
        priority_score: 150,
        status: 'QUEUED',
        run_id: runId,
        decision_reason: 'Queued manually from Cockpit Workflow Map.',
      };

      const writeRes = await SeoStorageService.enqueueMissingTopics([candidate]);
      return NextResponse.json({
        success: true,
        mode: 'add_manual',
        enqueued: writeRes.enqueued,
        backend: writeRes.backend,
        topic: candidate,
      });
    }

    // Default: discover_gsc — pull live 28d GSC data and queue net-new UK topic gaps
    const gsc = await GoogleSearchConsoleClient.pullLatestSearchData();
    const discovery = TopicGapDiscoveryService.discoverMissingTopicsFromGsc(gsc.rows, {
      minImpressions: 15,
      maxRouteFitScore: 0.48,
      maxCandidates: 8,
      runId,
      siteIndex,
      existingQueue,
    });

    const writeRes =
      discovery.candidates.length > 0
        ? await SeoStorageService.enqueueMissingTopics(discovery.candidates)
        : { enqueued: 0, skippedSuppressed: 0, backend: 'supabase' as const };

    return NextResponse.json({
      success: true,
      mode: 'discover_gsc',
      gscSource: gsc.source,
      evaluatedRows: discovery.evaluatedRows,
      discoveredCount: discovery.candidates.length,
      enqueued: writeRes.enqueued,
      skippedSuppressed: writeRes.skippedSuppressed,
      skippedWellMapped: discovery.skippedWellMapped,
      skippedDuplicates: discovery.skippedDuplicates,
      backend: writeRes.backend,
    });
  } catch (err: any) {
    console.error('[WorkflowMap Discover API] Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to discover missing topics.' },
      { status: 500 }
    );
  }
}
