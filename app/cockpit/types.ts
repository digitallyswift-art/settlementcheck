import type {
  LangGraphPackageExecutionTrace,
  LangGraphRunTelemetry,
  LangGraphSelectionDetail,
} from '@/lib/agentic-engine/langgraph/state';
import type {
  AdversarialSeoReviewResult,
  LaunchCohortStatus,
  LearnedStrategyProfile,
  LivePageSnapshotSummary,
  OutcomesLedgerEntry,
  OutcomesLedgerSummary,
  SeoActionLifecycleStatus,
  SeoActuationScope,
  SeoDeploymentRiskTier,
  SeoGuardrailPolicyRule,
  SeoLaunchCohortRecord,
  SeoTopicQueueRecord,
  SeoTopicQueueStatus,
  SeoTradeOffSummary,
} from '@/lib/agentic-engine/types';
import type { GscDailyTimeseries } from '@/lib/agentic-engine/services/gsc-client';
import type {
  ActiveGraph2RunInfo,
  PendingGuideReview,
} from '@/lib/agentic-engine/services/github-editorial-service';
import type {
  CockpitJobRecord,
  TokenUsageSummary,
} from '@/lib/agentic-engine/services/cockpit-jobs-service';

export type CockpitTab = 'workflow' | 'pipeline' | 'decisions' | 'outcomes' | 'performance';

export interface WorkflowMapMemoryFile {
  key: string;
  filename: string;
  title: string;
  governance: 'HUMAN_ONLY' | 'AUTO_DIGEST_PR';
  tokens: number;
  maxTokens: number;
  utilizationPct: number;
  lastModifiedAt: string | null;
}

export interface WorkflowMapGraph2RunTelemetry {
  runId: string;
  timestamp: string;
  dryRun: boolean;
  selectedTopicCount: number;
  readyForPrCount: number;
  redirectedToG1Count: number;
  skippedDuplicateCount: number;
  rejectedComplianceCount: number;
  totalPatchRetries: number;
}

export interface PublishedGuideSummary {
  slug: string;
  route: string;
  primaryQuery: string;
  publishedAt: string | null;
  cohortStatus: string;
  wordCount: number | null;
  day28Impressions: number | null;
}

export interface WorkflowMapApiResponse {
  success: boolean;
  error?: string;
  timestamp: string;
  siteIndex: {
    totalLiveRoutes: number;
    totalGuideRoutes: number;
  };
  topicQueue: {
    total: number;
    byStatus: Record<SeoTopicQueueStatus, number>;
    items: SeoTopicQueueRecord[];
  };
  launchCohorts: {
    total: number;
    byStatus: Record<LaunchCohortStatus, number>;
    items: SeoLaunchCohortRecord[];
  };
  memory: {
    loadedAt: string;
    latestModifiedAt: string | null;
    totalTokens: number;
    totalBudget: number;
    budgetWarnings: string[];
    files: WorkflowMapMemoryFile[];
  };
  graph2LatestRun: WorkflowMapGraph2RunTelemetry | null;
  editorial?: {
    canControlGithub: boolean;
    activeGraph2Run: ActiveGraph2RunInfo | null;
    recentGraph2Runs?: ActiveGraph2RunInfo[];
    pendingGuideReviews: PendingGuideReview[];
  };
  recentJobs?: CockpitJobRecord[];
  tokenSummary?: TokenUsageSummary;
  publishedGuides?: PublishedGuideSummary[];
}

export type DecisionQueueFilter =
  | 'ALL'
  | 'READY_TO_DEPLOY'
  | 'PROTECTED_CORE'
  | 'LIVE_CANARY'
  | 'REJECTED_ROLLED_BACK';

export type RiskFilter = 'ALL_RISK' | 'LOW_RISK' | 'MEDIUM_RISK' | 'HIGH_CRITICAL_RISK';

