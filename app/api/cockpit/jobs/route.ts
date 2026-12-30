import { NextRequest, NextResponse } from 'next/server';
import { verifyCockpitReader } from '@/lib/security/admin-auth';
import {
  CockpitJobsService,
  type CockpitJobStatus,
  type CockpitJobType,
} from '@/lib/agentic-engine/services/cockpit-jobs-service';
import { GithubEditorialService } from '@/lib/agentic-engine/services/github-editorial-service';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
};

export async function GET(req: NextRequest) {
  const { error: authError, role } = await verifyCockpitReader(req);
  if (authError) return authError;
  const readOnly = role !== 'admin';

  try {
    const { searchParams } = new URL(req.url);
    const limitParam = Number(searchParams.get('limit') || '25');
    const jobType = (searchParams.get('jobType') || undefined) as CockpitJobType | undefined;
    const slug = searchParams.get('slug') || undefined;
    const status = (searchParams.get('status') || undefined) as CockpitJobStatus | undefined;

    const [jobs, tokenSummary, recentGithubRuns] = await Promise.all([
      CockpitJobsService.listJobs({
        limit: Number.isFinite(limitParam) ? limitParam : 25,
        jobType,
        slug,
        status,
        readOnly,
      }),
      CockpitJobsService.getTokenSummary(30, readOnly),
      GithubEditorialService.listRecentGraph2Runs(8),
    ]);

    const activeCount = jobs.filter((j) => j.status === 'QUEUED' || j.status === 'RUNNING').length;

    return NextResponse.json(
      {
        success: true,
        jobs,
        activeCount,
        tokenSummary,
        recentGithubRuns,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error('[Cockpit Jobs API] Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load cockpit jobs.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
