/**
 * LangGraph Parent SEO Workflow Graph
 *
 * Demonstrates:
 * - `StateGraph` parent orchestrating a compiled subgraph (`opportunity_subgraph`)
 * - Parallel map-reduce fan-out via LangGraph's `Send` API
 * - `MemorySaver` checkpointer with configurable `thread_id` (swappable for `@langchain/langgraph-checkpoint-postgres`)
 * - Deterministic fan-in sorting by `opportunityIndex`
 * - Exact `SeoOrchestrationResult` contract parity with `SeoWorkflowOrchestrator.executeDualAgentWorkflow`
 */

import path from 'path';
import { END, MemorySaver, Send, START, StateGraph } from '@langchain/langgraph';
import {
  type SeoOrchestrationResult,
  SeoWorkflowOrchestrator,
} from '../orchestrator/seo-workflow-orchestrator';
import type { SeoAuditContext } from '../agents/seo-architect-agent';
import type { GscFetchResult } from '../services/gsc-client';
import { SafeFs } from '../services/safe-fs';
import { SeoOpportunitySelector } from '../services/seo-opportunity-selector';
import { SeoStorageService } from '../services/seo-storage-service';
import type { AutonomousSeoActionPackage } from '../types';
import { buildConsolidatedOpportunitySubgraph } from './consolidated-opportunity-subgraph';
import {
  type LangGraphTraceEvent,
  SeoWorkflowState,
  type SeoWorkflowStateType,
} from './state';

const STAGING_DIR = path.resolve('data/serp-actions/staging');

