/**
 * SettlementCheck Autonomous Agentic Engine — Core Type Definitions
 * Designed for AGI-level evolvable multi-agent orchestration with deterministic UK statutory invariants.
 */

import { AIToolDefinition } from '@/lib/ai/types';
import { OfficialBenchmarkData } from '@/lib/statutory-rates';

// ── Master State Machine ──────────────────────────────────────────────────────

export type CaseWorkflowState =
  | 'INITIAL_INTAKE'
  | 'STATUTORY_TRIAGE'
  | 'THREAT_DETECTION'
  | 'THREAT_INTERVENTION'      // Triggered if captive steering / fee penalty detected
  | 'FORENSIC_CLAUSE_AUDIT'
  | 'MARKET_BENCHMARKING'
  | 'DOSSIER_COMPILATION'
  | 'TERRITORIAL_ROUTING'
  | 'CRM_DISPATCH'
  | 'SLA_MONITORING'
  | 'COMPLETED';

// ── Ingested Matter Context ───────────────────────────────────────────────────

export interface EmployeeMatterContext {
  matterId?: string;
  leadId?: string;
  skipLockInsert?: boolean;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  postcode?: string;
  salary: number;
  yearsOfService: number;
  age: number;
  employerOffer: number;
  noticeWeeks?: number;
  /** Exact service. Without it, months are taken from completed years, which loses part years. */
  monthsOfService?: number;
  /** False when notice pay is paid on top of the offer. Defaults to true. */
  offerIncludesNotice?: boolean;
  /** True when the employee's age was not given and one was assumed. */
  ageAssumed?: boolean;
  serviceMissing?: boolean;
  /** True when nobody recorded whether the offer includes notice pay. */
  noticeAssumed?: boolean;
  /** True when salary or length of service was not given, so no minimum can be calculated. */
  figuresMissing?: boolean;
  disputeReason?: 'redundancy' | 'redundancy_collective' | 'pip' | 'constructive_dismissal' | 'discrimination' | 'unfair_dismissal' | 'other';
  isDiscrimination?: boolean;
  jurisdiction?: 'GB' | 'NI';
  rawAgreementText?: string;
  employerNominatedFirm?: string;
  employerOfferedLegalFee?: number;
  independentOfferedLegalFee?: number;
  partnerId?: string;
  sourceUrl?: string;
  consentVerified?: boolean;
}

// ── Worker Outputs ────────────────────────────────────────────────────────────

export interface StatutoryFloorReport {
  statutoryRedundancyPay: number;
  noticePayPilon: number;
  statutoryMinimumTotal: number;
  weeklyCapUsed: number;
  maxServiceYearsApplied: number;
  taxFreeTerminationPortion: number;
  taxableTerminationPortion: number;
  estimatedTaxLiability: number;
  estimatedNetTakeHome: number;
  isOfferBelowStatutoryMinimum: boolean;
  statutoryShortfallDelta: number; // e.g. 2500 if offer is £2500 below statutory floor
  offerIncludesNotice: boolean;
  jurisdiction: 'GB' | 'NI';
  verdict: 'BELOW_MINIMUM' | 'BELOW_TYPICAL' | 'WITHIN_RANGE' | 'ABOVE_TYPICAL'; // the employee's own result
  effectiveOffer: number; // offer plus notice pay, when notice is paid on top
  governingLegislation: string;
}

export interface CaptiveThreatReport {
  hasCaptiveSteering: boolean;
  severity: 'none' | 'moderate' | 'critical';
  captiveClauseExcerpt?: string;
  nominatedFirmName?: string;
  feePenaltyAmount?: number;
  counterNoticeRequired: boolean;
  counterNoticeDraft?: string; // Draft fee letter for the instructed solicitor to check. Never for the employee to send.
  legalGrounds: string[];
}

export interface ContractClauseAuditReport {
  clausesAuditedCount: number;
  s203ChecklistStatus: {
    inWriting: boolean;
    relatesToParticularProceedings: boolean;
    relevantIndependentAdviserIdentified: boolean;
    adviserInsuranceInForce: boolean;
    adviserConditionsStated: boolean;
  };
  redFlags: Array<{
    category: 'restrictive_covenant' | 'indemnity' | 'pension_waiver' | 'pi_carveout' | 'confidentiality' | 'tax_gross_up';
    severity: 'high' | 'medium' | 'low';
    clauseSnippet?: string;
    issueDescription: string;
    recommendedAmendment: string;
  }>;
  draftS203CertificateReady: boolean;
}

