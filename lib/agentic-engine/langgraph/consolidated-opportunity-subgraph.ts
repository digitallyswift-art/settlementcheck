/**
 * Production 2-Agent + Deterministic Gate LangGraph SEO Subgraph
 *
 * Implements the streamlined 5-node autonomous SEO pipeline:
 *   1. `seo_strategist_writer` (AI Agent #1: Live Page Reader + Strategy Skills + Copywriting)
 *   2. `deterministic_safety_gate` (Pure Code: UK Law + Anti-AI + Blast Radius + Validation)
 *   3. `adversarial_seo_critic` (AI Agent #2: Independent Reviewer + Counter-Proposal)
 *   4. `hitl_risk_gate` (Optional Human Pause via `interrupt()`)
 *   5. `finalize_package` (Pure Code: Final status & summary)
 */

import { END, interrupt, START, StateGraph } from '@langchain/langgraph';
import { STATUTORY_RATES_2026_27 } from '@/lib/statutory-rates';
import { AdversarialSeoHeadAgent } from '../agents/adversarial-seo-head-agent';
import { ConversionCopywriterAgent } from '../agents/conversion-copywriter-agent';
import { SeoArchitectAgent, type SeoAuditContext } from '../agents/seo-architect-agent';
import { AntiAiQualityGuard } from '../guardrails/anti-ai-quality-guard';
import {
  evaluateSeoBlastRadius,
  normalizeCanonicalPath,
  resolveSafeActuationScope,
} from '../guardrails/seo-blast-radius-guard';
import { SeoWorkflowOrchestrator } from '../orchestrator/seo-workflow-orchestrator';
import { SeoPolicyRegistry } from '../services/seo-policy-registry';
import { SeoStrategyLearner } from '../services/seo-strategy-learner';
import { readLivePage } from '../tools/live-page-reader';
import { auditSerpPixelBudgets } from '../tools/serp-pixel-calculator';
import type {
  AutonomousSeoActionPackage,
  ContentDepthUpgradeBrief,
  DigitalPrPitchBrief,
  SeoActionType,
} from '../types';
import { legalComplianceWorker } from '../workers/legal-compliance-worker';
import { seoCopyWorker } from '../workers/seo-copy-worker';
import { seoOpportunityWorker } from '../workers/seo-opportunity-worker';
import {
  type HitlDecision,
  type HitlInterruptPayload,
  type HitlResumePayload,
  type LangGraphTraceEvent,
  SeoOpportunityState,
  type SeoOpportunityStateType,
} from './state';

function makeTrace(
  node: string,
  state: SeoOpportunityStateType,
  startedAt: number,
  extra?: Partial<LangGraphTraceEvent>
): LangGraphTraceEvent {
  return {
    node,
    opportunityIndex: state.opportunityIndex,
    query: state.opportunity.query,
    durationMs: Date.now() - startedAt,
    revisionCount: state.revisionCount,
    timestamp: new Date().toISOString(),
    ...extra,
  };
}

function buildStagedDiffSummary(
  state: SeoOpportunityStateType,
  pkg: AutonomousSeoActionPackage
): string {
  const opp = state.opportunity;
  const seoBrief = pkg.seoTechnicalBrief;
  const copyPackage = pkg.copyPackage;
  const primaryAnchor = seoBrief.queryClusterProfile?.primaryAnchorQuery || opp.query;
  const pixelAudit = auditSerpPixelBudgets(
    copyPackage.calibratedTitle,
    copyPackage.calibratedMetaDescription
  );

  return `
### Action Proposal for "${opp.query}" (Pos ${opp.position.toFixed(1)} · ${opp.impressions} Impr)
- **Target URL**: ${seoBrief.targetCanonicalUrl}
- **Deployment Risk**: ${pkg.deploymentRisk} (${pkg.actuationScope})
- **Existing Page H1**: ${seoBrief.targetPageExistingH1 || 'N/A'}
- **Cluster Primary Anchor**: ${primaryAnchor}
- **Search Intent**: ${seoBrief.searchIntent} (${seoBrief.statutoryCategory || 'FINANCIAL_CALCULATION'})
- **Proposed Title**: ${copyPackage.calibratedTitle} (${copyPackage.calibratedTitle.length} chars · ${pixelAudit.titlePixels}px / ${pixelAudit.titleMaxPixels}px)
- **Proposed Meta**: ${copyPackage.calibratedMetaDescription} (${copyPackage.calibratedMetaDescription.length} chars · ${pixelAudit.metaPixels}px / ${pixelAudit.metaMaxPixels}px)
- **FAQ Snippet**: Q: ${copyPackage.answerFirstFaq.question} | A: ${copyPackage.answerFirstFaq.answer}
- **Contextual Inbound Link**: ${copyPackage.contextualInternalLinkBlock.surroundingText}
- **Statutory Audit**: ${pkg.statutoryAudit.isCompliant ? 'Passed (Compliant with UK Law)' : `Flagged: ${pkg.statutoryAudit.issues.join('; ')}`}
- **Anti-AI Authenticity Score**: ${pkg.antiAiQuality.authenticityScore}% (Burstiness: ${pkg.antiAiQuality.burstinessScore})
`.trim();
}

