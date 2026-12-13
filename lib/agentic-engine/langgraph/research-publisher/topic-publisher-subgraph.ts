/**
 * Graph 2 — Per-Topic Publisher Subgraph
 *
 * StateGraph pipeline for a single candidate UK settlement guide topic:
 *
 *   START
 *     └─► dedupe_check
 *           ├─► (duplicate / overlap) ─► reject_or_redirect_topic ─► END
 *           └─► (net-new) ─► research_topic
 *                              └─► draft_guide
 *                                    └─► compliance_and_critic_gate
 *                                          ├─► (APPROVE & clean) ─► render_bundle ─► END
 *                                          ├─► (PATCH_FIELDS & retries left) ─► patch_draft_fields ─┐
 *                                          │        ▲───────────────────────────────────────────────┘
 *                                          └─► (REJECT_TOPIC or retries exhausted) ─► reject_or_redirect_topic ─► END
 */

import { END, START, StateGraph } from '@langchain/langgraph';
import { AdversarialEditorialCriticAgent } from '../../agents/adversarial-editorial-critic-agent';
import { GuideDrafterAgent } from '../../agents/guide-drafter-agent';
import { GuideResearchAgent } from '../../agents/guide-research-agent';
import { AntiAiQualityGuard } from '../../guardrails/anti-ai-quality-guard';
import { GuideTsxRenderer } from '../../services/guide-tsx-renderer';
import { SeoStorageService } from '../../services/seo-storage-service';
import { checkTopicDuplicate } from '../../tools/topic-dedupe-checker';
import {
  TopicPublisherSubgraphState,
  type TopicPublisherSubgraphStateType,
  type TopicPublisherOutcome,
} from './state';

