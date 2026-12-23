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
import { BaseCheckpointSaver, END, MemorySaver, Send, START, StateGraph } from '@langchain/langgraph';
import { createDurableCheckpointer } from './checkpointers/supabase-checkpointer';
import { getAiGatewayStats } from '../../ai/gateway';
import { normalizeCanonicalPath } from '../guardrails/seo-blast-radius-guard';
import {
  type SeoOrchestrationResult,
  SeoWorkflowOrchestrator,
} from '../orchestrator/seo-workflow-orchestrator';
import type { SeoAuditContext } from '../agents/seo-architect-agent';
import type { GscFetchResult } from '../services/gsc-client';
import { SafeFs } from '../services/safe-fs';
import { SeoOpportunitySelector } from '../services/seo-opportunity-selector';
import { SeoStorageService } from '../services/seo-storage-service';
import { TopicGapDiscoveryService } from '../services/topic-gap-discovery';
import { emitHandshake } from '@/lib/cockpit/handshakes';
import type { AutonomousSeoActionPackage } from '../types';
import { buildConsolidatedOpportunitySubgraph } from './consolidated-opportunity-subgraph';
import {
  type LangGraphPackageExecutionTrace,
  type LangGraphRunTelemetry,
  type LangGraphSelectionSummary,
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
  let selectionSummary: LangGraphSelectionSummary;
  let routingDecision: string;

  if (state.usePortfolioSelector) {
    const selection = await SeoOpportunitySelector.selectOpportunities(state.gscData.rows, {
      limit: state.limit,
    });
    opportunities = selection.selected.map(pick =>
      SeoOpportunitySelector.toSeoAuditContext(pick)
    );

    const excludedByReason: Record<string, number> = {};
    for (const ex of selection.excluded) {
      excludedByReason[ex.reason] = (excludedByReason[ex.reason] || 0) + 1;
    }

    selectionSummary = {
      mode: 'smart_select',
      rawQueries: selection.stats.rawRows,
      cleanedQueries: selection.stats.cleanedRows,
      uniquePagesEvaluated: selection.stats.uniquePagesEvaluated,
      qualifiedCandidates: selection.stats.qualifiedCandidates,
      selectedCount: selection.stats.selectedCount,
      excludedCount: selection.stats.excludedCount,
      excludedByReason,
      selectedDetails: selection.selected.map(pick => ({
        canonicalRoute: pick.canonicalRoute,
        primaryQuery: pick.primaryQuery,
        slotType: pick.slotType,
        diagnosis: pick.diagnosis,
        weightedPosition: pick.weightedPosition,
        totalImpressions: pick.totalImpressions,
        totalClicks: pick.totalClicks,
        observedCtrPct: pick.observedCtrPct,
        expectedCtrPct: pick.expectedCtrPct,
        opportunityScore: pick.opportunityScore,
      })),
    };

    routingDecision = `smart_select: ${opportunities.length} selected (${selection.stats.uniquePagesEvaluated} unique pages, ${selection.stats.qualifiedCandidates} qualified, ${selection.stats.excludedCount} excluded, limit=${state.limit})`;
  } else {
    opportunities = SeoWorkflowOrchestrator.extractOpportunities(
      state.gscData.rows,
      state.limit
    );
    selectionSummary = {
      mode: 'legacy',
      rawQueries: state.gscData.rows.length,
      cleanedQueries: state.gscData.rows.length,
      uniquePagesEvaluated: new Set(opportunities.map(o => o.targetUrl || o.query)).size,
      qualifiedCandidates: opportunities.length,
      selectedCount: opportunities.length,
      excludedCount: Math.max(0, state.gscData.rows.length - opportunities.length),
      excludedByReason: {},
      selectedDetails: opportunities.map(opp => ({
        canonicalRoute: normalizeCanonicalPath(opp.targetUrl || '/'),
        primaryQuery: opp.query,
        slotType: 'LEGACY',
        diagnosis: opp.position >= 10.5 ? 'STRIKING_DISTANCE' : 'SNIPPET_UNDERPERFORMER',
        weightedPosition: opp.position,
        totalImpressions: opp.impressions,
        totalClicks: opp.clicks,
        observedCtrPct: opp.ctr,
        expectedCtrPct: opp.ctr,
        opportunityScore: opp.impressions,
      })),
    };
    routingDecision = `extracted ${opportunities.length} opportunities (limit=${state.limit})`;
  }

  return {
    opportunities,
    selectionSummary,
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
        criticReviewed: false,
        gateDecision: null,
        branchError: null,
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
  const stagedTelemetryPath = path.join(STAGING_DIR, 'latest-run-telemetry.json');

  const nodeRuns = {
    seo_strategist_writer: 0,
    deterministic_safety_gate: 0,
    adversarial_seo_critic: 0,
    hitl_risk_gate: 0,
    finalize_package: 0,
  };
  let selfCorrections = 0;
  for (const ev of state.traceEvents) {
    if (ev.node in nodeRuns) {
      nodeRuns[ev.node as keyof typeof nodeRuns]++;
    }
    if (ev.node === 'deterministic_safety_gate' && ev.routingDecision?.startsWith('RETRY')) {
      selfCorrections++;
    }
  }

  const criticVerdicts = {
    approvedAsIs: 0,
    counterPlanRecommended: 0,
    vetoDestructive: 0,
  };
  for (const pkg of sortedPackages) {
    const verdict = pkg.adversarialReview?.verdict;
    if (verdict === 'APPROVED_AS_IS') criticVerdicts.approvedAsIs++;
    else if (verdict === 'COUNTER_PLAN_RECOMMENDED') criticVerdicts.counterPlanRecommended++;
    else if (verdict === 'VETO_DESTRUCTIVE') criticVerdicts.vetoDestructive++;
  }

  const livePagesRead = sortedPackages.filter(p =>
    Boolean(p.seoTechnicalBrief.livePageSnapshot?.exists)
  ).length;
  const avgAntiAiScore =
    sortedPackages.length > 0
      ? Math.round(
          (sortedPackages.reduce((acc, p) => acc + p.antiAiQuality.authenticityScore, 0) /
            sortedPackages.length) *
            10
        ) / 10
      : 0;

  const perPackage: LangGraphPackageExecutionTrace[] = sortedPackages.map((pkg, idx) => {
    const pkgOrderIdx = extractPackageOrderIndex(pkg.id);
    const oppIdx = Number.isFinite(pkgOrderIdx) && pkgOrderIdx > 0 ? pkgOrderIdx - 1 : idx;
    const pkgTraces = state.traceEvents.filter(e => e.opportunityIndex === oppIdx);
    const liveSnap = pkg.seoTechnicalBrief.livePageSnapshot;
    const maxRev = pkgTraces.reduce(
      (m, e) => (typeof e.revisionCount === 'number' && e.revisionCount > m ? e.revisionCount : m),
      0
    );
    return {
      packageId: pkg.id,
      query: pkg.query,
      canonicalRoute: normalizeCanonicalPath(pkg.seoTechnicalBrief.targetCanonicalUrl),
      steps: pkgTraces.map(e => e.node),
      revisions: maxRev,
      criticVerdict: pkg.adversarialReview?.verdict || 'NOT_RUN',
      criticSummary:
        pkg.adversarialReview?.executiveSummary ||
        pkg.tradeOffSummary?.whyTriggered ||
        'Passed deterministic gates.',
      livePageH1: liveSnap?.exists ? liveSnap.h1 : null,
      livePageH2Count: liveSnap?.exists ? liveSnap.h2Headings.length : 0,
      livePageFaqCount: liveSnap?.exists ? liveSnap.existingFaqQuestions.length : 0,
    };
  });

  const aggregateDurationMs = Date.now() - startedAt;
  const telemetry: LangGraphRunTelemetry = {
    runId: state.runId,
    timestamp: state.timestamp,
    engine: 'LangGraph 2-Agent + Deterministic Gate',
    subgraphNodeCount: 5,
    gsc: {
      source: state.gscData.source,
      startDate: state.gscData.startDate,
      endDate: state.gscData.endDate,
      totalQueries: state.gscData.rows.length,
      totalClicks: state.gscData.totalClicks,
      totalImpressions: state.gscData.totalImpressions,
    },
    selection: state.selectionSummary,
    execution: {
      totalTransitions: state.traceEvents.length + 1,
      totalDurationMs:
        Date.now() - new Date(state.timestamp).getTime() || aggregateDurationMs,
      nodeRuns,
      selfCorrections,
      criticVerdicts,
      livePagesRead,
      validatedCount: passedCount,
      rejectedCount: failedCount,
      avgAntiAiScore,
      perPackage,
    },
    aiGateway: getAiGatewayStats(),
  };

  let persistSummary = 'persist=skipped(dry_run)';
  if (!state.dryRun) {
    SafeFs.writeFileSyncSafe(stagedJsonPath, JSON.stringify(sortedPackages, null, 2), 'utf-8');
    SafeFs.writeFileSyncSafe(stagedTelemetryPath, JSON.stringify(telemetry, null, 2), 'utf-8');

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
    const persisted = await SeoStorageService.persistRun(
      state.runId,
      state.gscData.source,
      metrics,
      sortedPackages,
      false,
      telemetry
    );
    if (persisted.supabaseSuccess) {
      persistSummary = 'persist=supabase_ok';
    } else {
      persistSummary = 'persist=SUPABASE_FAILED';
      console.error(
        `[Graph1][aggregate_and_stage] Supabase persistence FAILED for run ${state.runId}: ${sortedPackages.length} package(s) exist only in staging files. Check seo_autonomous_actions schema.`
      );
    }
  }

  // Graph 1 -> Graph 2 Handoff: detect unmapped UK "Missing topic" queries and enqueue into seo_topic_queue
  let handoffSummary = 'handoff=0';
  try {
    const existingQueue = await SeoStorageService.fetchTopicQueue({
      statuses: ['QUEUED', 'IN_PROGRESS', 'DUPLICATE_REDIRECT_G1', 'AWAITING_SIGN_OFF', 'PUBLISHED', 'HUMAN_REJECTED', 'FAILED_COMPLIANCE'],
      limit: 200,
    });
    const discovery = TopicGapDiscoveryService.discoverMissingTopicsFromGsc(state.gscData.rows, {
      runId: state.runId,
      existingQueue,
      maxCandidates: 5,
    });
    if (discovery.candidates.length > 0) {
      const enqueueRes = await SeoStorageService.enqueueMissingTopics(discovery.candidates, {
        dryRun: state.dryRun,
      });
      handoffSummary = `handoff=${enqueueRes.enqueued}/${discovery.candidates.length}(${enqueueRes.backend})`;

      // Emit seo.gap_topic handshakes to the Content segment. Idempotency key
      // ties each handshake to the (query, windowEnd) pair so a repeat run on
      // the same GSC window is a no-op (engineering-standards §9).
      if (!state.dryRun) {
        const windowEnd = state.gscData.endDate;
        const windowStart = state.gscData.startDate;
        for (const candidate of discovery.candidates) {
          try {
            await emitHandshake({
              kind: 'seo.gap_topic',
              idempotencyKey: `seo.gap_topic:${candidate.primary_query}:${windowEnd}`,
              payload: {
                query: candidate.primary_query,
                impressions: candidate.impressions_28d,
                position: 0, // not stored on candidate; 0 marks unknown
                windowStart,
                windowEnd,
              },
              producerJobId: state.runId,
            });
          } catch (emitErr) {
            console.warn(
              '[Graph1->Content handshake] seo.gap_topic emit failed (non-fatal):',
              emitErr
            );
          }
        }
      }
    }
  } catch (handoffErr) {
    console.warn('[Graph1->Graph2 Handoff] Non-fatal error while enqueueing missing topics:', handoffErr);
    handoffSummary = 'handoff=error_nonfatal';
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
    telemetry,
    traceEvents: [
      {
        node: 'aggregate_and_stage',
        durationMs: aggregateDurationMs,
        routingDecision: state.dryRun
          ? `dry_run=true (${passedCount} VALIDATED, ${failedCount} REJECTED, ${handoffSummary})`
          : `${persistSummary} (${passedCount} VALIDATED, ${failedCount} REJECTED, ${handoffSummary})`,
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
export function buildSeoWorkflowGraph(checkpointer: BaseCheckpointSaver = new MemorySaver()) {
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
  checkpointer?: BaseCheckpointSaver;
}

export interface LangGraphSeoExecutionOutput {
  result: SeoOrchestrationResult;
  traceEvents: LangGraphTraceEvent[];
  threadId: string;
  telemetry: LangGraphRunTelemetry | null;
}

/**
 * Non-interactive helper returning the exact `SeoOrchestrationResult` contract
 * plus structured LangGraph execution trace events.
 */
export async function executeLangGraphSeoWorkflow(
  gscData: GscFetchResult,
  options?: LangGraphSeoWorkflowOptions
): Promise<LangGraphSeoExecutionOutput> {
  if (options?.enableHitl) {
    // This non-interactive helper has no resume loop; an interrupt would leave `result` null.
    // Interactive review: `npx tsx scripts/sentinel/run-seo-langgraph.ts --hitl`.
    // Unattended runs: HIGH_RISK packages are never auto-applied (path B is LOW_RISK-only);
    // the Cockpit Apply action is the human gate for everything else.
    throw new Error(
      'executeLangGraphSeoWorkflow does not support enableHitl. Use scripts/sentinel/run-seo-langgraph.ts --hitl for interactive review.'
    );
  }
  const checkpointer =
    options?.checkpointer ?? createDurableCheckpointer({ dryRun: options?.dryRun }).checkpointer;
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
    telemetry: finalState.telemetry ?? null,
  };
}