function buildActionPackageFromState(state: SeoOpportunityStateType): AutonomousSeoActionPackage {
  const opp = state.opportunity;
  const seoBrief = state.seoBrief!;
  const copyPackage = state.copyPackage!;
  const statutoryAudit = state.statutoryAudit!;
  const antiAiQuality = state.antiAiQuality!;
  const blast = state.blastRadius!;

  const pkg: AutonomousSeoActionPackage = {
    id: `pkg_${state.subRunId}_${state.opportunityIndex + 1}`,
    query: opp.query,
    priority: state.priority,
    actionType: state.actionType || 'META_RECALIBRATION',
    actuationScope: blast.actuationScope,
    deploymentRisk: blast.deploymentRisk,
    tradeOffSummary: blast.tradeOffSummary,
    adversarialReview: state.adversarialReview || undefined,
    seoTechnicalBrief: seoBrief,
    copyPackage,
    statutoryAudit,
    antiAiQuality,
    stagedDiffSummary: '',
    status: 'STAGED',
    timestamp: state.subTimestamp,
    workedExample: copyPackage.workedExample,
    comparisonTable: copyPackage.comparisonTable,
    inProsePlacement: copyPackage.inProsePlacement,
    contentGapBrief: copyPackage.contentGapBrief,
    digitalPrPitch: state.digitalPrPitch,
    contentDepthUpgrade: state.contentDepthUpgrade,
  };

  pkg.stagedDiffSummary = buildStagedDiffSummary(state, pkg);
  return pkg;
}

/**
 * AGENT #1: SEO Strategist & Writer (with Modular Skills)
 *
 * Replaces separate `opportunity_architect` and `conversion_copywriter` nodes.
 * On retries (`revisionFeedback.length > 0`), reuses the existing `seoBrief` and
 * passes the exact failure reasons into `ConversionCopywriterAgent.generateCopyPackage`.
 */