export interface MarketBenchmarkReport {
  sampleSize: number;
  medianSettlementMultiplier: number; // e.g. 3.2x monthly salary
  upperQuartileMultiplier: number;     // e.g. 4.8x monthly salary
  typicalSettlementRange: {
    low: number;
    high: number;
    uncapped: boolean;
  };
  recommendedCounterOffer: {
    targetExGratia: number;
    targetTotalPayout: number;
    recommendedLegalFeeContribution: number;
  };
  tacticalNegotiationPoints: string[];
  officialBenchmark?: OfficialBenchmarkData;
}

export interface TerritorialRoutingReport {
  postcode: string;
  normalizedPostcode: string;
  adminDistrict?: string;
  region?: string | null;
  matchedFirmId?: string;
  matchedFirmName?: string;
  matchedFirmEmail?: string;
  isTerritoryLocked: boolean;
  /** UK working hours the matched firm holds the lead (see lib/leads/claim-hold.ts). */
  holdWorkingHours: number;
  claimToken?: string;
  claimUrl?: string;
  lockExpiresAt?: string;
  distanceMiles?: number;
}

// ── Instruction-Ready Solicitor Pre-Flight Dossier ────────────────────────────

export interface SolicitorPreFlightDossier {
  dossierId: string;
  compiledAt: string;
  matterSummary: {
    clientName: string;
    clientContact: {
      email: string;
      phone: string;
      postcode: string;
    };
    keyFigures: {
      salary: number;
      tenureYears: number | null; // null when not given
      noticeAssumed: boolean;
      age: number | null; // null when not given
      employerOffer: number;
      statutoryMinimum: number | null; // null when salary or service was not given
      targetSettlement: number;
      employerLegalFeeOffered: number | null; // null when not recorded: never assume a figure
      recommendedLegalFeeDemand: number;
    };
    strategicVerdict: 'CRITICAL_STATUTORY_DEFICIT' | 'BELOW_MARKET_BENCHMARK' | 'FAIR_MARKET_RANGE' | 'ABOVE_MARKET_STANDARD' | null; // null when there is nothing to compare
  };
  statutoryAnalysis: StatutoryFloorReport;
  threatAssessment: CaptiveThreatReport;
  contractAudit: ContractClauseAuditReport;
  marketNegotiationBrief: MarketBenchmarkReport;
  territorialRouting?: TerritorialRoutingReport;
  crmPayload: {
    leadSource: string;
    matterTitle: string;
    clioMatterPayload: Record<string, unknown>;
  };
  sraComplianceStatement: string;
}

// ── Agentic Worker Definition ─────────────────────────────────────────────────

export interface AgenticWorker<TInput, TOutput, TContext = any> {
  name: string;
  description: string;
  permittedTools: AIToolDefinition[];
  execute: (input: TInput, context?: TContext) => Promise<TOutput>;
}

// ── Phase 3: Autonomous Background Fleet Types ───────────────────────────────

export interface TopMoverQuery {
  query: string;
  previousPosition: number;
  currentPosition: number;
  change: number; // positive = gained positions, negative = dropped
  clicks: number;
  impressions: number;
  isHighIntent: boolean;
}

export interface CompetitorThreatSignal {
  competitorDomain: string;
  category: 'LEGAL_FIRM' | 'AGGREGATOR' | 'ADVERTISER' | 'GOV_BODY';
  queriesIntercepted: string[];
  averageCompetitorRank: number;
  adCopySignal?: string;
  estimatedLostImpressionShare: number;
}

export interface AiOverviewSighting {
  query: string;
  aiOverviewPresent: boolean;
  settlementCheckCited: boolean;
  citedDomains: string[];
  rankingPosition: number;
  recommendedAction: string;
}

export interface SerpSentinelReport {
  snapshotId: string;
  generatedAt: string;
  baselinePeriod: string;
  activePeriod: string;
  totalQueriesTracked: number;
  totalImpressions: number;
  totalClicks: number;
  topMovers: TopMoverQuery[];
  emergingOpportunities: string[];
  competitorThreats: CompetitorThreatSignal[];
  aiOverviewSightings: AiOverviewSighting[];
  recommendedOptimizations: string[];
}

export interface SlaReroutedClaim {
  claimId: string;
  dossierId: string;
  previousFirmId: string;
  previousFirmName?: string;
  newFirmId?: string;
  newFirmName?: string;
  action: 'REROUTED_TO_PANEL' | 'UNLOCKED_TO_POOL' | 'ALERT_SENT';
  expiredAt: string;
  reroutedAt: string;
}

export interface SlaWatchdogReport {
  runId: string;
  timestamp: string;
  claimsChecked: number;
  activeLockedClaims: number;
  claimedMatters: number;
  expiredClaims: number;
  reroutedClaims: SlaReroutedClaim[];
  slaBreachRatePercent: number;
  summary: string;
}

