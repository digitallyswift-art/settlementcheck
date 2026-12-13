import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/security/admin-auth';
import { Graph2MemoryService, type Graph2MemoryFileKey } from '@/lib/agentic-engine/services/graph2-memory-service';
import { SeoStorageService } from '@/lib/agentic-engine/services/seo-storage-service';
import { listAllLiveRoutes } from '@/lib/agentic-engine/tools/live-page-reader';
import type {
  LaunchCohortStatus,
  SeoLaunchCohortRecord,
  SeoTopicQueueRecord,
  SeoTopicQueueStatus,
} from '@/lib/agentic-engine/types';

export const dynamic = 'force-dynamic';

const ALL_QUEUE_STATUSES: SeoTopicQueueStatus[] = [
  'QUEUED',
  'IN_PROGRESS',
  'DUPLICATE_REDIRECT_G1',
  'AWAITING_SIGN_OFF',
  'PUBLISHED',
  'HUMAN_REJECTED',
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

export async function GET(req: NextRequest) {
  const authError = await verifyAdminRequest(req);
  if (authError) return authError;

  try {
    const [queueItems, cohorts] = await Promise.all([
      SeoStorageService.fetchTopicQueue({ statuses: ALL_QUEUE_STATUSES, limit: 100 }),
      SeoStorageService.fetchLaunchCohorts(50),
    ]);

    const memorySnapshot = Graph2MemoryService.loadMemory();

    let totalLiveRoutes = 0;
    let totalGuideRoutes = 0;
    try {
      const routes = listAllLiveRoutes();
      totalLiveRoutes = routes.length;
      totalGuideRoutes = routes.filter((r) => r.startsWith('/guides/') && r !== '/guides/').length;
    } catch {
      totalLiveRoutes = 0;
      totalGuideRoutes = 0;
    }

    const queueByStatus: Record<SeoTopicQueueStatus, number> = {
      QUEUED: 0,
      IN_PROGRESS: 0,
      DUPLICATE_REDIRECT_G1: 0,
      AWAITING_SIGN_OFF: 0,
      PUBLISHED: 0,
      HUMAN_REJECTED: 0,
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

    const memoryFiles = (Object.keys(MEMORY_FILE_META) as Graph2MemoryFileKey[]).map((key) => {
      const meta = MEMORY_FILE_META[key];
      const tokens = memorySnapshot.estimatedTokens[key] ?? 0;
      const utilizationPct = Math.min(100, Math.round((tokens / meta.maxTokens) * 100));
      return {
        key,
        filename: meta.filename,
        title: meta.title,
        governance: meta.governance,
        tokens,
        maxTokens: meta.maxTokens,
        utilizationPct,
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
          items: cohorts.slice(0, 10) as SeoLaunchCohortRecord[],
        },
        memory: {
          loadedAt: memorySnapshot.loadedAt,
          totalTokens: totalMemoryTokens,
          totalBudget: totalMemoryBudget,
          budgetWarnings: memorySnapshot.budgetWarnings,
          files: memoryFiles,
        },
        graph2Phases: [
          {
            id: '2A',
            label: 'Phase 2A · Memory, Queue & Handoff',
            status: 'COMPLETE',
            detail: 'Karpathy .md files, Supabase topic queue & launch cohorts schema, dedupe & Graph 1 handoff.',
          },
          {
            id: '2A.5',
            label: 'Phase 2A.5 · Cockpit Workflow Map',
            status: 'COMPLETE',
            detail: 'Live multi-graph topology, handoff connectors, queue & memory inspection.',
          },
          {
            id: '2B',
            label: 'Phase 2B · Agents, Grounding & TSX Renderer',
            status: 'COMPLETE',
            detail: 'GOV.UK Search API grounding, Research/Draft/Critic agents, file-per-guide registry & deterministic TSX.',
          },
          {
            id: '2C',
            label: 'Phase 2C · Compiled LangGraph 2',
            status: 'COMPLETE',
            detail: 'StateGraph orchestration, targeted field-level compliance retries & CLI runner.',
          },
          {
            id: '2D',
            label: 'Phase 2D · GitHub Actions & 3 Learning Loops',
            status: 'COMPLETE',
            detail: 'Scheduled Graph 2 PRs, Post-PR Diff Learner → Auto-Digest PR, Day 0/7/14/28 cohort learner.',
          },
        ],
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
