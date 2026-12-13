import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/security/admin-auth';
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
      branchName?: string;
      feedback?: string;
      rememberInPlaybook?: boolean;
      prNumber?: number;
      prUrl?: string;
    };

    const action = body.action;

    if (action === 'trigger_draft') {
      const dispatch = await GithubEditorialService.dispatchGraph2Draft({
        slug: body.slug,
        query: body.query,
        maxTopics: 1,
      });

      if (!dispatch.ok) {
        return NextResponse.json(
          { success: false, error: dispatch.error || 'Could not start guide drafting.' },
          { status: dispatch.statusCode || 502, headers: NO_STORE_HEADERS }
        );
      }

      return NextResponse.json(
        {
          success: true,
          action: 'trigger_draft',
          message: body.slug
            ? `Drafting "/guides/${body.slug}/" now. Usually takes 1 to 2 minutes. This dashboard refreshes automatically.`
            : 'Drafting the highest-priority queued UK guide now. Usually takes 1 to 2 minutes. This dashboard refreshes automatically.',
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

      const rev = await GithubEditorialService.dispatchGuideRevision({
        branchName,
        slug,
        feedback,
        rememberInPlaybook: Boolean(body.rememberInPlaybook),
      });

      if (!rev.ok) {
        return NextResponse.json(
          { success: false, error: rev.error || 'Could not start AI revision.' },
          { status: rev.statusCode || 502, headers: NO_STORE_HEADERS }
        );
      }

      return NextResponse.json(
        {
          success: true,
          action: 'request_revision',
          slug,
          message: body.rememberInPlaybook
            ? `Applying your edits to "/guides/${slug}/" and saving this preference for future guides. Your preview link will refresh automatically in ~1 minute.`
            : `Applying your edits to "/guides/${slug}/". Your live preview link will refresh automatically in ~1 minute.`,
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