export interface UnclaimedMatterAlert {
  region: string;
  offerBand: string;
  createdDate: string;
  alertBrief: string;
}

export interface UnclaimedMatterAlertReport {
  runId: string;
  timestamp: string;
  leadsInspected: number;
  uncoveredCount: number;
  alerts: UnclaimedMatterAlert[];
  summary: string;
}

export type SraComplianceStatus = 'authorised' | 'lapsed' | 'intervened' | 'unknown';
export type CompaniesHouseStatus = 'active' | 'dissolved' | 'liquidation' | 'insolvency' | 'unknown';

export interface PanelComplianceCheckResult {
  firmId: string;
  firmName: string;
  sraNumber: string;
  companiesHouseNumber?: string;
  sraStatus: SraComplianceStatus;
  companiesHouseStatus: CompaniesHouseStatus;
  actionTaken: 'NONE' | 'SUSPENDED' | 'FLAGGED_FOR_REVIEW';
  reason?: string;
  checkedAt: string;
}

export interface SraPractisingWatchdogReport {
  runId: string;
  timestamp: string;
  firmsChecked: number;
  compliantCount: number;
  suspendedCount: number;
  flaggedCount: number;
  results: PanelComplianceCheckResult[];
  alertSent: boolean;
  summary: string;
}

export interface RegionSupplyDemandBottleneck {
  region: string;
  practiceArea: string;
  recentLeadCount: number;
  expiredClaimsCount: number;
  activePanelFirms: number;
  totalWeeklyCapacity: number;
  demandToCapacityRatio: number;
  severity: 'CRITICAL' | 'HIGH' | 'MODERATE';
  brief: string;
}

export interface RoutingWeightAdjustmentRecommendation {
  firmId: string;
  firmName: string;
  region: string;
  currentWeight: number;
  recommendedWeight: number;
  reason: string;
  applied: boolean;
}

export interface SolicitorOutreachTrigger {
  region: string;
  practiceArea: string;
  targetChannel: 'ops_digest' | 'pending_applicants';
  recipientCount: number;
  subject: string;
  dispatched: boolean;
}

export interface TerritorialSupplyBalancerReport {
  runId: string;
  timestamp: string;
  leadsAnalyzed: number;
  expiredClaimsAnalyzed: number;
  activePanelFirms: number;
  bottlenecks: RegionSupplyDemandBottleneck[];
  weightAdjustments: RoutingWeightAdjustmentRecommendation[];
  outreachTriggers: SolicitorOutreachTrigger[];
  summary: string;
}

// ── Track 2: Dual-Agent SEO & Conversion Workflow Types ───────────────────────

export type SeoSearchIntent =
  | 'TRANSACTIONAL_CALCULATOR'
  | 'COMPROMISE_AGREEMENT_LEGACY'
  | 'TAX_STATUTORY_EXEMPTION'
  | 'GOV_ACAS_BENCHMARK'
  | 'REDUNDANCY_DISPUTE'
  | 'EMOTIONAL_DISPUTE'
  | 'SOLICITOR_SELECTION'
  | 'GENERAL_SETTLEMENT';

export type SeoStatutoryCategory = 'FINANCIAL_CALCULATION' | 'EMOTIONAL_DISPUTE';

export interface QueryClusterProfile {
  targetPage: string;
  primaryAnchorQuery: string;
  primaryAnchorImpressions: number;
  strikingDistanceCandidates: string[];
  longTailVariants: string[];
  totalClusterImpressions: number;
  totalClusterClicks: number;
}

export interface LivePageSnapshot {
  canonicalRoute: string;
  filePath: string;
  exists: boolean;
  isNoIndex: boolean;
  title: string | null;
  description: string | null;
  h1: string | null;
  h2Headings: string[];
  existingFaqQuestions: string[];
  bodyCopySummary: string;
  extractedWordCount: number;
}

export interface LivePageSnapshotSummary {
  canonicalRoute: string;
  exists: boolean;
  h1: string | null;
  h2Count: number;
  existingFaqCount: number;
}

export interface SeoTechnicalBrief {
  query: string;
  currentMetrics: {
    impressions: number;
    clicks: number;
    position: number;
    ctr: number;
  };
  searchIntent: SeoSearchIntent;
  statutoryCategory?: SeoStatutoryCategory;
  targetCanonicalUrl: string;
  targetPageExistingH1?: string;
  livePageSnapshot?: LivePageSnapshot;
  queryClusterProfile?: QueryClusterProfile;
  characterBudgets: {
    titleMin: number;
    titleMax: number;
    metaMin: number;
    metaMax: number;
    titleMaxPixels?: number;
    metaMaxPixels?: number;
  };
  statutoryInvariants: {
    weeklyCapGB: number;
    weeklyCapNI: number;
    taxFreeThreshold: number;
    unfairDismissalCap: number;
    protectiveAwardDays: number;
  };
  schemaSpecification: {
    type: 'WebApplication' | 'Article' | 'HowTo' | 'FAQPage';
    primarySubject: string;
    targetFaqQuestion: string;
  };
  internalLinkGraph: {
    sourceRoutes: string[];
    destinationRoute: string;
    exactAnchorText: string;
  };
}