async function seoStrategistWriterNode(
  state: SeoOpportunityStateType
): Promise<Partial<SeoOpportunityStateType>> {
  const startedAt = Date.now();
  const opp = state.opportunity;
  const isRetry = state.revisionFeedback.length > 0 && state.seoBrief !== null;

  try {
  // Skill 1 & 2: Technical Brief + Policy/Strategy Selection (skipped on retry)
  let seoBrief = state.seoBrief;
  let actionType = state.actionType;
  let lockTitleByPolicy = state.lockTitleByPolicy;
  let priority = state.priority;
  let digitalPrPitch: DigitalPrPitchBrief | undefined = state.digitalPrPitch;
  let contentDepthUpgrade: ContentDepthUpgradeBrief | undefined = state.contentDepthUpgrade;

  if (!isRetry || !seoBrief) {
    // Live Page Reader skill: inspect live headings, FAQs, and copy before drafting
    const intent = SeoArchitectAgent.classifyIntent(opp.query);
    const resolvedRoute = SeoArchitectAgent.resolveCanonicalRoute(opp.query, intent, opp.targetUrl);
    const normalizedRoute = normalizeCanonicalPath(resolvedRoute);
    const livePage =
      opp.livePageSnapshot &&
      opp.livePageSnapshot.exists &&
      normalizeCanonicalPath(opp.livePageSnapshot.canonicalRoute) === normalizedRoute
        ? opp.livePageSnapshot
        : readLivePage(normalizedRoute);

    const enrichedOpp: SeoAuditContext = {
      ...opp,
      livePageSnapshot: livePage.exists ? livePage : opp.livePageSnapshot,
      targetPageExistingH1: livePage.h1 || opp.targetPageExistingH1,
    };

    const executedBrief = await seoOpportunityWorker.execute(enrichedOpp);
    seoBrief = livePage.exists
      ? {
          ...executedBrief,
          livePageSnapshot: livePage,
          targetPageExistingH1: livePage.h1 || executedBrief.targetPageExistingH1,
        }
      : executedBrief;

    const primaryAnchor = seoBrief.queryClusterProfile?.primaryAnchorQuery || opp.query;
    lockTitleByPolicy = SeoPolicyRegistry.isRouteTitleLocked(
      seoBrief.targetCanonicalUrl,
      opp.query,
      primaryAnchor
    );

    actionType = await SeoStrategyLearner.recommendOptimalStrategy({
      query: opp.query,
      position: opp.position,
      targetUrl: seoBrief.targetCanonicalUrl,
      lockTitleByPolicy,
    });

    priority = opp.impressions >= 100 ? 'CRITICAL' : opp.impressions >= 50 ? 'HIGH' : 'MEDIUM';

    const lowerQ = opp.query.toLowerCase();
    if (actionType === 'DIGITAL_PR_PITCH') {
      const asset =
        lowerQ.includes('rate') || lowerQ.includes('history')
          ? '/statutory-rates-history/'
          : lowerQ.includes('index') || lowerQ.includes('average') || lowerQ.includes('payout')
            ? '/reports/uk-settlement-index-2026/'
            : '/tribunal-backlog-tracker/';

      // Zero-fabrication: only statute-backed figures from lib/statutory-rates.ts. Tribunal wait-time
      // figures must be quoted from the linked MoJ source asset at pitch time, never hard-coded here.
      const rates = STATUTORY_RATES_2026_27;
      digitalPrPitch = {
        pitchAngle:
          'Rising statutory caps from 6 April 2026 and Employment Tribunal waiting times (cite the latest MoJ quarterly statistics) are pushing more disputes to settle before a hearing',
        targetJournalists:
          'Legal & HR Correspondents at Personnel Today, People Management, Law Society Gazette, Employment Law Journal',
        hookHeadline: `April 2026: Statutory Redundancy Cap Rises to £${rates.weeklyCapGB}/wk and Unfair Dismissal Cap to £${rates.compensatoryAwardLimitGB.toLocaleString('en-GB')} (removed from 1 January 2027)`,
        keyStatSummary: `From 6 April 2026 the statutory weekly pay cap is £${rates.weeklyCapGB} (GB) / £${rates.weeklyCapNI} (NI) and the compensatory award cap is £${rates.compensatoryAwardLimitGB.toLocaleString('en-GB')} (ERA 1996 s.124) for terminations before 1 January 2027; ERA 2025 s.25 removes it where employment ends on or after 1 January 2027. Tribunal wait-time figures: quote verbatim from the MoJ Tribunal Statistics Quarterly linked in ${asset}.`,
        sourceDataAsset: asset,
        recommendedOutreachCopy:
          'Offer journalists SettlementCheck\'s statutory rates history and tribunal timeline data, with every figure cited to legislation.gov.uk or the MoJ Tribunal Statistics Quarterly.',
      };
    } else if (actionType === 'CONTENT_DEPTH_UPGRADE' || actionType === 'STATUTORY_CASE_STUDY') {
      const toolToEmbed =
        lowerQ.includes('tax') || lowerQ.includes('30000')
          ? '/settlement-agreement-tax-calculator/'
          : lowerQ.includes('redundancy')
            ? '/redundancy-calculator/'
            : '/calculator/';

      contentDepthUpgrade = {
        recommendedModule:
          lowerQ.includes('tax') || lowerQ.includes('how much')
            ? 'STATUTORY_WORKED_TABLE'
            : 'INTERACTIVE_CALCULATOR_CARD',
        targetSectionH2: 'Calculate Your Statutory Baseline Under April 2026 Rates',
        interactiveToolToEmbed: toolToEmbed,
        proposedTableSummary: `Official 3-tier comparison matrix: Tier 1 Statutory Redundancy (ERA 1996 s.162, £${STATUTORY_RATES_2026_27.weeklyCapGB}/wk cap) vs Tier 2 Notice Pay PILON (taxable under s.402D) vs Tier 3 Genuine Compensation (tax-free up to £${STATUTORY_RATES_2026_27.taxFreeLimit.toLocaleString('en-GB')} under s.403 ITEPA 2003)`,
        expectedUserValueBenefit:
          'Delivers immediate self-service mathematical clarity to stressed employees, drastically reducing bounce rate and proving experiential depth to search engines.',
      };
    }
  } else if (!seoBrief.livePageSnapshot) {
    const livePage = readLivePage(seoBrief.targetCanonicalUrl);
    if (livePage.exists) {
      seoBrief = {
        ...seoBrief,
        livePageSnapshot: livePage,
        targetPageExistingH1: livePage.h1 || seoBrief.targetPageExistingH1,
      };
    }
  }

  // Skill 3: Draft SEO Copy Package (Title, Meta, FAQ, Internal Link)
  const copyPackage = isRetry
    ? await ConversionCopywriterAgent.generateCopyPackage(seoBrief, {
        revisionFeedback: state.revisionFeedback,
      })
    : await seoCopyWorker.execute(seoBrief);

  const livePageLabel = seoBrief.livePageSnapshot?.exists
    ? `${seoBrief.livePageSnapshot.canonicalRoute}[h2=${seoBrief.livePageSnapshot.h2Headings.length},faqs=${seoBrief.livePageSnapshot.existingFaqQuestions.length}]`
    : 'none';

  return {
    seoBrief,
    actionType: actionType || 'META_RECALIBRATION',
    lockTitleByPolicy,
    priority,
    digitalPrPitch,
    contentDepthUpgrade,
    copyPackage,
    counterApplied: false,
    gateDecision: null,
    branchError: null,
    traceEvents: [
      makeTrace('seo_strategist_writer', state, startedAt, {
        routingDecision: isRetry
          ? `retry_with_feedback(${state.revisionFeedback.length}, livePage=${seoBrief.livePageSnapshot?.exists ? seoBrief.livePageSnapshot.canonicalRoute : 'none'})`
          : `initial_draft(actionType=${actionType}, livePage=${livePageLabel})`,
      }),
    ],
  };
  } catch (err: any) {
    const errMsg = err?.message || String(err);
    console.error(`[Graph1][seo_strategist_writer] Isolated branch error for "${opp.query}":`, errMsg);
    return {
      branchError: `seo_strategist_writer failed: ${errMsg}`,
      gateDecision: 'FAIL_MAX_RETRIES',
      traceEvents: [
        makeTrace('seo_strategist_writer', state, startedAt, {
          routingDecision: `BRANCH_ERROR -> finalize_package (${errMsg.slice(0, 120)})`,
        }),
      ],
    };
  }
}