export interface CockpitSeoPackage {
  id: string;
  runId?: string;
  createdAt?: string;
  query: string;
  priority?: string;
  actionType?: string;
  status: SeoActionLifecycleStatus;
  targetCanonicalUrl: string;
  calibratedTitle: string;
  calibratedMetaDescription: string;
  faqQuestion: string;
  faqAnswer: string;
  contextualLinkSnippet?: string;
  actuationScope?: SeoActuationScope;
  deploymentRisk?: SeoDeploymentRiskTier;
  tradeOffSummary?: SeoTradeOffSummary;
  riskReasons?: string[];
  adversarialReview?: AdversarialSeoReviewResult;
  livePageSnapshot?: LivePageSnapshotSummary;
  antiAiQuality?: {
    authenticityScore: number;
    burstinessScore: number;
    answerFirstVerified?: boolean;
    isLowEffort?: boolean;
  };
  impressions?: number;
  clicks?: number;
  position?: number;
  ctr?: number;
  currentPosition?: number;
  currentCtr?: number;
  currentImpressions?: number;
  regressionAlert?: string | null;
  canaryExpiresAt?: string | null;
  targetPageExistingH1?: string;
  primaryAnchorQuery?: string;
  appliedAt?: string;
  version?: number;
  isProtectedRoute?: boolean;
  langGraphTrace?: LangGraphPackageExecutionTrace | null;
  selectionDetail?: LangGraphSelectionDetail | null;
  cannibalizationWarning?: {
    hasRisk: boolean;
    reason?: string;
    recommendedCanonical?: string;
  };
  workedExample?: any;
  comparisonTable?: any;
  inProsePlacement?: any;
  contentGapBrief?: any;
  digitalPrPitch?: any;
  contentDepthUpgrade?: any;
}

export interface RecentRunSummary {
  runId: string;
  createdAt: string;
  source: string;
  engine: string;
  totalQueries: number;
  totalImpressions: number;
  totalClicks: number;
  actionsCount: number;
  stagedPackagesCount: number;
  validatedCount: number;
  rejectedCount: number;
  selfCorrections: number;
  livePagesRead: number;
  selectionMode: string;
  aiGateway: LangGraphRunTelemetry['aiGateway'] | null;
}

export interface CooldownRouteEntry {
  canonicalRoute: string;
  targetUrl: string;
  query: string;
  strategy: string;
  appliedAt: string;
  daysElapsed: number;
  daysRemaining: number;
  cooldownTotalDays: number;
  status: string;
}

export interface SeoSummaryCounts {
  totalPackages: number;
  appliedCount: number;
  canaryCount?: number;
  validatedCount: number;
  stagedCount: number;
  regressionCount?: number;
  latestRunCount?: number;
  activePoliciesCount?: number;
  outcomes?: OutcomesLedgerSummary;
}

export interface SeoActionsApiResponse {
  success: boolean;
  error?: string;
  timestamp: string;
  lastSyncedAt: string;
  dataSource: 'supabase' | 'staging_fallback';
  canDispatchWorkflow: boolean;
  githubWorkflowUrl: string;
  summary: SeoSummaryCounts;
  packages: CockpitSeoPackage[];
  policies: SeoGuardrailPolicyRule[];
  outcomesSummary: OutcomesLedgerSummary;
  outcomesLedger: OutcomesLedgerEntry[];
  learnedProfile: LearnedStrategyProfile | null;
  latestTelemetry: LangGraphRunTelemetry | null;
  recentRuns: RecentRunSummary[];
  cooldownRoutes: CooldownRouteEntry[];
  changeLogPreview?: string;
}

export interface OfferBandBucket {
  label: string;
  count: number;
  pct: number;
}

export interface CockpitMonitorResponseData {
  success: boolean;
  error?: string;
  timestamp: string;
  dateRange: {
    preset: string;
    startDate: string;
    endDate: string;
    priorStartDate: string;
    priorEndDate: string;
    telemetryEndDate: string;
    label: string;
    formatted: string;
    priorFormatted: string;
    daysCount: number;
    gscLagDays: number;
    source: 'GSC_LIVE_API' | 'LOCAL_ARCHIVE_FALLBACK' | 'UNAVAILABLE';
  };
  metrics: {
    totalImpressions: number;
    totalClicks: number;
    avgCtr: number;
    avgPosition: number;
    totalCalculations: number | null;
    totalLeads: number;
    totalGrossOffers: number;
    avgOffer: number;
  };
  priorMetrics: {
    totalImpressions: number;
    totalClicks: number;
    avgCtr: number;
    avgPosition: number;
  } | null;
  leadsDataSource: 'supabase' | 'unconfigured' | 'error' | 'restricted';
  calculationsSource: 'supabase_experiment_events' | 'unavailable';
  timeseries: GscDailyTimeseries[];
  verdictDistribution: {
    below_statutory: number;
    fair: number;
    high_risk: number;
    other: number;
  };
  offerBandDistribution: OfferBandBucket[];
  anonymizedFeed: Array<{
    id: string;
    verdict: string;
    offer_bucket: string;
    created_at: string;
    status: string;
  }>;
  complianceNotice: string;
}

export interface ScanDispatchState {
  status: 'idle' | 'dispatched' | 'manual_required' | 'error';
  message: string;
  workflowUrl?: string;
}

export interface ApiErrorState {
  statusCode: number;
  message: string;
}