export interface ConversionCopyPackage {
  calibratedTitle: string;
  calibratedMetaDescription: string;
  answerFirstFaq: {
    question: string;
    answer: string;
    characterCount: number;
  };
  contextualInternalLinkBlock: {
    sourceRoute: string;
    targetRoute: string;
    anchorText: string;
    surroundingText: string;
  };
  ctaText: string;
  brandComplianceReport: {
    zeroEmDashes: boolean;
    zeroBannedUsTerms: boolean;
    ukSpellingVerified: boolean;
    employerFeesMentioned: boolean;
    statutoryAccuracyVerified: boolean;
  };
  workedExample?: StatutoryWorkedCaseStudy;
  comparisonTable?: StatutoryComparisonTableData;
  inProsePlacement?: InProseLinkPlacement;
  contentGapBrief?: ContentGapBrief;
  digitalPrPitch?: DigitalPrPitchBrief;
  contentDepthUpgrade?: ContentDepthUpgradeBrief;
}

export interface DigitalPrPitchBrief {
  pitchAngle: string;
  targetJournalists: string;
  hookHeadline: string;
  keyStatSummary: string;
  sourceDataAsset: string; // e.g. '/tribunal-backlog-tracker/' | '/statutory-rates-history/' | '/reports/uk-settlement-index-2026/'
  recommendedOutreachCopy: string;
}

export interface ContentDepthUpgradeBrief {
  recommendedModule: 'INTERACTIVE_CALCULATOR_CARD' | 'STATUTORY_WORKED_TABLE' | 'HISTORIC_RATE_COMPARATOR';
  targetSectionH2: string;
  interactiveToolToEmbed: string;
  proposedTableSummary?: string;
  expectedUserValueBenefit: string;
}

export interface StatutoryWorkedCaseStudy {
  caseTitle: string;
  jobTitle: string;
  grossSalary: number;
  yearsOfService: number;
  age: number;
  statutoryRedundancyFloor: number;
  noticePayPilon: number;
  exGratiaCompensation: number;
  totalSettlementOffer: number;
  taxFreePortion: number; // s.403 ITEPA 2003 up to £30,000
  taxablePortion: number;
  estimatedNetTakeHome: number;
  statutoryCitations: string[]; // e.g. ["ERA 1996 s.162", "ITEPA 2003 s.403", "PENP s.402D"]
  narrativeBreakdown: string;
}

export interface StatutoryComparisonTableRow {
  element: string;
  statutoryBasis: string;
  standardCapGB: string;
  standardCapNI: string;
  taxTreatment: string;
  eligibilityRule: string;
}

export interface StatutoryComparisonTableData {
  tableTitle: string;
  caption?: string;
  headers: string[];
  rows: StatutoryComparisonTableRow[];
  footnoteCitation?: string;
}

export interface InProseLinkPlacement {
  targetFilePath: string; // e.g. "app/guides/average-settlement-agreement-payout-uk/page.tsx"
  sourceRoute: string;    // e.g. "/guides/average-settlement-agreement-payout-uk/"
  destinationRoute: string; // e.g. "/settlement-agreement-tax-calculator/"
  matchedExcerpt: string; // Exact existing sentence or paragraph fragment
  replacementExcerpt: string; // Updated snippet containing contextual anchor
  anchorText: string;     // Exact anchor text
  gitDiffPreview?: string;
  relevanceRationale: string;
}

export interface ContentGapBrief {
  proposedSlug: string; // e.g. "/guides/constructive-dismissal-settlement-agreement/"
  suggestedH1: string;
  primaryCluster: string;
  monthlySearchVolume: number;
  searchIntent: SeoSearchIntent;
  targetAudiencePainPoint: string;
  statutoryAnchors: string[];
  recommendedOutline: string[];
  internalLinkDestinations: string[];
}

export interface StatutoryAuditVerdict {
  isCompliant: boolean;
  governingLegislation: string[];
  statutoryCapsVerified: {
    weeklyCapGB: number;
    weeklyCapNI: number;
    taxFreeThreshold: number;
    unfairDismissalCap: number;
    protectiveAwardDays: number;
  };
  sraBoundaryPassed: boolean;
  issues: string[];
}

