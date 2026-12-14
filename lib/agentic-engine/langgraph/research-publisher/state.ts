/**
 * Graph 2 — Research & New Page Publisher: LangGraph State Schemas
 *
 * Defines `Annotation.Root` state for:
 * 1. `TopicPublisherSubgraphState` — per-topic research, drafting, Loop 1 surgical
 *    compliance patching (max 2 retries), and deterministic TSX rendering.
 * 2. `ResearchPublisherParentState` — parent workflow that loads Karpathy `.md` memory
 *    and `seo_topic_queue`, selects up to 2 topics, fans out via `Send`, and stages
 *    review-required PR metadata (`needs-human-signoff`).
 */

import { Annotation } from '@langchain/langgraph';
import type { Graph2MemorySnapshot } from '../../services/graph2-memory-service';
import type { RenderedGuideBundle } from '../../services/guide-tsx-renderer';
import type { DuplicateCheckResult } from '../../tools/topic-dedupe-checker';
import type {
  EditorialCriticVerdict,
  GuideArchetype,
  GuideDraftDocument,
  GuidePatchInstruction,
  GuideResearchBrief,
  LongFormGuideAuditResult,
  SeoTopicQueueRecord,
  SiteTopicIndexEntry,
} from '../../types';

export interface Graph2TraceEvent {
  node: string;
  slug?: string;
  durationMs: number;
  routingDecision?: string;
  patchAttempt?: number;
  timestamp: string;
}

export type TopicOutcomeStatus =
  | 'READY_FOR_PR'
  | 'REDIRECTED_TO_G1'
  | 'SKIPPED_DUPLICATE'
  | 'REJECTED_COMPLIANCE'
  | 'ERROR';

export interface TopicPublisherOutcome {
  slug: string;
  primaryQuery: string;
  status: TopicOutcomeStatus;
  reason: string;
  canonicalUrl?: string;
  pageRelativePath?: string;
  registryRelativePath?: string;
  archetype?: GuideArchetype;
  authenticityScore?: number;
  wordCount?: number;
  criticScore?: number;
  criticDecision?: EditorialCriticVerdict['decision'];
  patchAttempts: number;
  legalRiskNotes: string[];
  matchedDuplicateRoute?: string | null;
  bundle?: RenderedGuideBundle;
}

export interface Graph2PrMetadata {
  branchName: string;
  prTitle: string;
  prBodyMarkdown: string;
  labels: string[];
  filesWritten: string[];
  readySlugs: string[];
}

export interface Graph2RunSummary {
  runId: string;
  timestamp: string;
  dryRun: boolean;
  selectedTopicCount: number;
  readyForPrCount: number;
  redirectedToG1Count: number;
  skippedDuplicateCount: number;
  rejectedComplianceCount: number;
  totalPatchRetries: number;
  memoryBudgetWarnings: string[];
  outcomes: TopicPublisherOutcome[];
  prMetadata: Graph2PrMetadata | null;
  stagedTelemetryPath: string;
  stagedPrMetadataPath: string;
  traceEvents: Graph2TraceEvent[];
  resumedFromThreadId?: string | null;
  resumedFromCheckpointId?: string | null;
  resumeStage?: 'none' | 'step4_draft' | 'step5_patch';
}

/**
 * Per-topic subgraph state (invoked via `Send` from the parent graph).
 */
