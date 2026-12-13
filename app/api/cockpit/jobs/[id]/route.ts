import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/security/admin-auth';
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

    let job = await CockpitJobsService.getJob(jobId);
    if (!job) {
      return NextResponse.json(
        { success: false, error: 'Job not found.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    // If job is completed or running for a Graph 2 slug, enrich with live PR preview status
    let prReview = null;
    if (job.slug && (job.job_type === 'GRAPH2_DRAFT' || job.job_type === 'GRAPH2_REVISE')) {
      const pending = await GithubEditorialService.listPendingGuideReviews();
      prReview = pending.find((p) => p.slug === job!.slug || p.prNumber === job!.pr_number) || null;
      if (prReview?.previewUrl && prReview.previewUrl !== job.preview_url && job.status === 'COMPLETED') {
        const updated = await CockpitJobsService.completeJob(job.id, {
          previewUrl: prReview.previewUrl,
          prNumber: prReview.prNumber,
          branchName: prReview.branchName,
        });
        if (updated) job = updated;
      }
    }

    return NextResponse.json(
      {
        success: true,
        job,
        prReview,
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