export interface AntiAiQualityVerdict {
  authenticityScore: number; // 0-100%
  isLowEffort: boolean;
  burstinessScore: number;   // Variance in sentence rhythm
  answerFirstVerified: boolean;
  roboticMarkersFound: string[];
  humanTouchImprovements: string[];
}

export type SeoActionLifecycleStatus =
  | 'STAGED'
  | 'VALIDATED'
  | 'CANARY'
  | 'APPLIED'
  | 'PERMANENT'
  | 'ROLLED_BACK'
  | 'REJECTED';

export type SeoActuationScope = 'FULL_META_AND_FAQ' | 'ADDITIVE_CONTENT_AND_LINKS';

export type SeoDeploymentRiskTier = 'LOW_RISK' | 'MEDIUM_RISK' | 'HIGH_RISK' | 'CRITICAL_RISK';

export interface SeoTradeOffSummary {
  whyTriggered: string;
  whatChanges: string;
  riskExplanation: string;
  preservesLiveTitle: boolean;
  baselineLiveTitle: string;
  droppedAnchorTokens: string[];
}

export interface SeoGuardrailPolicyRule {
  id: string;
  scopeType: 'GLOBAL' | 'ROUTE' | 'INTENT';
  scopeValue: string;
  ruleTitle: string;
  constraintDescription: string;
  lockTitleOverwrite?: boolean;
  requiredTokens?: string[];
  prohibitedPhrases?: string[];
  source: 'BASELINE_INVARIANT' | 'ADVERSARIAL_HEAD_PROMOTED' | 'HUMAN_ADMIN_PROMOTED';
  createdAt: string;
}

export interface AdversarialSeoReviewResult {
  verdict: 'APPROVED_AS_IS' | 'COUNTER_PLAN_RECOMMENDED' | 'VETO_DESTRUCTIVE';
  deploymentRisk: SeoDeploymentRiskTier;
  executiveSummary: string;
  critiquePoints: string[];
  counterProposal?: {
    calibratedTitle: string;
    calibratedMetaDescription: string;
    faqQuestion: string;
    faqAnswer: string;
    contextualLinkSnippet?: string;
    actuationScope: SeoActuationScope;
    targetCanonicalUrl?: string;
    actionType?: SeoActionType;
    workedExample?: StatutoryWorkedCaseStudy;
    comparisonTable?: StatutoryComparisonTableData;
    inProsePlacement?: InProseLinkPlacement;
    contentGapBrief?: ContentGapBrief;
  };
  candidatePolicyRule?: SeoGuardrailPolicyRule;
  evaluatedAt: string;
}

export type SeoActionType =
  | 'META_RECALIBRATION'
  | 'INTERNAL_LINK_BOOST'
  | 'SCHEMA_FAQ_SNIPPET'
  | 'FULL_CLUSTER_PACKAGE'
  | 'PILLAR_CONTENT_EXPANSION'
  | 'IN_PROSE_INTERNAL_LINK'
  | 'CANARY_TITLE_EXPERIMENT'
  | 'CONTENT_GAP_BRIEF'
  | 'STATUTORY_CASE_STUDY'
  | 'STATUTORY_COMPARISON_TABLE'
  | 'INTERACTIVE_TOOL_EMBED'
  | 'DIGITAL_PR_PITCH'
  | 'CONTENT_DEPTH_UPGRADE';

export interface AutonomousSeoActionPackage {
  id: string;
  query: string;
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  actionType: SeoActionType;
  actuationScope?: SeoActuationScope;
  deploymentRisk?: SeoDeploymentRiskTier;
  tradeOffSummary?: SeoTradeOffSummary;
  adversarialReview?: AdversarialSeoReviewResult;
  seoTechnicalBrief: SeoTechnicalBrief;
  copyPackage: ConversionCopyPackage;
  statutoryAudit: StatutoryAuditVerdict;
  antiAiQuality: AntiAiQualityVerdict;
  stagedDiffSummary: string;
  status: SeoActionLifecycleStatus;
  timestamp: string;
  workedExample?: StatutoryWorkedCaseStudy;
  comparisonTable?: StatutoryComparisonTableData;
  inProsePlacement?: InProseLinkPlacement;
  contentGapBrief?: ContentGapBrief;
  digitalPrPitch?: DigitalPrPitchBrief;
  contentDepthUpgrade?: ContentDepthUpgradeBrief;
}

