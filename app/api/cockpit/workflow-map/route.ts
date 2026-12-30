import fs from 'fs';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import { verifyCockpitReader } from '@/lib/security/admin-auth';
import { CockpitJobsService } from '@/lib/agentic-engine/services/cockpit-jobs-service';
import {
  Graph2MemoryService,
  type Graph2MemoryFileKey,
} from '@/lib/agentic-engine/services/graph2-memory-service';
import {
  getGithubEditorialConfig,
  GithubEditorialService,
} from '@/lib/agentic-engine/services/github-editorial-service';
import { SeoStorageService } from '@/lib/agentic-engine/services/seo-storage-service';
import { listAllLiveRoutes } from '@/lib/agentic-engine/tools/live-page-reader';
import type {
  LaunchCohortStatus,
  SeoLaunchCohortRecord,
  SeoTopicQueueRecord,
  SeoTopicQueueStatus,
} from '@/lib/agentic-engine/types';
import type { WorkflowMapGraph2RunTelemetry } from '@/app/cockpit/types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const ALL_QUEUE_STATUSES: SeoTopicQueueStatus[] = [
  'QUEUED',
  'IN_PROGRESS',
  'DUPLICATE_REDIRECT_G1',
  'AWAITING_SIGN_OFF',
  'PUBLISHED',
  'HUMAN_REJECTED',
  'FAILED_COMPLIANCE',
];

const MEMORY_FILE_META: Record<
  Graph2MemoryFileKey,
  { filename: string; title: string; maxTokens: number; governance: 'HUMAN_ONLY' | 'AUTO_DIGEST_PR' }
> = {
  program: {
    filename: 'program.md',
    title: 'Editorial Constitution',
    maxTokens: 800,
    governance: 'HUMAN_ONLY',
  },
  editorialPlaybook: {
    filename: 'editorial-playbook.md',
    title: 'Editorial Playbook',
    maxTokens: 1500,
    governance: 'AUTO_DIGEST_PR',
  },
  legalLessons: {
    filename: 'legal-and-compliance-lessons.md',
    title: 'Legal & Compliance Lessons',
    maxTokens: 1200,
    governance: 'AUTO_DIGEST_PR',
  },
  winningPatterns: {
    filename: 'winning-and-losing-patterns.md',
    title: 'Winning & Losing Patterns',
    maxTokens: 1200,
    governance: 'AUTO_DIGEST_PR',
  },
  topicDecisions: {
    filename: 'topic-decisions-log.md',
    title: 'Topic Decisions Log',
    maxTokens: 1600,
    governance: 'AUTO_DIGEST_PR',
  },
  workflowPostmortems: {
    filename: 'workflow-postmortems.md',
    title: 'Workflow Postmortems',
    maxTokens: 1600,
    governance: 'AUTO_DIGEST_PR',
  },
};

