/**
 * LangGraph State Schemas & Reducers for SettlementCheck SEO Workflow
 *
 * Demonstrates:
 * - `Annotation.Root` typed state definitions
 * - Append-only reducers (`packages`, `traceEvents`, `revisionFeedback`) for parallel `Send` fan-in
 * - Bounded self-correction state (`revisionCount`, `maxRevisions`, `counterApplied`)
 */

import { Annotation } from '@langchain/langgraph';
import type { SeoAuditContext } from '../agents/seo-architect-agent';
import type { BlastRadiusEvaluationResult } from '../guardrails/seo-blast-radius-guard';
import type { SeoOrchestrationResult } from '../orchestrator/seo-workflow-orchestrator';
import type { GscFetchResult } from '../services/gsc-client';
import type {
  AdversarialSeoReviewResult,
  AntiAiQualityVerdict,
  AutonomousSeoActionPackage,
  ContentDepthUpgradeBrief,
  ConversionCopyPackage,
  DigitalPrPitchBrief,
  SeoActionType,
  SeoActuationScope,
  SeoDeploymentRiskTier,
  SeoTechnicalBrief,
  StatutoryAuditVerdict,
} from '../types';

export type HitlDecision = 'approve' | 'downgrade_to_additive' | 'reject';

export type SeoGateDecision = 'PASS' | 'RETRY_WRITER' | 'FAIL_MAX_RETRIES';

export interface HitlInterruptPayload {
  packageId: string;
  opportunityIndex: number;
  query: string;
  targetCanonicalUrl: string;
  deploymentRisk: SeoDeploymentRiskTier;
  actuationScope: SeoActuationScope;
  proposedTitle: string;
  reason: string;
  allowedDecisions: HitlDecision[];
}

export interface HitlResumePayload {
  decision: HitlDecision;
}

export interface LangGraphTraceEvent {
  node: string;
  opportunityIndex?: number;
  query?: string;
  durationMs: number;
  deploymentRisk?: SeoDeploymentRiskTier;
  actuationScope?: SeoActuationScope;
  routingDecision?: string;
  revisionCount?: number;
  timestamp: string;
}

export interface LangGraphSelectionDetail {
  canonicalRoute: string;
  primaryQuery: string;
  slotType: string;
  diagnosis: string;
  weightedPosition: number;
  totalImpressions: number;
  totalClicks: number;
  observedCtrPct: number;
  expectedCtrPct: number;
  opportunityScore: number;
}

export interface LangGraphSelectionSummary {
  mode: 'smart_select' | 'legacy';
  rawQueries: number;
  cleanedQueries: number;
  uniquePagesEvaluated: number;
  qualifiedCandidates: number;
  selectedCount: number;
  excludedCount: number;
  excludedByReason: Record<string, number>;
  selectedDetails: LangGraphSelectionDetail[];
}

export interface LangGraphPackageExecutionTrace {
  packageId: string;
  query: string;
  canonicalRoute: string;
  steps: string[];
  revisions: number;
  criticVerdict: string;
  criticSummary: string;
  livePageH1: string | null;
  livePageH2Count: number;
  livePageFaqCount: number;
}

export interface LangGraphRunTelemetry {
  runId: string;
  timestamp: string;
  engine: 'LangGraph 2-Agent + Deterministic Gate';
  subgraphNodeCount: number;
  gsc: {
    source: string;
    startDate: string;
    endDate: string;
    totalQueries: number;
    totalClicks: number;
    totalImpressions: number;
  };
  selection: LangGraphSelectionSummary | null;
  execution: {
    totalTransitions: number;
    totalDurationMs: number;
    nodeRuns: {
      seo_strategist_writer: number;
      deterministic_safety_gate: number;
      adversarial_seo_critic: number;
      hitl_risk_gate: number;
      finalize_package: number;
    };
    selfCorrections: number;
    criticVerdicts: {
      approvedAsIs: number;
      counterPlanRecommended: number;
      vetoDestructive: number;
    };
    livePagesRead: number;
    validatedCount: number;
    rejectedCount: number;
    avgAntiAiScore: number;
    perPackage: LangGraphPackageExecutionTrace[];
  };
  aiGateway: {
    liveCalls: number;
    retries: number;
    providerFailures: number;
    mockFallbacks: number;
    providerSuccesses: Record<string, number>;
  };
}

const appendReducer = <T>(prev: T[], next: T[]): T[] => [...prev, ...next];

/**
 * Per-opportunity subgraph state.
 * Note: `packages` and `traceEvents` share the exact same key names and append-only
 * reducers as `SeoWorkflowState` so parallel `Send` branches merge cleanly on fan-in.
 */