export interface SeoAutonomousActionRecord {
  id?: string;
  run_id: string;
  query: string;
  action_type: string;
  priority: string;
  status: string;
  target_canonical_url: string;
  calibrated_title: string;
  calibrated_meta_description: string;
  faq_question: string;
  faq_answer: string;
  contextual_link_snippet: string;
  seo_brief: Record<string, any>;
  copy_package: Record<string, any>;
  statutory_audit: Record<string, any>;
  anti_ai_quality: Record<string, any>;
  created_at?: string;
}

export interface SeoRunLogRecord {
  id?: string;
  run_id: string;
  source: string;
  total_queries: number;
  total_impressions: number;
  total_clicks: number;
  avg_ctr: number;
  avg_position: number;
  actions_count: number;
  staged_packages_count: number;
  email_sent: boolean;
  digest_json: Record<string, any>;
  created_at?: string;
}

// ── Evidence-Bounded Inter-Agent Protocol (EBIAP) ─────────────────────────────

export type ClaimClassification =
  | 'STATUTORY_INVARIANT'     // Directly derived from UK statute (ERA 1996, ITEPA 2003)
  | 'SYSTEM_TELEMETRY'        // Live database query / authenticated telemetry
  | 'REGULATORY_STATUS'       // Verified SRA register / statutory body status
  | 'PURE_UX_NAVIGATION';     // Standard UI / navigation without empirical assertions

export interface AgentHandoffContract {
  taskId: string;
  sourceAgent: string;
  targetAgent: string;
  targetComponent: string;
  proposedAction: string;
  proposedCopyOrSpec: string;
  claimClassification: ClaimClassification;
  evidentiaryProofRequired: boolean;
  substantiationProof?: {
    statuteReference?: string;
    databaseQuery?: string;
    regulatoryId?: string;
    empiricalSourceUrl?: string;
  };
}

export interface HandoffValidationResult {
  isValid: boolean;
  rejectionReason?: string;
  interceptedViolations?: string[];
}


// ── Conversion Improvement Packages (CIP) & GA4 Behavioral Telemetry ─────────

export type CipCategory =
  | 'LEAKY_BUCKET_CONVERSION'
  | 'FUNNEL_STEP_DECAY'
  | 'PRIVACY_FRICTION_REDUCTION'
  | 'MOBILE_VIEWPORT_RECOVERY';

export type CipStatus = 'STAGED' | 'APPLIED' | 'REJECTED' | 'CANARY_OBSERVATION';

export interface ConversionImprovementPackage {
  id: string;
  targetRoute: string;
  targetComponent: string;
  category: CipCategory;
  metrics: {
    baselineConversionRate: number;
    observedDropOffPct: number;
    sampleSize: number;
    pValue: number;
    zScore: number;
    estimatedRecoverableLeads: number;
  };
  adversarialAnalysis: {
    frictionProsecutorPerspective: string;
    trustDefensePerspective: string;
    synthesizedInsight: string;
  };
  proposedDiff: {
    currentTextOrCta: string;
    proposedReplacement: string;
    placement: string;
  };
  regulatorySignoff: {
    sraCompliant: boolean;
    capCodeCompliant: boolean;
    statutoryBasis: string;
  };
  status: CipStatus;
  stagedAt: string;
  appliedAt?: string;
  canaryExpiresAt?: string;
}

// ── SEO Outcomes Ledger & Longitudinal Tracking ──────────────────────────────

export type OutcomeClassification =
  | 'CONFIRMED_UPLIFT'
  | 'STEADY_TRACKING'
  | 'NEUTRAL'
  | 'REGRESSION_ALERT'
  | 'ROLLED_BACK';

export interface SeoMetricSnapshot {
  position: number;
  impressions: number;
  clicks: number;
  ctr: number;
}

export interface CheckpointRecord {
  checkpointDay: 7 | 14 | 28;
  checkpointDate: string;
  metrics: SeoMetricSnapshot;
  rankImprovementPct: number;
  positionDelta: number;
  clickDelta: number;
  impressionsDelta: number;
  ctrDelta: number;
  classification: OutcomeClassification;
  /** Post-change measurement window (clean, excludes pre-change days). Absent on legacy checkpoints. */
  windowStart?: string;
  windowEnd?: string;
  windowDays?: number;
  /** Raw (un-normalised) metrics for the window; `metrics` holds the 28-day-equivalent values. */
  rawWindowMetrics?: SeoMetricSnapshot;
  /** OTP-verified commercial leads first-landing on the target page in the window. `null` = telemetry unavailable (never 0). */
  verifiedLeads?: number | null;
  /** `verifiedLeads` scaled to a 28-day equivalent for comparison with `baselineVerifiedLeads`. */
  verifiedLeads28dEq?: number | null;
}

/**
 * Provenance of a ledger entry. Only `live` entries with a real baseline may train the
 * strategy learner. `seed` entries are illustrative fixtures and `manual` entries are
 * hand-recorded incidents; both are kept for history but never learned from.
 */
