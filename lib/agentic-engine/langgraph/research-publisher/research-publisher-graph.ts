/**
 * Graph 2 — Research & New Page Publisher (Parent LangGraph Orchestrator)
 *
 * Coordinates:
 * 1. `load_memory_and_queue`: Loads Karpathy `.md` memory, live site index, and `seo_topic_queue`.
 * 2. `select_topics`: Picks up to 2 highest-priority `QUEUED` topics (or an explicit `--slug`).
 * 3. `topic_publisher_subgraph` (fan-out via `Send`): Dedupe -> Research -> Draft ->
 *    Compliance/Critic Gate -> Loop 1 Surgical Patch (max 2 retries) -> Deterministic TSX Renderer.
 * 4. `stage_pr_metadata_and_telemetry`: Stages review-required PR metadata (`needs-human-signoff`)
 *    and run telemetry to `data/serp-actions/graph2/`.
 *
 * Governance invariants:
 * - Hard-capped at max 2 new guides per run.
 * - Never auto-merges; every guide PR carries `needs-human-signoff`.
 * - Never mutates `data/agent-memory/graph2/program.md`.
 */

import path from 'path';
import { BaseCheckpointSaver, END, interrupt, MemorySaver, Send, START, StateGraph } from '@langchain/langgraph';
import { STATUTORY_RATES_2026_27 } from '@/lib/statutory-rates';
import {
  createDurableCheckpointer,
  loadGraph2SubgraphResumeState,
  type Graph2SubgraphResumeSeed,
} from '../checkpointers/supabase-checkpointer';
import { Graph2MemoryService } from '../../services/graph2-memory-service';
import { SafeFs } from '../../services/safe-fs';
import { SeoStorageService } from '../../services/seo-storage-service';
import { buildSiteTopicIndex } from '../../tools/live-page-reader';
import { emitHandshake } from '@/lib/cockpit/handshakes';
import type { SeoTopicQueueRecord, SeoTopicQueueStatus } from '../../types';
import {
  type Graph2PrMetadata,
  type Graph2RunSummary,
  ResearchPublisherParentState,
  type ResearchPublisherParentStateType,
  type TopicPublisherOutcome,
} from './state';
import { buildTopicPublisherSubgraph } from './topic-publisher-subgraph';

const GRAPH2_STAGING_DIR = path.resolve('data/serp-actions/graph2');
const ALL_QUEUE_STATUSES: SeoTopicQueueStatus[] = [
  'QUEUED',
  'IN_PROGRESS',
  'DUPLICATE_REDIRECT_G1',
  'AWAITING_SIGN_OFF',
  'PUBLISHED',
  'HUMAN_REJECTED',
  'FAILED_COMPLIANCE',
];