export const SeoOpportunityState = Annotation.Root({
  subRunId: Annotation<string>,
  subTimestamp: Annotation<string>,
  opportunityIndex: Annotation<number>,
  subEnableHitl: Annotation<boolean>,
  subMaxRevisions: Annotation<number>,
  subSimulateInvalidFirstPass: Annotation<boolean>,

  opportunity: Annotation<SeoAuditContext>,

  seoBrief: Annotation<SeoTechnicalBrief | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  actionType: Annotation<SeoActionType | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  lockTitleByPolicy: Annotation<boolean>({
    reducer: (_prev, next) => next,
    default: () => false,
  }),
  priority: Annotation<'CRITICAL' | 'HIGH' | 'MEDIUM'>({
    reducer: (_prev, next) => next,
    default: () => 'MEDIUM',
  }),
  digitalPrPitch: Annotation<DigitalPrPitchBrief | undefined>({
    reducer: (_prev, next) => next,
    default: () => undefined,
  }),
  contentDepthUpgrade: Annotation<ContentDepthUpgradeBrief | undefined>({
    reducer: (_prev, next) => next,
    default: () => undefined,
  }),

  copyPackage: Annotation<ConversionCopyPackage | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  statutoryAudit: Annotation<StatutoryAuditVerdict | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  antiAiQuality: Annotation<AntiAiQualityVerdict | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  blastRadius: Annotation<BlastRadiusEvaluationResult | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  adversarialReview: Annotation<AdversarialSeoReviewResult | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),

  /** Prevents infinite cycle between `apply_counter_proposal` -> `parallel_guards` -> `adversarial_seo_head` */
  counterApplied: Annotation<boolean>({
    reducer: (_prev, next) => next,
    default: () => false,
  }),
  /** Immutable once set by `adversarial_seo_critic` so writer retries never oscillate back into the critic */
  criticReviewed: Annotation<boolean>({
    reducer: (prev, next) => prev || next,
    default: () => false,
  }),
  /** Explicit typed routing decision emitted by `deterministic_safety_gate` (replaces trace-string parsing) */
  gateDecision: Annotation<SeoGateDecision | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  /** Isolated per-branch error so a single Send branch failure never aborts sibling opportunities */
  branchError: Annotation<string | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),

  validationResult: Annotation<{ isValid: boolean; errors: string[] } | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  revisionCount: Annotation<number>({
    reducer: (_prev, next) => next,
    default: () => 0,
  }),
  /** Overwritten on each failed gate pass so resolved errors from earlier passes do not pollute retries */
  revisionFeedback: Annotation<string[]>({
    reducer: (_prev, next) => next,
    default: () => [],
  }),

  hitlDecision: Annotation<HitlDecision | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  currentPackage: Annotation<AutonomousSeoActionPackage | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),

  packages: Annotation<AutonomousSeoActionPackage[]>({
    reducer: appendReducer,
    default: () => [],
  }),
  traceEvents: Annotation<LangGraphTraceEvent[]>({
    reducer: appendReducer,
    default: () => [],
  }),
});

export type SeoOpportunityStateType = typeof SeoOpportunityState.State;

/**
 * Parent workflow graph state.
 */
export const SeoWorkflowState = Annotation.Root({
  runId: Annotation<string>,
  timestamp: Annotation<string>,
  gscData: Annotation<GscFetchResult>,
  limit: Annotation<number>({
    reducer: (_prev, next) => next,
    default: () => 6,
  }),
  dryRun: Annotation<boolean>({
    reducer: (_prev, next) => next,
    default: () => false,
  }),
  enableHitl: Annotation<boolean>({
    reducer: (_prev, next) => next,
    default: () => false,
  }),
  maxRevisions: Annotation<number>({
    reducer: (_prev, next) => next,
    default: () => 2,
  }),
  simulateInvalidFirstPass: Annotation<boolean>({
    reducer: (_prev, next) => next,
    default: () => false,
  }),
  usePortfolioSelector: Annotation<boolean>({
    reducer: (_prev, next) => next,
    default: () => true,
  }),

  opportunities: Annotation<SeoAuditContext[]>({
    reducer: (_prev, next) => next,
    default: () => [],
  }),
  selectionSummary: Annotation<LangGraphSelectionSummary | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  packages: Annotation<AutonomousSeoActionPackage[]>({
    reducer: appendReducer,
    default: () => [],
  }),
  traceEvents: Annotation<LangGraphTraceEvent[]>({
    reducer: appendReducer,
    default: () => [],
  }),
  result: Annotation<SeoOrchestrationResult | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  telemetry: Annotation<LangGraphRunTelemetry | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
});

export type SeoWorkflowStateType = typeof SeoWorkflowState.State;