function addDaysIso(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

async function dedupeCheckNode(
  state: TopicPublisherSubgraphStateType
): Promise<Partial<TopicPublisherSubgraphStateType>> {
  const startedAt = Date.now();
  const dedupeResult = checkTopicDuplicate(state.topic.slug, state.topic.primary_query, {
    siteIndex: state.siteIndex,
    queueRecords: state.existingQueue.filter((r) => r.slug !== state.topic.slug),
  });

  if (dedupeResult.recommendation === 'PROCEED_NEW_GUIDE' && !state.dryRun) {
    await SeoStorageService.updateTopicQueueStatus(state.topic.slug, {
      status: 'IN_PROGRESS',
      run_id: state.runId,
    });
  }

  return {
    dedupeResult,
    traceEvents: [
      {
        node: 'dedupe_check',
        slug: state.topic.slug,
        durationMs: Date.now() - startedAt,
        routingDecision: `${dedupeResult.recommendation} (overlap=${dedupeResult.overlapScore})`,
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

function routeAfterDedupe(
  state: TopicPublisherSubgraphStateType
): 'research_topic' | 'reject_or_redirect_topic' {
  if (state.dedupeResult?.recommendation === 'PROCEED_NEW_GUIDE') {
    return 'research_topic';
  }
  return 'reject_or_redirect_topic';
}

async function researchTopicNode(
  state: TopicPublisherSubgraphStateType
): Promise<Partial<TopicPublisherSubgraphStateType>> {
  const startedAt = Date.now();
  const { brief, govUkResult, providerUsed } = await GuideResearchAgent.researchTopic({
    topic: state.topic,
    siteIndex: state.siteIndex,
    memory: state.memory,
    skipLiveGovUkFetch: state.skipLiveGovUkFetch,
  });

  return {
    researchBrief: brief,
    traceEvents: [
      {
        node: 'research_topic',
        slug: state.topic.slug,
        durationMs: Date.now() - startedAt,
        routingDecision: `archetype=${brief.archetype}, govuk=${govUkResult.source}(${govUkResult.hits.length}), provider=${providerUsed}`,
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

async function draftGuideNode(
  state: TopicPublisherSubgraphStateType
): Promise<Partial<TopicPublisherSubgraphStateType>> {
  const startedAt = Date.now();
  if (!state.researchBrief) {
    throw new Error(`Missing researchBrief for slug "${state.topic.slug}"`);
  }

  const { draft, providerUsed } = await GuideDrafterAgent.draftGuide(
    state.researchBrief,
    state.memory
  );

  return {
    draft,
    traceEvents: [
      {
        node: 'draft_guide',
        slug: state.topic.slug,
        durationMs: Date.now() - startedAt,
        routingDecision: `sections=${draft.sections.length}, faqs=${draft.faqs.length}, provider=${providerUsed}`,
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

async function complianceAndCriticGateNode(
  state: TopicPublisherSubgraphStateType
): Promise<Partial<TopicPublisherSubgraphStateType>> {
  const startedAt = Date.now();
  if (!state.draft) {
    throw new Error(`Missing draft for slug "${state.topic.slug}"`);
  }

  const deterministicAudit = AntiAiQualityGuard.auditLongFormGuideDraft(state.draft);
  const hasCriticalDeterministic = deterministicAudit.violations.some((v) => v.severity === 'CRITICAL');

  // Token optimisation: if deterministic guard caught CRITICAL violations and retries remain,
  // skip the expensive LLM Critic call on this pass and patch deterministic issues immediately.
  const criticVerdict =
    hasCriticalDeterministic && state.patchAttempts < state.maxPatchRetries
      ? {
          decision: 'PATCH_FIELDS' as const,
          overallScore: deterministicAudit.authenticityScore,
          rationale: `Skipped LLM Critic on pass ${state.patchAttempts} because deterministic guard caught CRITICAL violation(s). Patching first.`,
          patchInstructions: deterministicAudit.patchInstructions,
          legalRiskNotes: [],
          providerUsed: 'deterministic_short_circuit',
        }
      : await AdversarialEditorialCriticAgent.reviewDraft({
          draft: state.draft,
          deterministicAudit,
          memory: state.memory,
        });

  const decisionSummary = `audit=${deterministicAudit.passed ? 'PASS' : 'FAIL'}(score=${deterministicAudit.authenticityScore}, violations=${deterministicAudit.violations.length}), critic=${criticVerdict.decision}(${criticVerdict.overallScore})`;

  return {
    deterministicAudit,
    criticVerdict,
    traceEvents: [
      {
        node: 'compliance_and_critic_gate',
        slug: state.topic.slug,
        durationMs: Date.now() - startedAt,
        routingDecision: decisionSummary,
        patchAttempt: state.patchAttempts,
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

function routeAfterComplianceGate(
  state: TopicPublisherSubgraphStateType
): 'render_bundle' | 'patch_draft_fields' | 'reject_or_redirect_topic' {
  const auditPassed = Boolean(state.deterministicAudit?.passed);
  const criticDecision = state.criticVerdict?.decision;

  if (auditPassed && criticDecision === 'APPROVE') {
    return 'render_bundle';
  }

  if (criticDecision === 'REJECT_TOPIC') {
    return 'reject_or_redirect_topic';
  }

  const hasPatches =
    (state.criticVerdict?.patchInstructions?.length || 0) > 0 ||
    (state.deterministicAudit?.patchInstructions?.length || 0) > 0;

  if (state.patchAttempts < state.maxPatchRetries && hasPatches) {
    return 'patch_draft_fields';
  }

  return 'reject_or_redirect_topic';
}

async function patchDraftFieldsNode(
  state: TopicPublisherSubgraphStateType
): Promise<Partial<TopicPublisherSubgraphStateType>> {
  const startedAt = Date.now();
  if (!state.draft) {
    throw new Error(`Missing draft during patch for slug "${state.topic.slug}"`);
  }

  const instructions =
    state.criticVerdict?.patchInstructions && state.criticVerdict.patchInstructions.length > 0
      ? state.criticVerdict.patchInstructions
      : state.deterministicAudit?.patchInstructions || [];

  const nextAttempt = state.patchAttempts + 1;
  const { draft: patchedDraft, providerUsed } = await GuideDrafterAgent.patchGuideDraftFields(
    state.draft,
    instructions,
    state.memory
  );

  return {
    draft: patchedDraft,
    patchAttempts: nextAttempt,
    traceEvents: [
      {
        node: 'patch_draft_fields',
        slug: state.topic.slug,
        durationMs: Date.now() - startedAt,
        routingDecision: `Loop 1 surgical patch #${nextAttempt} (${instructions.length} instruction(s), provider=${providerUsed})`,
        patchAttempt: nextAttempt,
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

async function renderBundleNode(
  state: TopicPublisherSubgraphStateType
): Promise<Partial<TopicPublisherSubgraphStateType>> {
  const startedAt = Date.now();
  if (!state.draft) {
    throw new Error(`Missing draft at render_bundle for slug "${state.topic.slug}"`);
  }

  const bundle = GuideTsxRenderer.renderBundle(state.draft);

  if (!state.dryRun) {
    GuideTsxRenderer.writeBundleToDisk(bundle);
    await SeoStorageService.updateTopicQueueStatus(state.topic.slug, {
      status: 'AWAITING_SIGN_OFF',
      run_id: state.runId,
      decision_reason: `Rendered ${bundle.pageRelativePath} & ${bundle.registryRelativePath} (authenticity=${state.deterministicAudit?.authenticityScore ?? 0}, critic=${state.criticVerdict?.overallScore ?? 0}). Awaiting human PR sign-off.`,
    });
  }

  const outcome: TopicPublisherOutcome = {
    slug: bundle.slug,
    primaryQuery: state.topic.primary_query,
    status: 'READY_FOR_PR',
    reason: state.dryRun
      ? `Dry-run validated (${state.deterministicAudit?.wordCount ?? 0} words, authenticity ${state.deterministicAudit?.authenticityScore ?? 0}/100, critic ${state.criticVerdict?.overallScore ?? 0}/100).`
      : `Rendered to disk and staged for review-required PR (${bundle.pageRelativePath}).`,
    canonicalUrl: bundle.canonicalUrl,
    pageRelativePath: bundle.pageRelativePath,
    registryRelativePath: bundle.registryRelativePath,
    archetype: state.draft.archetype,
    authenticityScore: state.deterministicAudit?.authenticityScore,
    wordCount: state.deterministicAudit?.wordCount,
    criticScore: state.criticVerdict?.overallScore,
    criticDecision: state.criticVerdict?.decision,
    patchAttempts: state.patchAttempts,
    legalRiskNotes: state.criticVerdict?.legalRiskNotes || [],
    bundle,
  };

  return {
    renderedBundle: bundle,
    outcomes: [outcome],
    traceEvents: [
      {
        node: 'render_bundle',
        slug: state.topic.slug,
        durationMs: Date.now() - startedAt,
        routingDecision: state.dryRun
          ? `DRY_RUN_RENDERED (${bundle.pageTsx.length} bytes)`
          : `WRITTEN_TO_DISK (${bundle.pageRelativePath})`,
        patchAttempt: state.patchAttempts,
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

async function rejectOrRedirectTopicNode(
  state: TopicPublisherSubgraphStateType
): Promise<Partial<TopicPublisherSubgraphStateType>> {
  const startedAt = Date.now();
  const dedupe = state.dedupeResult;

  let outcome: TopicPublisherOutcome;

  if (dedupe && dedupe.recommendation === 'REDIRECT_TO_G1_ADDITIVE') {
    if (!state.dryRun) {
      await SeoStorageService.updateTopicQueueStatus(state.topic.slug, {
        status: 'DUPLICATE_REDIRECT_G1',
        duplicate_of_route: dedupe.matchedRoute,
        suppressed_until: addDaysIso(60),
        decision_reason: dedupe.reason,
        run_id: state.runId,
      });
    }
    outcome = {
      slug: state.topic.slug,
      primaryQuery: state.topic.primary_query,
      status: 'REDIRECTED_TO_G1',
      reason: dedupe.reason,
      matchedDuplicateRoute: dedupe.matchedRoute,
      patchAttempts: state.patchAttempts,
      legalRiskNotes: [],
    };
  } else if (dedupe && dedupe.recommendation === 'SKIP_ALREADY_QUEUED') {
    outcome = {
      slug: state.topic.slug,
      primaryQuery: state.topic.primary_query,
      status: 'SKIPPED_DUPLICATE',
      reason: dedupe.reason,
      matchedDuplicateRoute: dedupe.matchedRoute,
      patchAttempts: state.patchAttempts,
      legalRiskNotes: [],
    };
  } else {
    const violations = state.deterministicAudit?.violations.map((v) => v.code).join(', ') || 'none';
    const rationale =
      state.criticVerdict?.rationale ||
      `Failed compliance gate after ${state.patchAttempts} patch attempt(s) (violations: ${violations}).`;

    if (!state.dryRun) {
      await SeoStorageService.updateTopicQueueStatus(state.topic.slug, {
        status: 'HUMAN_REJECTED',
        suppressed_until: addDaysIso(30),
        decision_reason: rationale,
        run_id: state.runId,
      });
    }

    outcome = {
      slug: state.topic.slug,
      primaryQuery: state.topic.primary_query,
      status: 'REJECTED_COMPLIANCE',
      reason: rationale,
      archetype: state.draft?.archetype,
      authenticityScore: state.deterministicAudit?.authenticityScore,
      wordCount: state.deterministicAudit?.wordCount,
      criticScore: state.criticVerdict?.overallScore,
      criticDecision: state.criticVerdict?.decision,
      patchAttempts: state.patchAttempts,
      legalRiskNotes: state.criticVerdict?.legalRiskNotes || [],
    };
  }

  return {
    outcomes: [outcome],
    traceEvents: [
      {
        node: 'reject_or_redirect_topic',
        slug: state.topic.slug,
        durationMs: Date.now() - startedAt,
        routingDecision: `${outcome.status}: ${outcome.reason.slice(0, 120)}`,
        patchAttempt: state.patchAttempts,
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

/**
 * Compiles the per-topic Graph 2 publisher subgraph.
 */
export function buildTopicPublisherSubgraph() {
  const graph = new StateGraph(TopicPublisherSubgraphState)
    .addNode('dedupe_check', dedupeCheckNode)
    .addNode('research_topic', researchTopicNode)
    .addNode('draft_guide', draftGuideNode)
    .addNode('compliance_and_critic_gate', complianceAndCriticGateNode)
    .addNode('patch_draft_fields', patchDraftFieldsNode)
    .addNode('render_bundle', renderBundleNode)
    .addNode('reject_or_redirect_topic', rejectOrRedirectTopicNode)
    .addEdge(START, 'dedupe_check')
    .addConditionalEdges('dedupe_check', routeAfterDedupe, {
      research_topic: 'research_topic',
      reject_or_redirect_topic: 'reject_or_redirect_topic',
    })
    .addEdge('research_topic', 'draft_guide')
    .addEdge('draft_guide', 'compliance_and_critic_gate')
    .addConditionalEdges('compliance_and_critic_gate', routeAfterComplianceGate, {
      render_bundle: 'render_bundle',
      patch_draft_fields: 'patch_draft_fields',
      reject_or_redirect_topic: 'reject_or_redirect_topic',
    })
    .addEdge('patch_draft_fields', 'compliance_and_critic_gate')
    .addEdge('render_bundle', END)
    .addEdge('reject_or_redirect_topic', END);

  return graph.compile();
}