export type OutcomesLedgerSource = 'live' | 'seed' | 'manual';

/** How the change reached the site. */
export type OutcomesActuationPath = 'RUNTIME_OVERLAY' | 'SOURCE_PR';

export interface OutcomesLedgerEntry {
  packageId: string;
  query: string;
  targetUrl: string;
  strategy: SeoActionType | string;
  appliedAt: string;
  lastAuditedAt?: string;
  status: 'APPLIED' | 'CANARY' | 'PERMANENT' | 'ROLLED_BACK' | 'REVERT_RECOMMENDED';
  source?: OutcomesLedgerSource;
  actuation?: OutcomesActuationPath;
  /** Merge commit SHA for SOURCE_PR changes (used to open a revert PR on regression). */
  commitSha?: string;
  /** Files changed by a SOURCE_PR actuation. */
  files?: string[];
  /** True when no real Day 0 metrics existed at application time. Never learned from. */
  baselineMissing?: boolean;
  /** True when the latest audit found the query/page absent from live GSC. */
  latestDataMissing?: boolean;
  /** Verified leads first-landing on the target page in the 28 days before the change. `null` = unavailable. */
  baselineVerifiedLeads?: number | null;
  baseline: SeoMetricSnapshot;
  latestMetrics?: SeoMetricSnapshot;
  rankImprovementPct?: number;
  clickDelta?: number;
  overallOutcome: OutcomeClassification;
  checkpoints: {
    day7?: CheckpointRecord;
    day14?: CheckpointRecord;
    day28?: CheckpointRecord;
  };
  notes?: string;
}

export interface OutcomesLedgerSummary {
  totalTracked: number;
  confirmedUplifts: number;
  steadyTracking: number;
  neutral: number;
  regressionAlerts: number;
  rolledBack: number;
  avgRankImprovementPct: number;
  totalClicksGained: number;
  winRatePct: number;
}

// ── Learned Strategy Weights & Statistical Optimisation ──────────────────────

export interface StrategyPerformanceStats {
  strategy: SeoActionType | string;
  sampleCount: number;
  wins: number;
  steady: number;
  neutrals: number;
  regressions: number;
  rollbacks: number;
  winRatePct: number;
  avgRankImprovementPct: number;
  avgClickDelta: number;
  /** Mean change in verified leads per 28 days vs baseline; `null` when lead telemetry is unavailable. */
  avgVerifiedLeadDelta?: number | null;
  weight: number;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'EMERGING';
  recommendation: string;
}

export interface LearnedStrategyProfile {
  generatedAt: string;
  totalOutcomesAnalysed: number;
  /** Ledger entries that were eligible to train weights (live, real baseline, >= 1 clean checkpoint). */
  learnableOutcomes?: number;
  /** Entries excluded from learning, by reason (seed, manual, baseline_missing, no_checkpoint). */
  excludedFromLearning?: Record<string, number>;
  topPerformingStrategy: SeoActionType | string;
  lowestPerformingStrategy: SeoActionType | string;
  strategyWeights: Record<string, number>;
  strategies: Record<string, StrategyPerformanceStats>;
  orchestratorDirectives: {
    preferredStrategies: string[];
    deprioritizedStrategies: string[];
    guidance: string[];
  };
}

// ── Graph 2: Research & New Page Publisher Types ─────────────────────────────

export type SeoTopicSource = 'graph1_gap' | 'gsc_unmapped' | 'forum_demand' | 'manual';

export type SeoTopicQueueStatus =
  | 'QUEUED'
  | 'IN_PROGRESS'
  | 'DUPLICATE_REDIRECT_G1'
  | 'AWAITING_SIGN_OFF'
  | 'PUBLISHED'
  | 'HUMAN_REJECTED'
  | 'FAILED_COMPLIANCE';

export interface SeoTopicQueueRecord {
  id?: string;
  slug: string;
  primary_query: string;
  supporting_queries: string[];
  source: SeoTopicSource;
  fallback_route?: string | null;
  route_fit_score?: number | null;
  impressions_28d: number;
  clicks_28d: number;
  lead_value_score: number;
  priority_score: number;
  status: SeoTopicQueueStatus;
  duplicate_of_route?: string | null;
  overlap_score?: number | null;
  suppressed_until?: string | null;
  lease_expires_at?: string | null;
  attempt_count?: number;
  pr_url?: string | null;
  pr_number?: number | null;
  agent_base_sha?: string | null;
  run_id?: string | null;
  decision_reason?: string | null;
  created_at?: string;
  updated_at?: string;
}