async function loadMemoryAndQueueNode(
  state: ResearchPublisherParentStateType
): Promise<Partial<ResearchPublisherParentStateType>> {
  const startedAt = Date.now();
  const memory = Graph2MemoryService.loadMemory();
  const siteIndex = buildSiteTopicIndex();
  const queueSnapshot = await SeoStorageService.fetchTopicQueue({
    statuses: ALL_QUEUE_STATUSES,
    limit: 100,
  });

  const queuedCount = queueSnapshot.filter((r) => r.status === 'QUEUED').length;
  const recentComplianceFailures = Graph2MemoryService.buildComplianceFailureBullets(queueSnapshot);
  const failureLessonCount = recentComplianceFailures
    ? recentComplianceFailures.split('\n').filter(Boolean).length
    : 0;
  const enrichedMemory = recentComplianceFailures
    ? { ...memory, recentComplianceFailures }
    : memory;

  return {
    memory: enrichedMemory,
    siteIndex,
    queueSnapshot,
    traceEvents: [
      {
        node: 'load_memory_and_queue',
        durationMs: Date.now() - startedAt,
        routingDecision: `loaded ${siteIndex.length} live routes, ${queueSnapshot.length} queue rows (${queuedCount} QUEUED), ${failureLessonCount} auto-learned compliance trap(s), ${memory.budgetWarnings.length} memory warnings`,
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

async function selectTopicsNode(
  state: ResearchPublisherParentStateType
): Promise<Partial<ResearchPublisherParentStateType>> {
  const startedAt = Date.now();
  const hardCappedMax = Math.min(Math.max(1, state.maxTopics || 1), 2);
  const nowMs = Date.now();

  let selectedTopics: SeoTopicQueueRecord[] = [];
  let routingDecision = '';

  const seed = state.resumeSeed as Graph2SubgraphResumeSeed | null;
  if (seed?.topic) {
    selectedTopics = [seed.topic as unknown as SeoTopicQueueRecord];
    routingDecision = `resumed "${selectedTopics[0].slug}" at ${seed.resumeStage} from checkpoint ${seed.sourceCheckpointId.slice(0, 12)} (thread ${seed.sourceThreadId})`;
  } else if (state.targetSlug) {
    const cleanSlug = state.targetSlug.trim().toLowerCase().replace(/^\/+|\/+$/g, '');
    const existing = state.queueSnapshot.find((r) => r.slug.toLowerCase() === cleanSlug);
    if (existing) {
      selectedTopics = [existing];
      routingDecision = `selected explicit queued slug "${cleanSlug}" (status=${existing.status})`;
    } else {
      const slugWords = cleanSlug.replace(/-/g, ' ').trim();
      const inferredQuery =
        state.targetQuery?.trim() || (/\buk\b/i.test(slugWords) ? slugWords : `${slugWords} uk`);
      selectedTopics = [
        {
          slug: cleanSlug,
          primary_query: inferredQuery,
          supporting_queries: [inferredQuery],
          source: 'manual',
          impressions_28d: 0,
          clicks_28d: 0,
          lead_value_score: 1.0,
          priority_score: 100,
          status: 'QUEUED',
          run_id: state.runId,
          decision_reason: 'Manual seed invocation via Graph 2 CLI / workflow_dispatch.',
        },
      ];
      routingDecision = `constructed manual seed topic "${cleanSlug}" (query="${inferredQuery}")`;
    }
  } else {
    selectedTopics = state.queueSnapshot
      .filter((row) => {
        const isExpiredLease =
          row.status === 'IN_PROGRESS' &&
          Boolean(row.lease_expires_at) &&
          new Date(row.lease_expires_at!).getTime() <= nowMs;
        if (row.status !== 'QUEUED' && !isExpiredLease) return false;
        if (row.suppressed_until && new Date(row.suppressed_until).getTime() > nowMs) {
          return false;
        }
        return true;
      })
      .sort((a, b) => (b.priority_score || 0) - (a.priority_score || 0))
      .slice(0, hardCappedMax);

    routingDecision = `selected ${selectedTopics.length} QUEUED topic(s) (cap=${hardCappedMax})`;
  }

  return {
    selectedTopics,
    traceEvents: [
      {
        node: 'select_topics',
        durationMs: Date.now() - startedAt,
        routingDecision,
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

function fanOutSelectedTopics(
  state: ResearchPublisherParentStateType
): Send[] | 'stage_pr_metadata_and_telemetry' {
  if (!state.selectedTopics || state.selectedTopics.length === 0 || !state.memory) {
    return 'stage_pr_metadata_and_telemetry';
  }

  const seed = state.resumeSeed as Graph2SubgraphResumeSeed | null;

  return state.selectedTopics.map((topic) => {
    const matchesSeed =
      Boolean(seed) &&
      typeof seed?.topic?.slug === 'string' &&
      seed.topic.slug.toLowerCase() === topic.slug.toLowerCase();

    return new Send('topic_publisher_subgraph', {
      runId: state.runId,
      topic,
      siteIndex: state.siteIndex,
      existingQueue: state.queueSnapshot,
      memory: state.memory!,
      maxPatchRetries: state.maxPatchRetries,
      maxCriticRetries: state.maxCriticRetries,
      maxVerifyRetries: state.maxVerifyRetries,
      dryRun: state.dryRun,
      skipLiveGovUkFetch: state.skipLiveGovUkFetch,
      resumeStage: matchesSeed && seed ? seed.resumeStage : 'none',
      humanGuidance: state.humanGuidance ?? null,
      dedupeResult: null,
      researchBrief: matchesSeed && seed ? (seed.researchBrief as any) : null,
      draft: matchesSeed && seed ? (seed.draft as any) : null,
      deterministicAudit: matchesSeed && seed ? (seed.deterministicAudit as any) : null,
      criticVerdict: matchesSeed && seed ? (seed.criticVerdict as any) : null,
      // Always start resumed runs with fresh retry budgets and clean error/outcome channels
      patchAttempts: 0,
      deterministicPatchAttempts: 0,
      criticPatchAttempts: 0,
      verifyPatchAttempts: 0,
      lastPatchSource: matchesSeed && seed ? seed.inferredPatchSource : null,
      verifyErrors: matchesSeed && seed ? seed.verifyErrors : [],
      verifyPatchInstructions: matchesSeed && seed ? (seed.verifyPatchInstructions as any) : [],
      branchError: null,
      renderedBundle: null,
      outcomes: [],
      traceEvents: [],
    });
  });
}

function buildPrMetadata(runId: string, readyOutcomes: TopicPublisherOutcome[]): Graph2PrMetadata | null {
  if (readyOutcomes.length === 0) return null;

  const dateTag = new Date().toISOString().slice(0, 10);
  const firstSlug = readyOutcomes[0].slug.slice(0, 42);
  const branchName =
    readyOutcomes.length === 1
      ? `graph2/new-guide-${dateTag}-${firstSlug}`
      : `graph2/new-guides-${dateTag}-${readyOutcomes.length}-topics`;

  const prTitle =
    readyOutcomes.length === 1
      ? `feat(guides): publish "${readyOutcomes[0].slug}" [Graph 2 · Human Sign-Off Required]`
      : `feat(guides): publish ${readyOutcomes.length} new UK guides [Graph 2 · Human Sign-Off Required]`;

  const filesWritten: string[] = [];
  const lines: string[] = [
    '## Graph 2 — Research & New Page Publisher (Human Sign-Off Required)',
    '',
    `- **Run ID**: \`${runId}\``,
    `- **Governance**: Review-required PR (\`needs-human-signoff\`). **Never auto-merged.**`,
    `- **Post-Merge Automation**: Merging this PR triggers Loop 2 (Post-PR Diff Learner + Day 0 \`seo_launch_cohorts\` baseline + IndexNow ping).`,
    '',
    '### Generated Guide(s)',
    '',
  ];

  for (const item of readyOutcomes) {
    if (item.pageRelativePath) filesWritten.push(item.pageRelativePath);
    if (item.registryRelativePath) filesWritten.push(item.registryRelativePath);

    lines.push(`#### \`/guides/${item.slug}/\``);
    lines.push(`- **Primary Query**: ${item.primaryQuery}`);
    lines.push(`- **Archetype**: \`${item.archetype || 'STATUTORY_EXPLAINER'}\``);
    lines.push(`- **Word Count**: ${item.wordCount ?? 'N/A'} | **Anti-AI Score**: ${item.authenticityScore ?? 'N/A'}/100 | **Critic**: ${item.criticDecision || 'N/A'} (${item.criticScore ?? 'N/A'}/100)`);
    lines.push(`- **Loop 1 Surgical Patch Attempts**: ${item.patchAttempts}`);
    lines.push(`- **Files**: \`${item.pageRelativePath}\`, \`${item.registryRelativePath}\``);
    if (item.legalRiskNotes.length > 0) {
      lines.push('- **Legal Review Notes**:');
      for (const note of item.legalRiskNotes) {
        lines.push(`  - ${note}`);
      }
    }
    lines.push('');
  }

  lines.push('### Human Reviewer Checklist (SRA / CMA / UK Statute)');
  const rates = STATUTORY_RATES_2026_27;
  lines.push(
    `- [ ] Verify statutory figures match April 2026 caps (£${rates.weeklyCapGB}/wk GB, £${rates.weeklyCapNI}/wk NI, £${rates.taxFreeLimit.toLocaleString('en-GB')} s.403 ITEPA 2003, £${rates.compensatoryAwardLimitGB.toLocaleString('en-GB')} compensatory cap GB).`
  );
  lines.push('- [ ] Confirm no implied legal advice, no guaranteed payout claims, and accurate s.203(3) ERA 1996 framing.');
  lines.push('- [ ] Check UK English tone, zero em dashes, and internal trailing-slash links.');
  lines.push('- [ ] Edit copy directly on this branch if needed (Loop 2 will learn from your diff after merge).');

  return {
    branchName,
    prTitle,
    prBodyMarkdown: lines.join('\n'),
    labels: ['graph-2-new-guide', 'needs-human-signoff'],
    filesWritten,
    readySlugs: readyOutcomes.map((o) => o.slug),
  };
}

async function stagePrMetadataAndTelemetryNode(
  state: ResearchPublisherParentStateType
): Promise<Partial<ResearchPublisherParentStateType>> {
  const startedAt = Date.now();
  const readyOutcomes = state.outcomes.filter((o) => o.status === 'READY_FOR_PR');
  const redirectedToG1Count = state.outcomes.filter((o) => o.status === 'REDIRECTED_TO_G1').length;
  const skippedDuplicateCount = state.outcomes.filter((o) => o.status === 'SKIPPED_DUPLICATE').length;
  const rejectedComplianceCount = state.outcomes.filter(
    (o) => o.status === 'REJECTED_COMPLIANCE' || o.status === 'ERROR'
  ).length;
  const totalPatchRetries = state.outcomes.reduce((acc, o) => acc + (o.patchAttempts || 0), 0);

  const prMetadata = buildPrMetadata(state.runId, readyOutcomes);
  const stagedTelemetryPath = path.join(GRAPH2_STAGING_DIR, 'latest-run-telemetry.json');
  const stagedPrMetadataPath = path.join(GRAPH2_STAGING_DIR, 'latest-pr-metadata.json');

  // Strip heavy rendered TSX strings before persisting telemetry JSON
  const leanOutcomes = state.outcomes.map(({ bundle: _omit, ...rest }) => rest);

  const finalTraceEvent = {
    node: 'stage_pr_metadata_and_telemetry',
    durationMs: Date.now() - startedAt,
    routingDecision: `ready=${readyOutcomes.length}, redirectG1=${redirectedToG1Count}, skipped=${skippedDuplicateCount}, rejected=${rejectedComplianceCount}`,
    timestamp: new Date().toISOString(),
  };

  const seed = state.resumeSeed as Graph2SubgraphResumeSeed | null;
  const summary: Graph2RunSummary = {
    runId: state.runId,
    timestamp: state.timestamp,
    dryRun: state.dryRun,
    selectedTopicCount: state.selectedTopics.length,
    readyForPrCount: state.humanSignoffDecision === 'REJECTED' ? 0 : readyOutcomes.length,
    redirectedToG1Count,
    skippedDuplicateCount,
    rejectedComplianceCount,
    totalPatchRetries,
    memoryBudgetWarnings: state.memory?.budgetWarnings || [],
    outcomes: leanOutcomes,
    prMetadata: state.humanSignoffDecision === 'REJECTED' ? null : prMetadata,
    stagedTelemetryPath,
    stagedPrMetadataPath,
    traceEvents: [...state.traceEvents, finalTraceEvent],
    resumedFromThreadId: seed?.sourceThreadId ?? null,
    resumedFromCheckpointId: seed?.sourceCheckpointId ?? null,
    resumeStage: seed?.resumeStage ?? 'none',
  };

  if (!state.dryRun) {
    SafeFs.writeFileSyncSafe(stagedTelemetryPath, JSON.stringify(summary, null, 2) + '\n', 'utf-8');
    if (summary.prMetadata) {
      SafeFs.writeFileSyncSafe(
        stagedPrMetadataPath,
        JSON.stringify(summary.prMetadata, null, 2) + '\n',
        'utf-8'
      );
    }
  }

  /*
   * Content -> SEO handshake producer (segment-inventory §2).
   *
   * Emits one content.published handshake per ready outcome so the SEO
   * segment can start tracking the launch cohort from day 0. Fires only
   * for non-dry runs and only when human sign-off was not rejected.
   * Idempotency key: content.published:<path>:<publishDate>. Any emit
   * failure is logged but never blocks the graph's terminal state.
   */
  if (!state.dryRun && state.humanSignoffDecision !== 'REJECTED') {
    const publishDate = new Date().toISOString().slice(0, 10);
    for (const outcome of readyOutcomes) {
      const guidePath = `/guides/${outcome.slug}/`;
      try {
        const result = await emitHandshake({
          kind: 'content.published',
          payload: {
            path: guidePath,
            publishDate,
            targetQueries: [outcome.primaryQuery].filter(
              (q): q is string => Boolean(q && q.trim()),
            ),
          },
          idempotencyKey: `content.published:${guidePath}:${publishDate}`,
          producerJobId: state.runId,
        });
        if (!result.ok) {
          console.warn('[graph2] content.published handshake validation failed:', {
            slug: outcome.slug,
            error: result.error,
          });
        }
      } catch (err) {
        console.warn('[graph2] content.published handshake emit failed:', {
          slug: outcome.slug,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  return {
    summary,
    traceEvents: [finalTraceEvent],
  };
}

/**
 * Pure, side-effect-free HITL sign-off gate placed in the parent graph after
 * subgraph fan-in and BEFORE `stage_pr_metadata_and_telemetry`.
 *
 * - Default (`enableHitl: false`): passes straight through for unattended cron runs.
 * - Interactive (`enableHitl: true`): pauses via LangGraph `interrupt()` when at least
 *   one topic is `READY_FOR_PR`, persisting state to the durable checkpointer so a human
 *   can resume later via `new Command({ resume: { approved: true | false, note?: string } })`.
 */
async function humanSignoffGateNode(
  state: ResearchPublisherParentStateType
): Promise<Partial<ResearchPublisherParentStateType>> {
  const startedAt = Date.now();
  const readyOutcomes = state.outcomes.filter((o) => o.status === 'READY_FOR_PR');

  if (!state.enableHitl || readyOutcomes.length === 0) {
    return {
      humanSignoffDecision: 'SKIPPED',
      traceEvents: [
        {
          node: 'human_signoff_gate',
          durationMs: Date.now() - startedAt,
          routingDecision: !state.enableHitl
            ? 'skipped (enableHitl=false)'
            : 'skipped (no READY_FOR_PR outcomes)',
          timestamp: new Date().toISOString(),
        },
      ],
    };
  }

  const resumePayload = interrupt({
    type: 'GRAPH2_HUMAN_SIGNOFF',
    runId: state.runId,
    readySlugs: readyOutcomes.map((o) => o.slug),
    outcomesSummary: readyOutcomes.map((o) => ({
      slug: o.slug,
      primaryQuery: o.primaryQuery,
      authenticityScore: o.authenticityScore,
      criticScore: o.criticScore,
      wordCount: o.wordCount,
    })),
  }) as { approved?: boolean; note?: string } | boolean | undefined;

  const approved =
    typeof resumePayload === 'boolean'
      ? resumePayload
      : Boolean(resumePayload && resumePayload.approved !== false);
  const note =
    typeof resumePayload === 'object' && resumePayload?.note
      ? String(resumePayload.note).trim()
      : null;

  return {
    humanSignoffDecision: approved ? 'APPROVED' : 'REJECTED',
    humanSignoffNote: note,
    traceEvents: [
      {
        node: 'human_signoff_gate',
        durationMs: Date.now() - startedAt,
        routingDecision: approved
          ? `human_approved (${readyOutcomes.length} ready)${note ? `: ${note}` : ''}`
          : `human_rejected${note ? `: ${note}` : ''}`,
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

/**
 * Compiles the parent Graph 2 StateGraph with an optional checkpointer.
 */
export function buildResearchPublisherGraph(checkpointer: BaseCheckpointSaver = new MemorySaver()) {
  const topicSubgraph = buildTopicPublisherSubgraph();

  const parentGraph = new StateGraph(ResearchPublisherParentState)
    .addNode('load_memory_and_queue', loadMemoryAndQueueNode)
    .addNode('select_topics', selectTopicsNode)
    .addNode('topic_publisher_subgraph', topicSubgraph)
    .addNode('human_signoff_gate', humanSignoffGateNode)
    .addNode('stage_pr_metadata_and_telemetry', stagePrMetadataAndTelemetryNode)
    .addEdge(START, 'load_memory_and_queue')
    .addEdge('load_memory_and_queue', 'select_topics')
    .addConditionalEdges('select_topics', fanOutSelectedTopics, [
      'topic_publisher_subgraph',
      'stage_pr_metadata_and_telemetry',
    ])
    .addEdge('topic_publisher_subgraph', 'human_signoff_gate')
    .addEdge('human_signoff_gate', 'stage_pr_metadata_and_telemetry')
    .addEdge('stage_pr_metadata_and_telemetry', END);

  return parentGraph.compile({ checkpointer });
}

export interface Graph2StreamNodeEvent {
  node: string;
  namespace: string[];
  update: Record<string, unknown>;
}

export interface RunGraph2Options {
  maxTopics?: number;
  targetSlug?: string | null;
  targetQuery?: string | null;
  maxPatchRetries?: number;
  maxCriticRetries?: number;
  dryRun?: boolean;
  skipLiveGovUkFetch?: boolean;
  enableHitl?: boolean;
  threadId?: string;
  /** Optional failed thread_id whose saved Supabase checkpoint should be resumed at Step 5 (or Step 4). */
  resumeFromThreadId?: string | null;
  /** Optional founder/editorial guidance injected into the resumed Step 5 patch pass. */
  humanGuidance?: string | null;
  checkpointer?: BaseCheckpointSaver;
  /** Optional real-time callback invoked as each parent or subgraph node completes */
  onNodeUpdate?: (event: Graph2StreamNodeEvent) => Promise<void> | void;
}

/**
 * Top-level execution helper for Graph 2 (used by CLI & GitHub Actions).
 * Uses `stream({ streamMode: 'updates', subgraphs: true })` when `onNodeUpdate` is supplied
 * so the Cockpit receives true real-time node transitions instead of post-hoc backfills.
 */
export async function runGraph2ResearchPublisher(
  options: RunGraph2Options = {}
): Promise<Graph2RunSummary> {
  const resumeFromThreadId = (options.resumeFromThreadId || '').trim() || null;
  const runId = resumeFromThreadId ? `graph2_resume_${Date.now()}` : `graph2_${Date.now()}`;
  const timestamp = new Date().toISOString();
  // Always write resumed runs to a fresh linked thread_id so the original failed thread remains immutable.
  const threadId = options.threadId || runId;

  const checkpointer =
    options.checkpointer ?? createDurableCheckpointer({ dryRun: options.dryRun ?? true }).checkpointer;

  let resumeSeed: Graph2SubgraphResumeSeed | null = null;
  if (resumeFromThreadId) {
    resumeSeed = await loadGraph2SubgraphResumeState(
      checkpointer,
      resumeFromThreadId,
      options.targetSlug
    );
    if (!resumeSeed) {
      throw new Error(
        `No resumable Graph 2 subgraph checkpoint found for thread "${resumeFromThreadId}"${options.targetSlug ? ` (slug="${options.targetSlug}")` : ''}.`
      );
    }
  }

  const compiled = buildResearchPublisherGraph(checkpointer);
  const initialInput = {
    runId,
    timestamp,
    maxTopics: resumeSeed ? 1 : (options.maxTopics ?? 1),
    targetSlug: (resumeSeed?.topic?.slug as string | undefined) ?? options.targetSlug ?? null,
    targetQuery: options.targetQuery ?? null,
    maxPatchRetries: options.maxPatchRetries ?? 2,
    maxCriticRetries: options.maxCriticRetries ?? 2,
    dryRun: options.dryRun ?? true,
    skipLiveGovUkFetch: options.skipLiveGovUkFetch ?? false,
    enableHitl: options.enableHitl ?? false,
    humanGuidance: options.humanGuidance?.trim() ? options.humanGuidance.trim().slice(0, 500) : null,
    resumeSeed: resumeSeed ? (resumeSeed as unknown as Record<string, unknown>) : null,
  };
  const config = { configurable: { thread_id: threadId } };

  let summary: Graph2RunSummary | null = null;

  if (options.onNodeUpdate) {
    const stream = await compiled.stream(initialInput, {
      ...config,
      streamMode: 'updates',
      subgraphs: true,
    });
    for await (const chunk of stream) {
      const [namespace, updateMap] = Array.isArray(chunk)
        ? (chunk as [string[], Record<string, Record<string, unknown>>])
        : ([[] as string[], chunk as Record<string, Record<string, unknown>>]);
      if (!updateMap || typeof updateMap !== 'object') continue;
      for (const [nodeName, nodeUpdate] of Object.entries(updateMap)) {
        if (nodeUpdate && typeof nodeUpdate === 'object' && 'summary' in nodeUpdate && nodeUpdate.summary) {
          summary = nodeUpdate.summary as Graph2RunSummary;
        }
        try {
          await options.onNodeUpdate({
            node: nodeName,
            namespace,
            update: (nodeUpdate || {}) as Record<string, unknown>,
          });
        } catch (cbErr) {
          console.warn(`[Graph2] Non-fatal onNodeUpdate callback error for "${nodeName}":`, cbErr);
        }
      }
    }
  } else {
    const finalState = await compiled.invoke(initialInput, config);
    summary = finalState.summary ?? null;
  }

  if (!summary) {
    throw new Error('Graph 2 finished without producing a summary.');
  }

  return summary;
}

/**
 * Returns a Mermaid flowchart definition of the compiled Graph 2 workflow.
 */
export async function getGraph2MermaidDiagram(): Promise<string> {
  const compiled = buildResearchPublisherGraph();
  const drawable = await compiled.getGraphAsync();
  return drawable.drawMermaid();
}