/**
 * DETERMINISTIC GATE: Pure-Code Safety, Legal & Schema Check
 *
 * Replaces separate `parallel_guards` and `validation_gate` nodes.
 * Runs 0 LLM calls for math, pixel budgets, UK statutory caps, and blast-radius tiering.
 */
async function deterministicSafetyGateNode(
  state: SeoOpportunityStateType
): Promise<Partial<SeoOpportunityStateType>> {
  const startedAt = Date.now();
  if (state.branchError || !state.seoBrief || !state.copyPackage) {
    return {
      gateDecision: 'FAIL_MAX_RETRIES',
      traceEvents: [
        makeTrace('deterministic_safety_gate', state, startedAt, {
          routingDecision: `SKIP_ON_BRANCH_ERROR -> finalize_package`,
        }),
      ],
    };
  }
  const opp = state.opportunity;
  const seoBrief = state.seoBrief;
  const copyPackage = state.copyPackage;
  const primaryAnchor = seoBrief.queryClusterProfile?.primaryAnchorQuery || opp.query;

  const existingScope = state.counterApplied
    ? state.blastRadius?.actuationScope || state.currentPackage?.actuationScope
    : undefined;

  const safeScope =
    existingScope ||
    resolveSafeActuationScope({
      query: opp.query,
      targetCanonicalUrl: seoBrief.targetCanonicalUrl,
      actionType: state.actionType || undefined,
      position: opp.position,
      primaryAnchorQuery: primaryAnchor,
      lockTitleByPolicy: state.lockTitleByPolicy,
    });

  const [statutoryAudit, antiAiQuality, blastRadius] = await Promise.all([
    legalComplianceWorker.execute({ copy: copyPackage, brief: seoBrief }),
    Promise.resolve(AntiAiQualityGuard.evaluateQuality(copyPackage)),
    Promise.resolve(
      evaluateSeoBlastRadius({
        query: opp.query,
        targetCanonicalUrl: seoBrief.targetCanonicalUrl,
        actionType: state.actionType || undefined,
        actuationScope: safeScope,
        position: opp.position,
        impressions: opp.impressions,
        ctr: opp.ctr,
        primaryAnchorQuery: primaryAnchor,
        targetPageExistingH1: seoBrief.targetPageExistingH1,
        calibratedTitle: copyPackage.calibratedTitle,
        calibratedMetaDescription: copyPackage.calibratedMetaDescription,
        faqQuestion: copyPackage.answerFirstFaq.question,
        faqAnswer: copyPackage.answerFirstFaq.answer,
        contextualLinkSnippet: copyPackage.contextualInternalLinkBlock.surroundingText,
      })
    ),
  ]);

  const nextStateForPkg: SeoOpportunityStateType = {
    ...state,
    statutoryAudit,
    antiAiQuality,
    blastRadius,
  };
  const pkg = buildActionPackageFromState(nextStateForPkg);
  const validation = SeoWorkflowOrchestrator.validateActionPackage(pkg);

  if (state.subSimulateInvalidFirstPass && state.revisionCount === 0 && state.opportunityIndex === 0) {
    validation.isValid = false;
    validation.errors.push(
      '[LAB_SIMULATION] Synthetic validation failure on pass 0 to demonstrate bounded self-correction cycle.'
    );
  }

  const passesContentAndLegalGates =
    validation.isValid &&
    pkg.statutoryAudit.isCompliant &&
    !pkg.antiAiQuality.isLowEffort;
  const passesAllGates =
    passesContentAndLegalGates && pkg.deploymentRisk !== 'CRITICAL_RISK';

  // Before Agent #2 reviews, only retry on content/legal/schema failures.
  // Allow CRITICAL_RISK blast-radius packages (e.g. core money page initial meta overwrite)
  // to reach adversarial_seo_critic so Agent #2 can issue a safe ADDITIVE_CONTENT_AND_LINKS counter-plan.
  if (!state.counterApplied && !state.criticReviewed) {
    if (!passesContentAndLegalGates && state.revisionCount < state.subMaxRevisions) {
      const newFeedback = [
        ...validation.errors,
        ...(pkg.statutoryAudit.isCompliant ? [] : pkg.statutoryAudit.issues),
        ...(pkg.antiAiQuality.isLowEffort ? ['Anti-AI guard flagged copy as low effort'] : []),
      ];

      return {
        statutoryAudit,
        antiAiQuality,
        blastRadius,
        currentPackage: pkg,
        validationResult: validation,
        revisionCount: state.revisionCount + 1,
        revisionFeedback: newFeedback,
        gateDecision: 'RETRY_WRITER',
        traceEvents: [
          makeTrace('deterministic_safety_gate', state, startedAt, {
            deploymentRisk: pkg.deploymentRisk,
            actuationScope: pkg.actuationScope,
            routingDecision: `RETRY (${state.revisionCount + 1}/${state.subMaxRevisions}) -> seo_strategist_writer`,
          }),
        ],
      };
    }

    return {
      statutoryAudit,
      antiAiQuality,
      blastRadius,
      currentPackage: pkg,
      validationResult: validation,
      gateDecision: passesContentAndLegalGates ? 'PASS' : 'FAIL_MAX_RETRIES',
      traceEvents: [
        makeTrace('deterministic_safety_gate', state, startedAt, {
          deploymentRisk: pkg.deploymentRisk,
          actuationScope: pkg.actuationScope,
          routingDecision: !passesContentAndLegalGates
            ? 'MAX_REVISIONS_EXHAUSTED -> finalize_package (REJECTED)'
            : pkg.deploymentRisk === 'CRITICAL_RISK'
              ? 'CRITICAL_RISK -> adversarial_seo_critic (awaiting safe counter-plan)'
              : 'PASS -> adversarial_seo_critic',
        }),
      ],
    };
  }

  // Post-critic re-check: enforce full passesAllGates (including CRITICAL_RISK).
  // Never route back to the writer here: a rewrite would discard the critic's counter-proposal
  // and reach finalize without any adversarial review (criticReviewed stays true). Reject with
  // reasons instead so the failure is visible and the opportunity is retried on a future run.
  if (!passesAllGates) {
    const rejectReasons = [
      ...validation.errors,
      ...(pkg.statutoryAudit.isCompliant ? [] : pkg.statutoryAudit.issues),
      ...(pkg.antiAiQuality.isLowEffort ? ['Anti-AI guard flagged copy as low effort'] : []),
      ...(pkg.deploymentRisk === 'CRITICAL_RISK' ? blastRadius.riskReasons : []),
    ];
    return {
      statutoryAudit,
      antiAiQuality,
      blastRadius,
      currentPackage: pkg,
      validationResult: validation,
      revisionFeedback: rejectReasons,
      gateDecision: 'FAIL_MAX_RETRIES',
      traceEvents: [
        makeTrace('deterministic_safety_gate', state, startedAt, {
          deploymentRisk: pkg.deploymentRisk,
          actuationScope: pkg.actuationScope,
          routingDecision: `POST_CRITIC_FAIL -> finalize_package (REJECTED: ${rejectReasons.slice(0, 2).join(' | ').slice(0, 160)})`,
        }),
      ],
    };
  }

  return {
    statutoryAudit,
    antiAiQuality,
    blastRadius,
    currentPackage: pkg,
    validationResult: validation,
    gateDecision: passesAllGates ? 'PASS' : 'FAIL_MAX_RETRIES',
    traceEvents: [
      makeTrace('deterministic_safety_gate', state, startedAt, {
        deploymentRisk: pkg.deploymentRisk,
        actuationScope: pkg.actuationScope,
        routingDecision: passesAllGates
          ? 'PASS (post-critic) -> finalize_or_hitl'
          : 'MAX_REVISIONS_OR_CRITICAL -> finalize_package (REJECTED)',
      }),
    ],
  };
}