export const TopicPublisherSubgraphState = Annotation.Root({
  runId: Annotation<string>(),
  topic: Annotation<SeoTopicQueueRecord>(),
  siteIndex: Annotation<SiteTopicIndexEntry[]>({
    reducer: (_, right) => right,
    default: () => [],
  }),
  existingQueue: Annotation<SeoTopicQueueRecord[]>({
    reducer: (_, right) => right,
    default: () => [],
  }),
  memory: Annotation<Graph2MemorySnapshot>(),
  maxPatchRetries: Annotation<number>({
    reducer: (_, right) => right,
    default: () => 2,
  }),
  maxCriticRetries: Annotation<number>({
    reducer: (_, right) => right,
    default: () => 2,
  }),
  maxVerifyRetries: Annotation<number>({
    reducer: (_, right) => right,
    default: () => 1,
  }),
  dryRun: Annotation<boolean>({
    reducer: (_, right) => right,
    default: () => true,
  }),
  skipLiveGovUkFetch: Annotation<boolean>({
    reducer: (_, right) => right,
    default: () => false,
  }),
  resumeStage: Annotation<'none' | 'step4_draft' | 'step5_patch'>({
    reducer: (_, right) => right,
    default: () => 'none',
  }),
  humanGuidance: Annotation<string | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),

  // Working state inside subgraph
  dedupeResult: Annotation<DuplicateCheckResult | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),
  researchBrief: Annotation<GuideResearchBrief | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),
  draft: Annotation<GuideDraftDocument | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),
  deterministicAudit: Annotation<LongFormGuideAuditResult | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),
  criticVerdict: Annotation<EditorialCriticVerdict | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),
  patchAttempts: Annotation<number>({
    reducer: (_, right) => right,
    default: () => 0,
  }),
  deterministicPatchAttempts: Annotation<number>({
    reducer: (_, right) => right,
    default: () => 0,
  }),
  criticPatchAttempts: Annotation<number>({
    reducer: (_, right) => right,
    default: () => 0,
  }),
  verifyPatchAttempts: Annotation<number>({
    reducer: (_, right) => right,
    default: () => 0,
  }),
  lastPatchSource: Annotation<'deterministic' | 'critic' | 'verify' | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),
  verifyErrors: Annotation<string[]>({
    reducer: (_, right) => right,
    default: () => [],
  }),
  verifyPatchInstructions: Annotation<GuidePatchInstruction[]>({
    reducer: (_, right) => right,
    default: () => [],
  }),
  branchError: Annotation<string | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),
  renderedBundle: Annotation<RenderedGuideBundle | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),

  // Shared fan-in channels back to parent state
  outcomes: Annotation<TopicPublisherOutcome[]>({
    reducer: (left, right) => left.concat(right),
    default: () => [],
  }),
  traceEvents: Annotation<Graph2TraceEvent[]>({
    reducer: (left, right) => left.concat(right),
    default: () => [],
  }),
});

export type TopicPublisherSubgraphStateType = typeof TopicPublisherSubgraphState.State;

/**
 * Parent Graph 2 workflow state.
 */
export const ResearchPublisherParentState = Annotation.Root({
  runId: Annotation<string>(),
  timestamp: Annotation<string>(),
  maxTopics: Annotation<number>({
    reducer: (_, right) => right,
    default: () => 1,
  }),
  targetSlug: Annotation<string | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),
  targetQuery: Annotation<string | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),
  maxPatchRetries: Annotation<number>({
    reducer: (_, right) => right,
    default: () => 2,
  }),
  maxCriticRetries: Annotation<number>({
    reducer: (_, right) => right,
    default: () => 2,
  }),
  maxVerifyRetries: Annotation<number>({
    reducer: (_, right) => right,
    default: () => 1,
  }),
  dryRun: Annotation<boolean>({
    reducer: (_, right) => right,
    default: () => true,
  }),
  skipLiveGovUkFetch: Annotation<boolean>({
    reducer: (_, right) => right,
    default: () => false,
  }),
  enableHitl: Annotation<boolean>({
    reducer: (_, right) => right,
    default: () => false,
  }),
  humanSignoffDecision: Annotation<'APPROVED' | 'REJECTED' | 'SKIPPED'>({
    reducer: (_, right) => right,
    default: () => 'SKIPPED',
  }),
  humanSignoffNote: Annotation<string | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),
  humanGuidance: Annotation<string | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),
  resumeSeed: Annotation<Record<string, unknown> | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),

  // Loaded context
  memory: Annotation<Graph2MemorySnapshot | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),
  siteIndex: Annotation<SiteTopicIndexEntry[]>({
    reducer: (_, right) => right,
    default: () => [],
  }),
  queueSnapshot: Annotation<SeoTopicQueueRecord[]>({
    reducer: (_, right) => right,
    default: () => [],
  }),
  selectedTopics: Annotation<SeoTopicQueueRecord[]>({
    reducer: (_, right) => right,
    default: () => [],
  }),

  // Fan-in channels from `topic_publisher_subgraph`
  outcomes: Annotation<TopicPublisherOutcome[]>({
    reducer: (left, right) => left.concat(right),
    default: () => [],
  }),
  traceEvents: Annotation<Graph2TraceEvent[]>({
    reducer: (left, right) => left.concat(right),
    default: () => [],
  }),

  // Final aggregated summary
  summary: Annotation<Graph2RunSummary | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),
});

export type ResearchPublisherParentStateType = typeof ResearchPublisherParentState.State;
