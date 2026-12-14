import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/security/admin-auth';
import { CockpitJobsService } from '@/lib/agentic-engine/services/cockpit-jobs-service';
import { GithubEditorialService } from '@/lib/agentic-engine/services/github-editorial-service';
import { SeoStorageService } from '@/lib/agentic-engine/services/seo-storage-service';
import { buildSiteTopicIndex } from '@/lib/agentic-engine/tools/live-page-reader';
import {
  loadGraph2SubgraphResumeState,
  SupabaseCheckpointSaver,
} from '@/lib/agentic-engine/langgraph/checkpointers/supabase-checkpointer';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
};

const ALLOWED_PROVIDERS = new Set(['auto', 'gemini', 'anthropic', 'openai']);

export async function POST(
  req: NextRequest,
  context: { params: { id: string } }
) {
  const authError = await verifyAdminRequest(req);
  if (authError) return authError;

  try {
    const sourceJobId = context.params?.id?.trim();
    if (!sourceJobId) {
      return NextResponse.json(
        { success: false, error: 'Missing source job ID.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      guidance?: string;
      provider?: string;
    };

    const cleanGuidance = typeof body.guidance === 'string' ? body.guidance.trim().slice(0, 500) : '';
    const requestedProvider =
      typeof body.provider === 'string' && ALLOWED_PROVIDERS.has(body.provider.toLowerCase())
        ? body.provider.toLowerCase()
        : 'auto';

    const sourceJob = await CockpitJobsService.getJob(sourceJobId);
    if (!sourceJob) {
      return NextResponse.json(
        { success: false, error: 'Source job not found.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    if (sourceJob.job_type !== 'GRAPH2_DRAFT') {
      return NextResponse.json(
        { success: false, error: 'Checkpoint resume is currently supported for Graph 2 guide drafting jobs only.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (sourceJob.status !== 'FAILED' && sourceJob.status !== 'TIMED_OUT') {
      return NextResponse.json(
        {
          success: false,
          error: `Only FAILED or TIMED_OUT jobs can be resumed (current status: ${sourceJob.status}).`,
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    const sourceThreadId =
      typeof sourceJob.metadata?.langgraphThreadId === 'string'
        ? sourceJob.metadata.langgraphThreadId.trim()
        : '';
    if (!sourceThreadId || sourceJob.metadata?.checkpointerMode === 'memory') {
      return NextResponse.json(
        {
          success: false,
          error: 'This job does not have a durable Supabase Postgres checkpoint thread to resume from.',
        },
        { status: 422, headers: NO_STORE_HEADERS }
      );
    }

    // Fail-fast: verify a resumable subgraph snapshot actually exists in Supabase BEFORE dispatching GitHub Actions
    const checkpointer = new SupabaseCheckpointSaver();
    const seed = await loadGraph2SubgraphResumeState(checkpointer, sourceThreadId, sourceJob.slug);
    if (!seed) {
      return NextResponse.json(
        {
          success: false,
          error: `No resumable checkpoint snapshot found in Supabase for thread "${sourceThreadId}". Checkpoints may have been pruned; start a fresh draft from the Topic Queue instead.`,
        },
        { status: 422, headers: NO_STORE_HEADERS }
      );
    }

    const resolvedSlug = String(seed.topic.slug || sourceJob.slug || '').trim().toLowerCase();
    if (!resolvedSlug) {
      return NextResponse.json(
        { success: false, error: 'Could not determine guide slug from saved checkpoint.' },
        { status: 422, headers: NO_STORE_HEADERS }
      );
    }

    // Duplicate-run guard: prevent double-click race conditions on the same slug
    const recentForSlug = await CockpitJobsService.listJobs({
      slug: resolvedSlug,
      jobType: 'GRAPH2_DRAFT',
      limit: 10,
    });
    const activeJob = recentForSlug.find(
      (j) => j.id !== sourceJob.id && (j.status === 'QUEUED' || j.status === 'RUNNING')
    );
    if (activeJob) {
      return NextResponse.json(
        {
          success: false,
          activeJobId: activeJob.id,
          error: `A Graph 2 job is already running for /guides/${resolvedSlug}/. Redirecting to active run.`,
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    // Already-published guard: do not resume a draft if the guide is already live on the site
    const siteIndex = buildSiteTopicIndex();
    const alreadyLive = siteIndex.some(
      (entry) =>
        entry.canonicalRoute.toLowerCase() === `/guides/${resolvedSlug}/` ||
        entry.slug.toLowerCase() === resolvedSlug
    );
    if (alreadyLive) {
      return NextResponse.json(
        {
          success: false,
          error: `/guides/${resolvedSlug}/ is already published live on the site.`,
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    // Lock seo_topic_queue to IN_PROGRESS and clear any FAILED_COMPLIANCE cooldown before dispatching
    const leaseExpiresAt = new Date(Date.now() + 20 * 60 * 1000).toISOString();
    await SeoStorageService.updateTopicQueueStatus(resolvedSlug, {
      status: 'IN_PROGRESS',
      suppressed_until: null,
      lease_expires_at: leaseExpiresAt,
      decision_reason: `Resumed from ${seed.resumeStage === 'step5_patch' ? 'Step 5' : 'Step 4'} checkpoint (${sourceThreadId}) via Cockpit Job Inspector.`,
    });

    const stageLabel = seed.resumeStage === 'step5_patch' ? 'Step 5' : 'Step 4';
    const resumedJob = await CockpitJobsService.createJob({
      jobType: 'GRAPH2_DRAFT',
      title: `Resume ${stageLabel}: /guides/${resolvedSlug}/`,
      slug: resolvedSlug,
      providerRequested: requestedProvider,
      metadata: {
        resumedFromJobId: sourceJob.id,
        resumedFromThreadId: sourceThreadId,
        resumedFromCheckpointId: seed.sourceCheckpointId,
        resumeStage: seed.resumeStage,
        ...(cleanGuidance ? { humanGuidance: cleanGuidance } : {}),
      },
    });

    const reusedDetail = `Reused from checkpoint (${sourceThreadId}) · 0 tokens`;
    await CockpitJobsService.updateStep(resumedJob.id, 'dispatch', {
      status: 'running',
      slug: resolvedSlug,
      detail: `Dispatching ${stageLabel} checkpoint resume runner`,
    });
    await CockpitJobsService.updateStep(resumedJob.id, 'dedupe', {
      status: 'skipped',
      slug: resolvedSlug,
      detail: reusedDetail,
    });
    await CockpitJobsService.updateStep(resumedJob.id, 'research', {
      status: 'skipped',
      slug: resolvedSlug,
      detail: reusedDetail,
    });
    if (seed.resumeStage === 'step5_patch') {
      await CockpitJobsService.updateStep(resumedJob.id, 'draft', {
        status: 'skipped',
        slug: resolvedSlug,
        detail: reusedDetail,
      });
    }

    const dispatchRes = await GithubEditorialService.dispatchGraph2Draft({
      slug: resolvedSlug,
      maxTopics: 1,
      jobId: resumedJob.id,
      provider: requestedProvider,
      resumeThreadId: sourceThreadId,
      guidance: cleanGuidance || undefined,
    });

    if (!dispatchRes.ok) {
      await CockpitJobsService.failJob(
        resumedJob.id,
        dispatchRes.error || 'Failed to dispatch Graph 2 resume workflow.',
        'dispatch'
      );
      return NextResponse.json(
        {
          success: false,
          job: resumedJob,
          error: dispatchRes.error || 'Failed to dispatch Graph 2 resume workflow.',
        },
        { status: dispatchRes.statusCode || 502, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        job: resumedJob,
        resumeStage: seed.resumeStage,
        resumedFromThreadId: sourceThreadId,
        resumedFromCheckpointId: seed.sourceCheckpointId,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error('[Cockpit Job Resume API] Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to resume job from checkpoint.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