/**
 * AGENT #2: Independent Adversarial SEO Critic
 *
 * Reviews the validated draft with fresh context. If it proposes safer changes,
 * applies them inline and marks `counterApplied = true` before one final deterministic re-check.
 */
async function adversarialSeoCriticNode(
  state: SeoOpportunityStateType
): Promise<Partial<SeoOpportunityStateType>> {
  const startedAt = Date.now();
  const opp = state.opportunity;
  const seoBrief = state.seoBrief!;
  const copyPackage = state.copyPackage!;
  const blast = state.blastRadius!;
  const primaryAnchor = seoBrief.queryClusterProfile?.primaryAnchorQuery || opp.query;

  let adversarialReview;
  try {
    adversarialReview = await AdversarialSeoHeadAgent.evaluatePackage({
      id: `pkg_${state.subRunId}_${state.opportunityIndex + 1}`,
      query: opp.query,
      targetCanonicalUrl: seoBrief.targetCanonicalUrl,
      actionType: state.actionType || 'META_RECALIBRATION',
      actuationScope: blast.actuationScope,
      position: opp.position,
      impressions: opp.impressions,
      ctr: opp.ctr,
      primaryAnchorQuery: primaryAnchor,
      targetPageExistingH1: seoBrief.targetPageExistingH1,
      calibratedTitle: copyPackage.calibratedTitle,
      calibratedMetaDescription: copyPackage.calibratedMetaDescription,
      faqQuestion: copyPackage.answerFirstFaq.question,
      faqAnswer: copyPackage.answerFirstFaq.answer,
      contextualLinkSnippet: copyPackage.contextualInternalLinkBlock?.surroundingText,
      workedExample: copyPackage.workedExample,
      comparisonTable: copyPackage.comparisonTable,
      inProsePlacement: copyPackage.inProsePlacement,
      contentGapBrief: copyPackage.contentGapBrief,
    });
  } catch (err: any) {
    const errMsg = err?.message || String(err);
    console.error(`[Graph1][adversarial_seo_critic] Isolated branch error for "${opp.query}":`, errMsg);
    return {
      criticReviewed: true,
      branchError: `adversarial_seo_critic failed: ${errMsg}`,
      traceEvents: [
        makeTrace('adversarial_seo_critic', state, startedAt, {
          routingDecision: `BRANCH_ERROR -> finalize_package (${errMsg.slice(0, 120)})`,
        }),
      ],
    };
  }

  const hasCounter =
    adversarialReview.verdict !== 'APPROVED_AS_IS' && Boolean(adversarialReview.counterProposal);

  if (!hasCounter) {
    return {
      adversarialReview,
      criticReviewed: true,
      traceEvents: [
        makeTrace('adversarial_seo_critic', state, startedAt, {
          deploymentRisk: adversarialReview.deploymentRisk,
          routingDecision: `${adversarialReview.verdict} -> finalize_or_hitl`,
        }),
      ],
    };
  }

  // Apply counter-proposal directly so we don't need a separate node
  const cp = adversarialReview.counterProposal!;
  const updatedCopy = {
    ...copyPackage,
    calibratedTitle: cp.calibratedTitle,
    calibratedMetaDescription: cp.calibratedMetaDescription,
    answerFirstFaq: {
      ...copyPackage.answerFirstFaq,
      question: cp.faqQuestion,
      answer: cp.faqAnswer,
      characterCount: cp.faqAnswer.length,
    },
    contextualInternalLinkBlock: { ...copyPackage.contextualInternalLinkBlock },
    workedExample: cp.workedExample ?? copyPackage.workedExample,
    comparisonTable: cp.comparisonTable ?? copyPackage.comparisonTable,
    inProsePlacement: cp.inProsePlacement ?? copyPackage.inProsePlacement,
    contentGapBrief: cp.contentGapBrief ?? copyPackage.contentGapBrief,
  };

  if (cp.contextualLinkSnippet) {
    updatedCopy.contextualInternalLinkBlock.surroundingText = cp.contextualLinkSnippet;
    const cpLinkMatch = cp.contextualLinkSnippet.match(/\[([^\]]+)\]\(([^)]+)\)/);
    if (cpLinkMatch && cpLinkMatch[2]) {
      updatedCopy.contextualInternalLinkBlock.targetRoute = cpLinkMatch[2].trim();
    }
  }

  return {
    adversarialReview,
    copyPackage: updatedCopy,
    actionType: cp.actionType || state.actionType,
    blastRadius: {
      ...blast,
      actuationScope: cp.actuationScope || blast.actuationScope,
    },
    counterApplied: true,
    criticReviewed: true,
    traceEvents: [
      makeTrace('adversarial_seo_critic', state, startedAt, {
        deploymentRisk: adversarialReview.deploymentRisk,
        actuationScope: cp.actuationScope || blast.actuationScope,
        routingDecision: `${adversarialReview.verdict} -> recheck deterministic_safety_gate`,
      }),
    ],
  };
}