export type LaunchCohortStatus = 'INCUBATING' | 'INDEX_ALERT' | 'GRADUATED_TO_G1' | 'ARCHIVED';

export interface SeoLaunchCohortRecord {
  id?: string;
  topic_queue_id?: string | null;
  slug: string;
  canonical_url: string;
  primary_query: string;
  archetype: string;
  embedded_tool?: string | null;
  word_count: number;
  pr_url?: string | null;
  agent_base_sha?: string | null;
  merged_sha?: string | null;
  human_edit_distance: number;
  published_at: string;
  cohort_status: LaunchCohortStatus;
  graduated_at?: string | null;
  day7_indexed?: boolean | null;
  day7_impressions?: number | null;
  day7_position?: number | null;
  day7_checked_at?: string | null;
  day14_indexed?: boolean | null;
  day14_impressions?: number | null;
  day14_clicks?: number | null;
  day14_position?: number | null;
  day14_checked_at?: string | null;
  day28_impressions?: number | null;
  day28_clicks?: number | null;
  day28_position?: number | null;
  day28_calc_starts?: number | null;
  day28_leads?: number | null;
  day28_checked_at?: string | null;
  day60_impressions?: number | null;
  day60_clicks?: number | null;
  day60_position?: number | null;
  day60_calc_starts?: number | null;
  day60_leads?: number | null;
  day60_checked_at?: string | null;
  learning_distilled?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface SiteTopicIndexEntry {
  canonicalRoute: string;
  slug: string;
  category: 'guide' | 'calculator' | 'core' | 'other';
  title: string | null;
  h1: string | null;
  h2Headings: string[];
  existingFaqQuestions: string[];
  isNoIndex: boolean;
}

export type GuideArchetype =
  | 'STATUTORY_EXPLAINER'
  | 'DISPUTE_SCENARIO'
  | 'TAX_AND_PAYOUT'
  | 'CLAUSE_DEEP_DIVE'
  | 'PROCESS_TIMELINE';

export interface GuideResearchBrief {
  slug: string;
  primaryQuery: string;
  supportingQueries: string[];
  archetype: GuideArchetype;
  eyebrow: string;
  breadcrumbLabel: string;
  recommendedTitle: string;
  recommendedH1: string;
  targetMetaDescription: string;
  answerFirstAngle: string;
  embeddedTool: 'calculator' | 'redundancy' | 'tax' | 'unfair_dismissal' | 'none';
  statutoryReferences: Array<{
    statute: string;
    url: string;
    relevance: string;
  }>;
  outline: Array<{
    heading: string;
    keyPoints: string[];
    statutoryAnchor?: string;
  }>;
  ukEmployeeObjections: string[];
  internalLinkTargets: Array<{
    href: string;
    anchorText: string;
    reason: string;
  }>;
  govUkSourcesUsed: string[];
}

export interface GuideSectionDraft {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  calloutTitle?: string;
  calloutBody?: string;
}

export interface GuideFaqItem {
  q: string;
  a: string;
}

export interface GuideInternalLinkItem {
  href: string;
  label: string;
  context: string;
}

export interface GuideCalculatorCopy {
  badge?: string;
  title: string;
  subtitle: string;
  ctaText: string;
}

export interface GuideDraftDocument {
  slug: string;
  primaryQuery: string;
  archetype: GuideArchetype;
  eyebrow: string;
  breadcrumbLabel: string;
  title: string;
  metaDescription: string;
  h1: string;
  readTime: string;
  datePublished: string;
  answerFirstSummary: string;
  keyTakeaways: string[];
  sections: GuideSectionDraft[];
  faqs: GuideFaqItem[];
  internalLinks: GuideInternalLinkItem[];
  statutoryCitations: Array<{
    label: string;
    url: string;
  }>;
  embeddedTool: 'calculator' | 'redundancy' | 'tax' | 'unfair_dismissal' | 'none';
  calculatorCopy?: GuideCalculatorCopy;
}

export interface GuidePatchInstruction {
  fieldPath: string;
  issue: string;
  fixInstruction: string;
}

export interface LongFormGuideAuditResult {
  passed: boolean;
  wordCount: number;
  authenticityScore: number;
  burstinessScore: number;
  answerFirstVerified: boolean;
  violations: Array<{
    severity: 'CRITICAL' | 'WARNING';
    code: string;
    fieldPath: string;
    message: string;
  }>;
  patchInstructions: GuidePatchInstruction[];
}

export interface EditorialCriticVerdict {
  decision: 'APPROVE' | 'PATCH_FIELDS' | 'REJECT_TOPIC';
  overallScore: number;
  rationale: string;
  patchInstructions: GuidePatchInstruction[];
  legalRiskNotes: string[];
  providerUsed: string;
}
