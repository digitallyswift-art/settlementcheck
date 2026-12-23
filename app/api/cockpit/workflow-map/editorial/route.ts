/**
 * Content segment · editorial action endpoint (cockpit -> Graph 2).
 *
 * Scope boundary (segment-inventory row T, engineering-standards §7):
 * This endpoint is Content-only. It accepts trigger_draft, request_revision,
 * approve_publish and reject_pr. SEO decisions go through the SEO
 * opportunities API (/api/portal/seo-actions), not here, even when it looks
 * convenient. Mission-creep on action endpoints is how segments re-couple.
 */

import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/security/admin-auth';
import { CockpitJobsService } from '@/lib/agentic-engine/services/cockpit-jobs-service';
import { GithubEditorialService } from '@/lib/agentic-engine/services/github-editorial-service';
import { SeoStorageService } from '@/lib/agentic-engine/services/seo-storage-service';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
};

export async function POST(req: NextRequest) {
  const authError = await verifyAdminRequest(req);
  if (authError) return authError;

  try {
    const body = (await req.json().catch(() => ({}))) as {
      action?: 'trigger_draft' | 'request_revision' | 'approve_publish' | 'reject_pr';
      slug?: string;
      query?: string;
      provider?: string;
      branchName?: string;
      feedback?: string;
      rememberInPlaybook?: boolean;
      prNumber?: number;
      prUrl?: string;
    };

    const action = body.action;

    if (action === 'trigger_draft') {
      const targetSlug = (body.slug || '').trim().toLowerCase() || undefined;
      const job = await CockpitJobsService.createJob({
        jobType: 'GRAPH2_DRAFT',
        title: targetSlug
          ? `Draft UK guide: /guides/${targetSlug}/`
          : 'Draft next queued UK guide',
        slug: targetSlug || null,
        providerRequested: body.provider || 'auto',
        metadata: {
          query: body.query || null,
        },
      });

      const dispatch = await GithubEditorialService.dispatchGraph2Draft({
        slug: targetSlug,
        query: body.query,
        maxTopics: 1,
        jobId: job.id,
        provider: body.provider || 'auto',
      });

      if (!dispatch.ok) {
        const errMsg = dispatch.error || 'Could not start guide drafting.';
        await CockpitJobsService.failJob(job.id, errMsg, 'dispatch');
        return NextResponse.json(
          { success: false, jobId: job.id, error: errMsg },
          { status: dispatch.statusCode || 502, headers: NO_STORE_HEADERS }
        );
      }

      await CockpitJobsService.updateStep(job.id, 'dispatch', {
        status: 'running',
        detail: 'Dispatched to GitHub Actions runner; waiting for runner pickup',
      });

      return NextResponse.json(
        {
          success: true,
          action: 'trigger_draft',
          jobId: job.id,
          slug: targetSlug || null,
          workspaceUrl: targetSlug ? `/cockpit/guides/draft/${targetSlug}/?job=${job.id}` : `/cockpit/jobs/${job.id}/`,
          message: targetSlug
            ? `Started drafting "/guides/${targetSlug}/". Live step progress is streaming below.`
            : 'Started drafting the highest-priority queued UK guide. Live step progress is streaming below.',
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (action === 'request_revision') {
      const branchName = (body.branchName || '').trim();
      const slug = (body.slug || '').trim().toLowerCase();
      const feedback = (body.feedback || '').trim();
      if (!branchName || !slug || feedback.length < 5) {
        return NextResponse.json(
          {
            success: false,
            error: 'Please enter at least a short instruction describing what to improve.',
          },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const job = await CockpitJobsService.createJob({
        jobType: 'GRAPH2_REVISE',
        title: `Revise /guides/${slug}/`,
        slug,
        branchName,
        providerRequested: body.provider || 'auto',
        metadata: {
          feedback: feedback.slice(0, 400),
          rememberInPlaybook: Boolean(body.rememberInPlaybook),
        },
      });

      const rev = await GithubEditorialService.dispatchGuideRevision({
        branchName,
        slug,
        feedback,
        rememberInPlaybook: Boolean(body.rememberInPlaybook),
        jobId: job.id,
        provider: body.provider || 'auto',
      });

      if (!rev.ok) {
        const errMsg = rev.error || 'Could not start AI revision.';
        await CockpitJobsService.failJob(job.id, errMsg, 'dispatch');
        return NextResponse.json(
          { success: false, jobId: job.id, error: errMsg },
          { status: rev.statusCode || 502, headers: NO_STORE_HEADERS }
        );
      }

      await CockpitJobsService.updateStep(job.id, 'dispatch', {
        status: 'running',
        detail: `Dispatched revision on ${branchName}; waiting for runner pickup`,
      });

      return NextResponse.json(
        {
          success: true,
          action: 'request_revision',
          jobId: job.id,
          slug,
          workspaceUrl: `/cockpit/guides/draft/${slug}/?job=${job.id}`,
          message: body.rememberInPlaybook
            ? `Applying your edits to "/guides/${slug}/" and saving this preference to Editorial Playbook. Live progress is streaming below.`
            : `Applying your edits to "/guides/${slug}/". Live progress is streaming below.`,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (action === 'approve_publish') {
      const prNumber = Number(body.prNumber);
      const slug = (body.slug || '').trim().toLowerCase();
      if (!Number.isInteger(prNumber) || prNumber <= 0 || !slug) {
        return NextResponse.json(
          { success: false, error: 'Missing valid draft reference (prNumber and slug).' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const merge = await GithubEditorialService.approveAndPublishPr(prNumber, slug);
      if (!merge.ok) {
        return NextResponse.json(
          { success: false, error: merge.error || 'Could not publish guide.' },
          { status: merge.statusCode || 502, headers: NO_STORE_HEADERS }
        );
      }

      await SeoStorageService.updateTopicQueueStatus(slug, {
        status: 'PUBLISHED',
        pr_number: prNumber,
        pr_url: body.prUrl || null,
        decision_reason: `Approved and published from Cockpit (PR #${prNumber}). Live deployment and Day 0 cohort tracking started.`,
      });

      return NextResponse.json(
        {
          success: true,
          action: 'approve_publish',
          slug,
          prNumber,
          liveUrl: `https://settlementcheck.co.uk/guides/${slug}/`,
          message: `Published! "/guides/${slug}/" is deploying live now (about 60 seconds) and Day 0 tracking has started.`,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (action === 'reject_pr') {
      const prNumber = Number(body.prNumber);
      const slug = (body.slug || '').trim().toLowerCase();
      if (!Number.isInteger(prNumber) || prNumber <= 0 || !slug) {
        return NextResponse.json(
          { success: false, error: 'Missing valid draft reference (prNumber and slug).' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const close = await GithubEditorialService.rejectPr(prNumber);
      if (!close.ok) {
        return NextResponse.json(
          { success: false, error: close.error || 'Could not reject guide draft.' },
          { status: close.statusCode || 502, headers: NO_STORE_HEADERS }
        );
      }

      const suppressedUntil = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();
      await SeoStorageService.updateTopicQueueStatus(slug, {
        status: 'HUMAN_REJECTED',
        pr_number: prNumber,
        pr_url: body.prUrl || null,
        suppressed_until: suppressedUntil,
        decision_reason: `Rejected from Cockpit (PR #${prNumber} closed, 90-day pause).`,
      });

      return NextResponse.json(
        {
          success: true,
          action: 'reject_pr',
          slug,
          prNumber,
          message: `Draft "/guides/${slug}/" rejected and paused for 90 days.`,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: false, error: 'Unsupported editorial action.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error('[WorkflowMap Editorial API] Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Editorial action failed.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