async function hitlRiskGateNode(
  state: SeoOpportunityStateType
): Promise<Partial<SeoOpportunityStateType>> {
  const startedAt = Date.now();
  const pkg = state.currentPackage!;

  const payload: HitlInterruptPayload = {
    packageId: pkg.id,
    opportunityIndex: state.opportunityIndex,
    query: pkg.query,
    targetCanonicalUrl: pkg.seoTechnicalBrief.targetCanonicalUrl,
    deploymentRisk: pkg.deploymentRisk || 'HIGH_RISK',
    actuationScope: pkg.actuationScope || 'FULL_META_AND_FAQ',
    proposedTitle: pkg.copyPackage.calibratedTitle,
    reason: `Package flagged as ${pkg.deploymentRisk} with scope ${pkg.actuationScope} on ${pkg.seoTechnicalBrief.targetCanonicalUrl}`,
    allowedDecisions: ['approve', 'downgrade_to_additive', 'reject'],
  };

  const response = interrupt<HitlInterruptPayload, HitlResumePayload>(payload);
  // Fail-safe: a missing or malformed human decision rejects the package (never silently approves).
  const decision: HitlDecision =
    response?.decision === 'approve' || response?.decision === 'downgrade_to_additive' || response?.decision === 'reject'
      ? response.decision
      : 'reject';

  return {
    hitlDecision: decision,
    traceEvents: [
      makeTrace('hitl_risk_gate', state, startedAt, {
        deploymentRisk: pkg.deploymentRisk,
        actuationScope: pkg.actuationScope,
        routingDecision: `human_decision=${decision}`,
      }),
    ],
  };
}