function readLatestGraph2Telemetry(): WorkflowMapGraph2RunTelemetry | null {
  const telemetryPath = path.resolve('data/serp-actions/graph2/latest-run-telemetry.json');
  if (!fs.existsSync(telemetryPath)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(telemetryPath, 'utf-8')) as Partial<WorkflowMapGraph2RunTelemetry>;
    if (!raw.runId || !raw.timestamp) return null;
    return {
      runId: raw.runId,
      timestamp: raw.timestamp,
      dryRun: Boolean(raw.dryRun),
      selectedTopicCount: raw.selectedTopicCount ?? 0,
      readyForPrCount: raw.readyForPrCount ?? 0,
      redirectedToG1Count: raw.redirectedToG1Count ?? 0,
      skippedDuplicateCount: raw.skippedDuplicateCount ?? 0,
      rejectedComplianceCount: raw.rejectedComplianceCount ?? 0,
      totalPatchRetries: raw.totalPatchRetries ?? 0,
    };
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const { error: authError, role } = await verifyCockpitReader(req);
  if (authError) return authError;
  const readOnly = role !== 'admin';

  try {
    const [
      queueItems,
      cohorts,
      pendingGuideReviews,
      activeGraph2Run,
      recentGraph2Runs,
      recentJobs,
      tokenSummary,
    ] = await Promise.all([
      SeoStorageService.fetchTopicQueue({ statuses: ALL_QUEUE_STATUSES, limit: 100 }),
      SeoStorageService.fetchLaunchCohorts(50),
      GithubEditorialService.listPendingGuideReviews(),
      GithubEditorialService.getActiveGraph2Run(),
      GithubEditorialService.listRecentGraph2Runs(8),
      CockpitJobsService.listJobs({ limit: 15, readOnly }),
      CockpitJobsService.getTokenSummary(30, readOnly),
    ]);
    const { canControl: canControlGithub } = getGithubEditorialConfig();

    const memorySnapshot = Graph2MemoryService.loadMemory();
    const graph2LatestRun = readLatestGraph2Telemetry();

    let totalLiveRoutes = 0;
    let totalGuideRoutes = 0;
    let guideRoutesList: string[] = [];
    try {
      const routes = listAllLiveRoutes();
      totalLiveRoutes = routes.length;
      guideRoutesList = routes.filter((r) => r.startsWith('/guides/') && r !== '/guides/');
      totalGuideRoutes = guideRoutesList.length;
    } catch {
      totalLiveRoutes = 0;
      totalGuideRoutes = 0;
      guideRoutesList = [];
    }

    const cohortBySlug = new Map(cohorts.map((c) => [c.slug, c]));
    const queueBySlug = new Map(queueItems.map((q) => [q.slug, q]));
    const publishedGuides = guideRoutesList.map((route) => {
      const slug = route.replace(/^\/guides\/|\/$/g, '');
      const cohort = cohortBySlug.get(slug);
      const q = queueBySlug.get(slug);
      return {
        slug,
        route,
        primaryQuery: cohort?.primary_query || q?.primary_query || slug.replace(/-/g, ' '),
        publishedAt: cohort?.published_at || null,
        cohortStatus: cohort?.cohort_status || 'ESTABLISHED',
        wordCount: cohort?.word_count || null,
        day28Impressions: cohort?.day28_impressions ?? cohort?.day14_impressions ?? cohort?.day7_impressions ?? null,
      };
    });

    const queueByStatus: Record<SeoTopicQueueStatus, number> = {
      QUEUED: 0,
      IN_PROGRESS: 0,
      DUPLICATE_REDIRECT_G1: 0,
      AWAITING_SIGN_OFF: 0,
      PUBLISHED: 0,
      HUMAN_REJECTED: 0,
      FAILED_COMPLIANCE: 0,
    };
    for (const item of queueItems) {
      if (item.status in queueByStatus) {
        queueByStatus[item.status] += 1;
      }
    }

    const cohortsByStatus: Record<LaunchCohortStatus, number> = {
      INCUBATING: 0,
      INDEX_ALERT: 0,
      GRADUATED_TO_G1: 0,
      ARCHIVED: 0,
    };
    for (const c of cohorts) {
      if (c.cohort_status in cohortsByStatus) {
        cohortsByStatus[c.cohort_status] += 1;
      }
    }

    let latestMemoryMs = 0;
    const memoryFiles = (Object.keys(MEMORY_FILE_META) as Graph2MemoryFileKey[]).map((key) => {
      const meta = MEMORY_FILE_META[key];
      const tokens = memorySnapshot.estimatedTokens[key] ?? 0;
      const utilizationPct = Math.min(100, Math.round((tokens / meta.maxTokens) * 100));
      let lastModifiedAt: string | null = null;
      try {
        const stat = fs.statSync(path.join(memorySnapshot.memoryDir, meta.filename));
        lastModifiedAt = stat.mtime.toISOString();
        if (stat.mtimeMs > latestMemoryMs) latestMemoryMs = stat.mtimeMs;
      } catch {
        lastModifiedAt = null;
      }
      return {
        key,
        filename: meta.filename,
        title: meta.title,
        governance: meta.governance,
        tokens,
        maxTokens: meta.maxTokens,
        utilizationPct,
        lastModifiedAt,
      };
    });

    const totalMemoryTokens = memoryFiles.reduce((acc, f) => acc + f.tokens, 0);
    const totalMemoryBudget = memoryFiles.reduce((acc, f) => acc + f.maxTokens, 0);

    return NextResponse.json(
      {
        success: true,
        timestamp: new Date().toISOString(),
        siteIndex: {
          totalLiveRoutes,
          totalGuideRoutes,
        },
        topicQueue: {
          total: queueItems.length,
          byStatus: queueByStatus,
          items: queueItems.slice(0, 20) as SeoTopicQueueRecord[],
        },
        launchCohorts: {
          total: cohorts.length,
          byStatus: cohortsByStatus,
          items: cohorts.slice(0, 12) as SeoLaunchCohortRecord[],
        },
        memory: {
          loadedAt: memorySnapshot.loadedAt,
          latestModifiedAt: latestMemoryMs > 0 ? new Date(latestMemoryMs).toISOString() : null,
          totalTokens: totalMemoryTokens,
          totalBudget: totalMemoryBudget,
          budgetWarnings: memorySnapshot.budgetWarnings,
          files: memoryFiles,
        },
        graph2LatestRun,
        editorial: {
          canControlGithub,
          activeGraph2Run,
          recentGraph2Runs,
          pendingGuideReviews,
        },
        recentJobs,
        tokenSummary,
        publishedGuides,
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        },
      }
    );
  } catch (err: any) {
    console.error('[WorkflowMap API] Error:', err);
    return NextResponse.json(
      {
        success: false,
        error: err?.message || 'Failed to load workflow map telemetry.',
      },
      { status: 500 }
    );
  }
}
