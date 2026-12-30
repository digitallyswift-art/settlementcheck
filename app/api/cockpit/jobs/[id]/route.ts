import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest, verifyCockpitReader } from '@/lib/security/admin-auth';
import { CockpitJobsService } from '@/lib/agentic-engine/services/cockpit-jobs-service';
import { GithubEditorialService } from '@/lib/agentic-engine/services/github-editorial-service';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
};

export async function GET(
  req: NextRequest,
  context: { params: { id: string } }
) {
  const { error: authError, role } = await verifyCockpitReader(req);
  if (authError) return authError;
  const readOnly = role !== 'admin';

  try {
    const jobId = context.params?.id;
    if (!jobId) {
      return NextResponse.json(
        { success: false, error: 'Missing job ID.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    let job = await CockpitJobsService.getJob(jobId, readOnly);
    if (!job) {
      return NextResponse.json(
        { success: false, error: 'Job not found.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    // Reconcile against live GitHub Actions if a Graph 2 job has been QUEUED/RUNNING for > 45s
    // so crashed or cancelled GitHub runs never leave the Cockpit spinning for 18 minutes.
    if (
      !readOnly &&
      (job.status === 'QUEUED' || job.status === 'RUNNING') &&
      (job.job_type === 'GRAPH2_DRAFT' || job.job_type === 'GRAPH2_REVISE')
    ) {
      const createdMs = new Date(job.created_at).getTime();
      const ageMs = Date.now() - createdMs;
      if (ageMs > 45_000) {
        try {
          const runs = await GithubEditorialService.listRecentGraph2Runs(10);
          const expectedName = job.job_type === 'GRAPH2_REVISE' ? 'Revise Draft' : 'New Guide Publisher';
          const matchedRun =
            (job.github_run_id ? runs.find((r) => r.id === job!.github_run_id) : null) ||
            runs.find((r) => {
              if (r.workflowName !== expectedName) return false;
              const runCreatedMs = new Date(r.createdAt).getTime();
              return runCreatedMs >= createdMs - 30_000 && runCreatedMs <= createdMs + 180_000;
            });

          if (matchedRun && matchedRun.status === 'completed') {
            if (
              matchedRun.conclusion === 'failure' ||
              matchedRun.conclusion === 'cancelled' ||
              matchedRun.conclusion === 'timed_out'
            ) {
              const failed = await CockpitJobsService.failJob(
                job.id,
                `GitHub runner ended with "${matchedRun.conclusion}". Open Logs to inspect details or retry.`,
                job.current_step || 'dispatch',
                {
                  githubRunId: matchedRun.id,
                  githubRunUrl: matchedRun.htmlUrl,
                  onlyIfNotFailed: true,
                }
              );
              if (failed) job = failed;
            } else if (matchedRun.conclusion === 'success') {
              const completed = await CockpitJobsService.completeJob(job.id, {
                detail: 'Runner completed successfully.',
                githubRunId: matchedRun.id,
                githubRunUrl: matchedRun.htmlUrl,
              });
              if (completed) job = completed;
            }
          }
        } catch {
          // Non-fatal reconciliation check
        }
      }
    }

    // If job is completed or running for a Graph 2 slug, enrich with live PR preview status
    let prReview = null;
    if (job.slug && (job.job_type === 'GRAPH2_DRAFT' || job.job_type === 'GRAPH2_REVISE')) {
      const pending = await GithubEditorialService.listPendingGuideReviews();
      prReview = pending.find((p) => p.slug === job!.slug || p.prNumber === job!.pr_number) || null;
      if (!readOnly && prReview?.previewUrl && prReview.previewUrl !== job.preview_url && job.status === 'COMPLETED') {
        const updated = await CockpitJobsService.completeJob(job.id, {
          previewUrl: prReview.previewUrl,
          prNumber: prReview.prNumber,
          branchName: prReview.branchName,
        });
        if (updated) job = updated;
      }
    }

    // Enrich with durable LangGraph checkpoint metadata when a thread_id is recorded on the job
    let checkpoints = null;
    const threadId =
      typeof job.metadata?.langgraphThreadId === 'string'
        ? job.metadata.langgraphThreadId
        : null;
    if (threadId) {
      const mode = job.metadata?.checkpointerMode === 'memory' ? 'memory' : 'supabase';
      checkpoints = await CockpitJobsService.getCheckpointsForThread(threadId, mode, 25);
    }

    return NextResponse.json(
      {
        success: true,
        job,
        prReview,
        checkpoints,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error('[Cockpit Job Detail API] Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load job details.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(
  req: NextRequest,
  context: { params: { id: string } }
) {
  const authError = await verifyAdminRequest(req);
  if (authError) return authError;

  try {
    const jobId = context.params?.id;
    if (!jobId) {
      return NextResponse.json(
        { success: false, error: 'Missing job ID.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const body = (await req.json().catch(() => ({}))) as { action?: 'cancel'; reason?: string };
    if (body.action === 'cancel') {
      const cancelled = await CockpitJobsService.cancelJob(
        jobId,
        body.reason || 'Cancelled manually from Cockpit.'
      );
      if (!cancelled) {
        return NextResponse.json(
          { success: false, error: 'Job not found.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }
      return NextResponse.json(
        { success: true, job: cancelled },
        { headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: false, error: 'Unsupported job action.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error('[Cockpit Job Detail API POST] Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to update job.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: { id: string } }
) {
  const authError = await verifyAdminRequest(req);
  if (authError) return authError;

  try {
    const jobId = context.params?.id;
    if (!jobId) {
      return NextResponse.json(
        { success: false, error: 'Missing job ID.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    await CockpitJobsService.deleteJob(jobId);
    return NextResponse.json(
      { success: true, deletedId: jobId },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error('[Cockpit Job Detail API DELETE] Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to delete job.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