async function finalizePackageNode(
  state: SeoOpportunityStateType
): Promise<Partial<SeoOpportunityStateType>> {
  const startedAt = Date.now();
  if (state.branchError && (!state.seoBrief || !state.copyPackage || !state.statutoryAudit || !state.antiAiQuality || !state.blastRadius)) {
    return {
      packages: [],
      traceEvents: [
        makeTrace('finalize_package', state, startedAt, {
          routingDecision: `status=BRANCH_ERROR (${state.branchError.slice(0, 120)})`,
        }),
      ],
    };
  }
  const pkg = buildActionPackageFromState(state);
  const validation = state.validationResult || SeoWorkflowOrchestrator.validateActionPackage(pkg);

  if (state.hitlDecision === 'downgrade_to_additive') {
    pkg.actuationScope = 'ADDITIVE_CONTENT_AND_LINKS';
    if (pkg.deploymentRisk === 'HIGH_RISK' || pkg.deploymentRisk === 'CRITICAL_RISK') {
      pkg.deploymentRisk = 'MEDIUM_RISK';
    }
  }

  const passesAllGates =
    !state.branchError &&
    validation.isValid &&
    pkg.statutoryAudit.isCompliant &&
    !pkg.antiAiQuality.isLowEffort &&
    pkg.deploymentRisk !== 'CRITICAL_RISK' &&
    state.hitlDecision !== 'reject';

  pkg.status = passesAllGates ? 'VALIDATED' : 'REJECTED';
  pkg.stagedDiffSummary = buildStagedDiffSummary(state, pkg);

  return {
    currentPackage: pkg,
    packages: [pkg],
    traceEvents: [
      makeTrace('finalize_package', state, startedAt, {
        deploymentRisk: pkg.deploymentRisk,
        actuationScope: pkg.actuationScope,
        routingDecision: `status=${pkg.status}`,
      }),
    ],
  };
}