function extractPackageOrderIndex(pkgId: string): number {
  const match = pkgId.match(/_(\d+)$/);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

async function pullAndClusterNode(
  state: SeoWorkflowStateType
): Promise<Partial<SeoWorkflowStateType>> {
  const startedAt = Date.now();

  let opportunities: SeoAuditContext[];
  let routingDecision: string;

  if (state.usePortfolioSelector) {
    const selection = await SeoOpportunitySelector.selectOpportunities(state.gscData.rows, {
      limit: state.limit,
    });
    opportunities = selection.selected.map(pick =>
      SeoOpportunitySelector.toSeoAuditContext(pick)
    );
    routingDecision = `smart_select: ${opportunities.length} selected (${selection.stats.uniquePagesEvaluated} unique pages, ${selection.stats.qualifiedCandidates} qualified, ${selection.stats.excludedCount} excluded, limit=${state.limit})`;
  } else {
    opportunities = SeoWorkflowOrchestrator.extractOpportunities(
      state.gscData.rows,
      state.limit
    );
    routingDecision = `extracted ${opportunities.length} opportunities (limit=${state.limit})`;
  }

  return {
    opportunities,
    traceEvents: [
      {
        node: 'pull_and_cluster',
        durationMs: Date.now() - startedAt,
        routingDecision,
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

function fanOutOpportunities(state: SeoWorkflowStateType): Send[] | 'aggregate_and_stage' {
  if (!state.opportunities || state.opportunities.length === 0) {
    return 'aggregate_and_stage';
  }

  return state.opportunities.map(
    (opp, idx) =>
      new Send('opportunity_subgraph', {
        subRunId: state.runId,
        subTimestamp: state.timestamp,
        opportunityIndex: idx,
        subEnableHitl: state.enableHitl,
        subMaxRevisions: state.maxRevisions,
        subSimulateInvalidFirstPass: state.simulateInvalidFirstPass,
        opportunity: opp,
        packages: [],
        traceEvents: [],
        revisionFeedback: [],
        revisionCount: 0,
        counterApplied: false,
      })
  );
}

async function aggregateAndStageNode(
  state: SeoWorkflowStateType
): Promise<Partial<SeoWorkflowStateType>> {
  const startedAt = Date.now();

  // Sort parallel Send outputs deterministically by original opportunity index
  const sortedPackages: AutonomousSeoActionPackage[] = [...state.packages].sort(
    (a, b) => extractPackageOrderIndex(a.id) - extractPackageOrderIndex(b.id)
  );

  const passedCount = sortedPackages.filter(p => p.status === 'VALIDATED').length;
  const failedCount = sortedPackages.length - passedCount;

  const stagedJsonPath = path.join(STAGING_DIR, 'latest-staged-actions.json');
  const stagedMarkdownPath = path.join(STAGING_DIR, 'latest-staged-actions.md');

  if (!state.dryRun) {
    SafeFs.writeFileSyncSafe(stagedJsonPath, JSON.stringify(sortedPackages, null, 2), 'utf-8');

    const markdownContent = SeoWorkflowOrchestrator.formatMarkdownStagingDigest(
      state.runId,
      state.timestamp,
      sortedPackages,
      state.gscData.source
    );
    SafeFs.writeFileSyncSafe(stagedMarkdownPath, markdownContent, 'utf-8');

    const metrics = {
      totalQueries: state.gscData.rows.length,
      totalImpressions: state.gscData.totalImpressions,
      totalClicks: state.gscData.totalClicks,
      avgCtr:
        state.gscData.totalImpressions > 0
          ? Math.round((state.gscData.totalClicks / state.gscData.totalImpressions) * 10000) / 100
          : 0,
      avgPosition:
        state.gscData.rows.length > 0
          ? Math.round(
              (state.gscData.rows.reduce((acc, r) => acc + r.position, 0) /
                state.gscData.rows.length) *
                10
            ) / 10
          : 0,
    };

    const { SeoActuatorService } = await import('../services/seo-actuator-service');
    SeoActuatorService.stageRuntimePackages(sortedPackages);
    await SeoStorageService.persistRun(
      state.runId,
      state.gscData.source,
      metrics,
      sortedPackages,
      false
    );
  }

  const result: SeoOrchestrationResult = {
    runId: state.runId,
    timestamp: state.timestamp,
    totalOpportunitiesProcessed: sortedPackages.length,
    packagesCreated: sortedPackages,
    stagedJsonPath,
    stagedMarkdownPath,
    validationStatus: {
      allPassed: failedCount === 0,
      totalPassed: passedCount,
      totalFailed: failedCount,
    },
  };

  return {
    result,
    traceEvents: [
      {
        node: 'aggregate_and_stage',
        durationMs: Date.now() - startedAt,
        routingDecision: state.dryRun
          ? `dry_run=true (${passedCount} VALIDATED, ${failedCount} REJECTED)`
          : `persisted (${passedCount} VALIDATED, ${failedCount} REJECTED)`,
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

/**
 * Builds and compiles the parent LangGraph SEO workflow with an attached `MemorySaver`.
 * To persist checkpoints across processes in Supabase/Postgres later, swap `MemorySaver`
 * for `PostgresSaver` from `@langchain/langgraph-checkpoint-postgres`.
 */
export function buildSeoWorkflowGraph(checkpointer: MemorySaver = new MemorySaver()) {
  const opportunitySubgraph = buildConsolidatedOpportunitySubgraph();

  return new StateGraph(SeoWorkflowState)
    .addNode('pull_and_cluster', pullAndClusterNode)
    .addNode('opportunity_subgraph', opportunitySubgraph)
    .addNode('aggregate_and_stage', aggregateAndStageNode)
    .addEdge(START, 'pull_and_cluster')
    .addConditionalEdges('pull_and_cluster', fanOutOpportunities, [
      'opportunity_subgraph',
      'aggregate_and_stage',
    ])
    .addEdge('opportunity_subgraph', 'aggregate_and_stage')
    .addEdge('aggregate_and_stage', END)
    .compile({ checkpointer });
}

export interface LangGraphSeoWorkflowOptions {
  limit?: number;
  dryRun?: boolean;
  enableHitl?: boolean;
  maxRevisions?: number;
  threadId?: string;
  simulateInvalidFirstPass?: boolean;
  usePortfolioSelector?: boolean;
}

export interface LangGraphSeoExecutionOutput {
  result: SeoOrchestrationResult;
  traceEvents: LangGraphTraceEvent[];
  threadId: string;
}

/**
 * Non-interactive helper returning the exact `SeoOrchestrationResult` contract
 * plus structured LangGraph execution trace events.
 */
export async function executeLangGraphSeoWorkflow(
  gscData: GscFetchResult,
  options?: LangGraphSeoWorkflowOptions
): Promise<LangGraphSeoExecutionOutput> {
  const checkpointer = new MemorySaver();
  const graph = buildSeoWorkflowGraph(checkpointer);
  const runId = `langgraph_${Date.now()}`;
  const timestamp = new Date().toISOString();
  const threadId = options?.threadId || `seo_run_${Date.now()}`;

  const finalState = await graph.invoke(
    {
      runId,
      timestamp,
      gscData,
      limit: options?.limit ?? 6,
      dryRun: options?.dryRun ?? false,
      enableHitl: options?.enableHitl ?? false,
      maxRevisions: options?.maxRevisions ?? 2,
      simulateInvalidFirstPass: options?.simulateInvalidFirstPass ?? false,
      usePortfolioSelector: options?.usePortfolioSelector ?? true,
    },
    { configurable: { thread_id: threadId } }
  );

  if (!finalState.result) {
    throw new Error('LangGraph SEO workflow completed without producing a result.');
  }

  return {
    result: finalState.result,
    traceEvents: finalState.traceEvents,
    threadId,
  };
}