function shouldHitlOrFinalize(
  state: SeoOpportunityStateType
): 'hitl_risk_gate' | 'finalize_package' {
  const pkg = state.currentPackage!;
  const validation = state.validationResult!;
  const passesAllGates =
    validation.isValid &&
    pkg.statutoryAudit.isCompliant &&
    !pkg.antiAiQuality.isLowEffort &&
    pkg.deploymentRisk !== 'CRITICAL_RISK';

  if (!passesAllGates || !state.subEnableHitl) return 'finalize_package';

  const normPath = normalizeCanonicalPath(pkg.seoTechnicalBrief.targetCanonicalUrl);
  const isCoreFullOverwrite =
    (normPath === '/' || normPath === '/calculator/') &&
    pkg.actuationScope === 'FULL_META_AND_FAQ';
  const isHighRisk =
    pkg.deploymentRisk === 'HIGH_RISK' || pkg.deploymentRisk === 'CRITICAL_RISK';

  return isHighRisk || isCoreFullOverwrite ? 'hitl_risk_gate' : 'finalize_package';
}

function routeAfterSafetyGate(
  state: SeoOpportunityStateType
): 'seo_strategist_writer' | 'adversarial_seo_critic' | 'hitl_risk_gate' | 'finalize_package' {
  if (state.branchError) {
    return 'finalize_package';
  }
  if (state.gateDecision === 'RETRY_WRITER') {
    return 'seo_strategist_writer';
  }
  if (state.gateDecision === 'FAIL_MAX_RETRIES') {
    return 'finalize_package';
  }

  if (!state.criticReviewed) {
    return 'adversarial_seo_critic';
  }

  return shouldHitlOrFinalize(state);
}

function routeAfterCritic(
  state: SeoOpportunityStateType
): 'deterministic_safety_gate' | 'hitl_risk_gate' | 'finalize_package' {
  if (state.branchError) {
    return 'finalize_package';
  }
  if (state.counterApplied) {
    return 'deterministic_safety_gate';
  }
  return shouldHitlOrFinalize(state);
}

/**
 * Compiles the consolidated 2-Agent + Deterministic Gate subgraph WITHOUT a checkpointer
 * so it inherits the parent graph's checkpointer.
 */
export function buildConsolidatedOpportunitySubgraph() {
  return new StateGraph(SeoOpportunityState)
    .addNode('seo_strategist_writer', seoStrategistWriterNode)
    .addNode('deterministic_safety_gate', deterministicSafetyGateNode)
    .addNode('adversarial_seo_critic', adversarialSeoCriticNode)
    .addNode('hitl_risk_gate', hitlRiskGateNode)
    .addNode('finalize_package', finalizePackageNode)
    .addEdge(START, 'seo_strategist_writer')
    .addEdge('seo_strategist_writer', 'deterministic_safety_gate')
    .addConditionalEdges('deterministic_safety_gate', routeAfterSafetyGate, {
      seo_strategist_writer: 'seo_strategist_writer',
      adversarial_seo_critic: 'adversarial_seo_critic',
      hitl_risk_gate: 'hitl_risk_gate',
      finalize_package: 'finalize_package',
    })
    .addConditionalEdges('adversarial_seo_critic', routeAfterCritic, {
      deterministic_safety_gate: 'deterministic_safety_gate',
      hitl_risk_gate: 'hitl_risk_gate',
      finalize_package: 'finalize_package',
    })
    .addEdge('hitl_risk_gate', 'finalize_package')
    .addEdge('finalize_package', END)
    .compile();
}
