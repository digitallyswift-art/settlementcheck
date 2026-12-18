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
import { verifyRenderedGuideBundle } from '../../services/guide-bundle-verifier';
import { GuideTsxRenderer } from '../../services/guide-tsx-renderer';
import { SeoStorageService } from '../../services/seo-storage-service';
import { checkTopicDuplicate } from '../../tools/topic-dedupe-checker';
import {
  TopicPublisherSubgraphState,
  type TopicPublisherSubgraphStateType,
  type TopicPublisherOutcome,
} from './state';

function routeFromStart(
  state: TopicPublisherSubgraphStateType
): 'dedupe_check' | 'draft_guide' | 'patch_draft_fields' {
  if (state.resumeStage === 'step5_patch' && state.draft) {
    return 'patch_draft_fields';
  }
  if (state.resumeStage === 'step4_draft' && state.researchBrief) {
    return 'draft_guide';
  }
  return 'dedupe_check';
}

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
    const leaseExpiresAt = new Date(Date.now() + 20 * 60 * 1000).toISOString();
    await SeoStorageService.updateTopicQueueStatus(state.topic.slug, {
      status: 'IN_PROGRESS',
      run_id: state.runId,
      lease_expires_at: leaseExpiresAt,
      attempt_count: (state.topic.attempt_count || 0) + 1,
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
  try {
    const { brief, govUkResult, providerUsed } = await GuideResearchAgent.researchTopic({
      topic: state.topic,
      siteIndex: state.siteIndex,
      memory: state.memory,
      skipLiveGovUkFetch: state.skipLiveGovUkFetch,
    });

    return {
      researchBrief: brief,
      branchError: null,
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
  } catch (err: any) {
    const errMsg = err?.message || String(err);
    console.error(`[Graph2][research_topic] Isolated error for "${state.topic.slug}":`, errMsg);
    return {
      branchError: `research_topic failed: ${errMsg}`,
      traceEvents: [
        {
          node: 'research_topic',
          slug: state.topic.slug,
          durationMs: Date.now() - startedAt,
          routingDecision: `ERROR: ${errMsg.slice(0, 120)}`,
          timestamp: new Date().toISOString(),
        },
      ],
    };
  }
}

function routeAfterResearch(
  state: TopicPublisherSubgraphStateType
): 'draft_guide' | 'reject_or_redirect_topic' {
  return state.branchError || !state.researchBrief ? 'reject_or_redirect_topic' : 'draft_guide';
}

async function draftGuideNode(
  state: TopicPublisherSubgraphStateType
): Promise<Partial<TopicPublisherSubgraphStateType>> {
  const startedAt = Date.now();
  if (!state.researchBrief) {
    return {
      branchError: `Missing researchBrief for slug "${state.topic.slug}"`,
      traceEvents: [
        {
          node: 'draft_guide',
          slug: state.topic.slug,
          durationMs: Date.now() - startedAt,
          routingDecision: 'ERROR: missing researchBrief',
          timestamp: new Date().toISOString(),
        },
      ],
    };
  }

  try {
    if (state.resumeStage === 'step4_draft' && !state.dryRun) {
      const leaseExpiresAt = new Date(Date.now() + 20 * 60 * 1000).toISOString();
      await SeoStorageService.updateTopicQueueStatus(state.topic.slug, {
        status: 'IN_PROGRESS',
        run_id: state.runId,
        suppressed_until: null,
        lease_expires_at: leaseExpiresAt,
      });
    }

    const { draft, providerUsed } = await GuideDrafterAgent.draftGuide(
      state.researchBrief,
      state.memory
    );

    return {
      draft,
      branchError: null,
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
  } catch (err: any) {
    const errMsg = err?.message || String(err);
    console.error(`[Graph2][draft_guide] Isolated error for "${state.topic.slug}":`, errMsg);
    return {
      branchError: `draft_guide failed: ${errMsg}`,
      traceEvents: [
        {
          node: 'draft_guide',
          slug: state.topic.slug,
          durationMs: Date.now() - startedAt,
          routingDecision: `ERROR: ${errMsg.slice(0, 120)}`,
          timestamp: new Date().toISOString(),
        },
      ],
    };
  }
}

function routeAfterDraft(
  state: TopicPublisherSubgraphStateType
): 'compliance_and_critic_gate' | 'reject_or_redirect_topic' {
  return state.branchError || !state.draft ? 'reject_or_redirect_topic' : 'compliance_and_critic_gate';
}

async function complianceAndCriticGateNode(
  state: TopicPublisherSubgraphStateType
): Promise<Partial<TopicPublisherSubgraphStateType>> {
  const startedAt = Date.now();
  if (state.branchError) {
    return {
      traceEvents: [
        {
          node: 'compliance_and_critic_gate',
          slug: state.topic.slug,
          durationMs: Date.now() - startedAt,
          routingDecision: 'SKIP_ON_BRANCH_ERROR -> reject_or_redirect_topic',
          timestamp: new Date().toISOString(),
        },
      ],
    };
  }
  if (!state.draft) {
    return {
      branchError: `Missing draft for slug "${state.topic.slug}"`,
      traceEvents: [
        {
          node: 'compliance_and_critic_gate',
          slug: state.topic.slug,
          durationMs: Date.now() - startedAt,
          routingDecision: 'ERROR: missing draft',
          timestamp: new Date().toISOString(),
        },
      ],
    };
  }

  const deterministicAudit = AntiAiQualityGuard.auditLongFormGuideDraft(state.draft);
  const hasCriticalDeterministic = deterministicAudit.violations.some((v) => v.severity === 'CRITICAL');

  // Decoupled retry budget: deterministic failures use `deterministicPatchAttempts` (max `maxPatchRetries`)
  // so they NEVER starve the LLM Adversarial Critic of its own `criticPatchAttempts` budget (`maxCriticRetries`).
  if (!deterministicAudit.passed) {
    const canDeterministicPatch =
      state.deterministicPatchAttempts < state.maxPatchRetries &&
      deterministicAudit.patchInstructions.length > 0;
    const criticVerdict = {
      decision: canDeterministicPatch ? ('PATCH_FIELDS' as const) : ('REJECT_TOPIC' as const),
      overallScore: deterministicAudit.authenticityScore,
      rationale: canDeterministicPatch
        ? `Skipped LLM Critic on deterministic pass ${state.deterministicPatchAttempts} (${hasCriticalDeterministic ? 'CRITICAL' : 'audit'} violation(s)). Patching deterministic issues first.`
        : `Deterministic compliance gate failed after ${state.deterministicPatchAttempts} patch attempt(s).`,
      patchInstructions: deterministicAudit.patchInstructions,
      legalRiskNotes: [],
      providerUsed: 'deterministic_short_circuit',
    };

    const decisionSummary = `audit=FAIL(score=${deterministicAudit.authenticityScore}, violations=${deterministicAudit.violations.length}), detRetries=${state.deterministicPatchAttempts}/${state.maxPatchRetries}, route=${canDeterministicPatch ? 'PATCH_DETERMINISTIC' : 'REJECT'}`;
    return {
      deterministicAudit,
      criticVerdict,
      lastPatchSource: canDeterministicPatch ? 'deterministic' : null,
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

  // Deterministic gate passed cleanly — now invoke the Adversarial Editorial Critic
  const criticVerdict = await AdversarialEditorialCriticAgent.reviewDraft({
    draft: state.draft,
    deterministicAudit,
    memory: state.memory,
  });

  const decisionSummary = `audit=PASS(score=${deterministicAudit.authenticityScore}), critic=${criticVerdict.decision}(${criticVerdict.overallScore}, criticRetries=${state.criticPatchAttempts}/${state.maxCriticRetries})`;

  return {
    deterministicAudit,
    criticVerdict,
    lastPatchSource: criticVerdict.decision === 'PATCH_FIELDS' ? 'critic' : null,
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
  if (state.branchError) {
    return 'reject_or_redirect_topic';
  }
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

  if (!hasPatches) {
    return 'reject_or_redirect_topic';
  }

  if (state.lastPatchSource === 'deterministic') {
    return state.deterministicPatchAttempts < state.maxPatchRetries
      ? 'patch_draft_fields'
      : 'reject_or_redirect_topic';
  }

  if (state.lastPatchSource === 'critic') {
    return state.criticPatchAttempts < state.maxCriticRetries
      ? 'patch_draft_fields'
      : 'reject_or_redirect_topic';
  }

  return 'reject_or_redirect_topic';
}

async function patchDraftFieldsNode(
  state: TopicPublisherSubgraphStateType
): Promise<Partial<TopicPublisherSubgraphStateType>> {
  const startedAt = Date.now();
  if (!state.draft) {
    return {
      branchError: `Missing draft during patch for slug "${state.topic.slug}"`,
      traceEvents: [
        {
          node: 'patch_draft_fields',
          slug: state.topic.slug,
          durationMs: Date.now() - startedAt,
          routingDecision: 'ERROR: missing draft',
          timestamp: new Date().toISOString(),
        },
      ],
    };
  }

  if (state.resumeStage === 'step5_patch' && !state.dryRun && state.patchAttempts === 0) {
    const leaseExpiresAt = new Date(Date.now() + 20 * 60 * 1000).toISOString();
    await SeoStorageService.updateTopicQueueStatus(state.topic.slug, {
      status: 'IN_PROGRESS',
      run_id: state.runId,
      suppressed_until: null,
      lease_expires_at: leaseExpiresAt,
    });
  }

  const source = state.lastPatchSource || 'deterministic';
  const baseInstructions =
    source === 'verify' && state.verifyPatchInstructions?.length
      ? state.verifyPatchInstructions
      : source === 'critic' && state.criticVerdict?.patchInstructions?.length
        ? state.criticVerdict.patchInstructions
        : state.deterministicAudit?.patchInstructions || state.criticVerdict?.patchInstructions || [];

  // Enrich critic retries with the Critic's full rationale & legalRiskNotes so the writer
  // fixes the root statutory/legal defect completely rather than rephrasing around it.
  const instructions = [...baseInstructions];
  const guidanceText = (state.humanGuidance || '').trim();
  if (guidanceText && state.patchAttempts === 0) {
    instructions.unshift({
      fieldPath: 'sections',
      issue: `FOUNDER / EDITORIAL GUIDANCE (MUST FOLLOW): ${guidanceText.slice(0, 500)}`,
      fixInstruction:
        'Apply this explicit editorial and UK statutory instruction directly across every affected section, worked example, and FAQ.',
    });
  }

  if (source === 'critic' && state.criticVerdict) {
    const riskNotes = (state.criticVerdict.legalRiskNotes || []).filter(Boolean);
    const rationale = (state.criticVerdict.rationale || '').trim();
    if (rationale || riskNotes.length > 0) {
      const retryPrefix =
        state.criticPatchAttempts >= 1
          ? 'CRITICAL FINAL RETRY — your previous patch did not resolve this legal/compliance defect. Fix the underlying statutory/tax statement completely across all affected sections and FAQs: '
          : state.resumeStage === 'step5_patch' && state.patchAttempts === 0
            ? 'RESUMED FROM FAILED STEP 5 CHECKPOINT — fix this exact blocking legal/compliance defect thoroughly across all affected sections, worked examples, and FAQs: '
            : 'Adversarial Critic Legal/Quality Requirement: ';
      const riskDetail = riskNotes.length > 0 ? ` Legal risk notes: ${riskNotes.join(' | ')}` : '';
      instructions.push({
        fieldPath: 'sections',
        issue: `${retryPrefix}${rationale}${riskDetail}`.slice(0, 650),
        fixInstruction:
          'Verify every affected section, worked example, and FAQ against UK statute (ERA 1996, ITEPA 2003, HMRC EIM) and correct the root error directly.',
      });
    }
  }

  // Guarantee non-empty instructions on resume even if a prior REJECT_TOPIC verdict omitted patchInstructions.
  if (instructions.length === 0) {
    const fallbackReason =
      state.verifyErrors?.[0] ||
      state.criticVerdict?.rationale ||
      'Previous Step 5 compliance gate failed; audit and correct any UK employment law or HMRC tax inaccuracy.';
    instructions.push({
      fieldPath: 'sections',
      issue: fallbackReason.slice(0, 600),
      fixInstruction:
        'Audit all statutory figures, PILON/PENP tax rules (s.402D & s.403 ITEPA 2003), and ERA 1996 citations, and fix any inaccuracy directly.',
    });
  }

  const nextDetAttempts =
    source === 'deterministic' ? state.deterministicPatchAttempts + 1 : state.deterministicPatchAttempts;
  const nextCriticAttempts =
    source === 'critic' ? state.criticPatchAttempts + 1 : state.criticPatchAttempts;
  const nextVerifyAttempts =
    source === 'verify' ? state.verifyPatchAttempts + 1 : state.verifyPatchAttempts;
  const nextAttempt = nextDetAttempts + nextCriticAttempts + nextVerifyAttempts;

  let patchedDraft: typeof state.draft;
  let providerUsed: string;
  try {
    const patched = await GuideDrafterAgent.patchGuideDraftFields(state.draft, instructions, state.memory);
    patchedDraft = patched.draft;
    providerUsed = patched.providerUsed;
  } catch (err: any) {
    // Isolate LLM/provider failures to this topic so sibling Send branches still complete.
    const errMsg = err?.message || String(err);
    console.error(`[Graph2][patch_draft_fields] Isolated error for "${state.topic.slug}":`, errMsg);
    return {
      branchError: `patch_draft_fields failed: ${errMsg}`,
      patchAttempts: nextAttempt,
      deterministicPatchAttempts: nextDetAttempts,
      criticPatchAttempts: nextCriticAttempts,
      verifyPatchAttempts: nextVerifyAttempts,
      traceEvents: [
        {
          node: 'patch_draft_fields',
          slug: state.topic.slug,
          durationMs: Date.now() - startedAt,
          routingDecision: `ERROR: ${errMsg.slice(0, 120)}`,
          patchAttempt: nextAttempt,
          timestamp: new Date().toISOString(),
        },
      ],
    };
  }

  return {
    draft: patchedDraft,
    patchAttempts: nextAttempt,
    deterministicPatchAttempts: nextDetAttempts,
    criticPatchAttempts: nextCriticAttempts,
    verifyPatchAttempts: nextVerifyAttempts,
    verifyErrors: [],
    verifyPatchInstructions: [],
    traceEvents: [
      {
        node: 'patch_draft_fields',
        slug: state.topic.slug,
        durationMs: Date.now() - startedAt,
        routingDecision: `Loop 1 ${source} patch #${nextAttempt} (${instructions.length} instruction(s), provider=${providerUsed})`,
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
  let bundle: ReturnType<typeof GuideTsxRenderer.renderBundle>;
  try {
    if (!state.draft) {
      throw new Error(`Missing draft at render_bundle for slug "${state.topic.slug}"`);
    }
    bundle = GuideTsxRenderer.renderBundle(state.draft);
  } catch (err: any) {
    const errMsg = err?.message || String(err);
    console.error(`[Graph2][render_bundle] Isolated error for "${state.topic.slug}":`, errMsg);
    return {
      branchError: `render_bundle failed: ${errMsg}`,
      renderedBundle: null,
      traceEvents: [
        {
          node: 'render_bundle',
          slug: state.topic.slug,
          durationMs: Date.now() - startedAt,
          routingDecision: `ERROR: ${errMsg.slice(0, 120)}`,
          patchAttempt: state.patchAttempts,
          timestamp: new Date().toISOString(),
        },
      ],
    };
  }

  return {
    renderedBundle: bundle,
    traceEvents: [
      {
        node: 'render_bundle',
        slug: state.topic.slug,
        durationMs: Date.now() - startedAt,
        routingDecision: `RENDERED_IN_MEMORY (${bundle.pageTsx.length} bytes) -> verify_bundle`,
        patchAttempt: state.patchAttempts,
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

async function verifyBundleNode(
  state: TopicPublisherSubgraphStateType
): Promise<Partial<TopicPublisherSubgraphStateType>> {
  const startedAt = Date.now();
  const bundle = state.renderedBundle;
  if (!bundle || !state.draft) {
    return {
      verifyErrors: ['Missing rendered bundle at verify_bundle.'],
      verifyPatchInstructions: [],
      lastPatchSource: null,
      traceEvents: [
        {
          node: 'verify_bundle',
          slug: state.topic.slug,
          durationMs: Date.now() - startedAt,
          routingDecision: 'FAIL: missing rendered bundle',
          patchAttempt: state.patchAttempts,
          timestamp: new Date().toISOString(),
        },
      ],
    };
  }

  const verification = verifyRenderedGuideBundle(bundle, state.siteIndex);

  if (!verification.passed) {
    const canSelfHeal =
      verification.patchInstructions.length > 0 &&
      state.verifyPatchAttempts < state.maxVerifyRetries;

    return {
      verifyErrors: verification.errors,
      verifyPatchInstructions: verification.patchInstructions,
      lastPatchSource: canSelfHeal ? 'verify' : null,
      traceEvents: [
        {
          node: 'verify_bundle',
          slug: state.topic.slug,
          durationMs: Date.now() - startedAt,
          routingDecision: `FAIL (${verification.errors.length} error(s), verifyRetries=${state.verifyPatchAttempts}/${state.maxVerifyRetries}, route=${canSelfHeal ? 'PATCH_VERIFY' : 'REJECT'})`,
          patchAttempt: state.patchAttempts,
          timestamp: new Date().toISOString(),
        },
      ],
    };
  }

  // Verification PASSED — persist to disk (unless dry-run) and emit READY_FOR_PR outcome
  if (!state.dryRun) {
    GuideTsxRenderer.writeBundleToDisk(bundle);
    await SeoStorageService.updateTopicQueueStatus(state.topic.slug, {
      status: 'AWAITING_SIGN_OFF',
      run_id: state.runId,
      lease_expires_at: null,
      decision_reason: `Rendered & verified ${bundle.pageRelativePath} (${verification.checkedInternalLinks} internal links verified, authenticity=${state.deterministicAudit?.authenticityScore ?? 0}, critic=${state.criticVerdict?.overallScore ?? 0}). Awaiting human PR sign-off.`,
    });
  }

  const outcome: TopicPublisherOutcome = {
    slug: bundle.slug,
    primaryQuery: state.topic.primary_query,
    status: 'READY_FOR_PR',
    reason: state.dryRun
      ? `Dry-run verified (${state.deterministicAudit?.wordCount ?? 0} words, ${verification.checkedInternalLinks} links checked, authenticity ${state.deterministicAudit?.authenticityScore ?? 0}/100, critic ${state.criticVerdict?.overallScore ?? 0}/100).`
      : `Verified (${verification.checkedInternalLinks} links checked) and staged for review-required PR (${bundle.pageRelativePath}).`,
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
    verifyErrors: [],
    verifyPatchInstructions: [],
    lastPatchSource: null,
    outcomes: [outcome],
    traceEvents: [
      {
        node: 'verify_bundle',
        slug: state.topic.slug,
        durationMs: Date.now() - startedAt,
        routingDecision: state.dryRun
          ? `PASS_DRY_RUN (${verification.checkedInternalLinks} links verified)`
          : `PASS_WRITTEN_TO_DISK (${verification.checkedInternalLinks} links verified)`,
        patchAttempt: state.patchAttempts,
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

function routeAfterVerifyBundle(
  state: TopicPublisherSubgraphStateType
): 'patch_draft_fields' | 'reject_or_redirect_topic' | typeof END {
  if (!state.verifyErrors || state.verifyErrors.length === 0) {
    return END;
  }
  if (
    state.lastPatchSource === 'verify' &&
    state.verifyPatchInstructions?.length > 0 &&
    state.verifyPatchAttempts < state.maxVerifyRetries
  ) {
    return 'patch_draft_fields';
  }
  return 'reject_or_redirect_topic';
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
  } else if (state.branchError) {
    if (!state.dryRun) {
      // Transient/runtime error: release lease back to QUEUED so it can be retried cleanly
      await SeoStorageService.updateTopicQueueStatus(state.topic.slug, {
        status: 'QUEUED',
        lease_expires_at: null,
        decision_reason: `Runtime error (auto-released to QUEUED): ${state.branchError.slice(0, 260)}`,
        run_id: state.runId,
      });
    }
    outcome = {
      slug: state.topic.slug,
      primaryQuery: state.topic.primary_query,
      status: 'ERROR',
      reason: state.branchError,
      patchAttempts: state.patchAttempts,
      legalRiskNotes: [],
    };
  } else {
    const violations = state.deterministicAudit?.violations.map((v) => v.code).join(', ') || 'none';
    const verifyFailure =
      state.verifyErrors && state.verifyErrors.length > 0
        ? `Bundle verification failed after ${state.verifyPatchAttempts} retry: ${state.verifyErrors.join('; ')}`
        : null;
    const rationale =
      verifyFailure ||
      state.criticVerdict?.rationale ||
      `Failed compliance gate after ${state.patchAttempts} patch attempt(s) (violations: ${violations}).`;

    if (!state.dryRun) {
      await SeoStorageService.updateTopicQueueStatus(state.topic.slug, {
        status: 'FAILED_COMPLIANCE',
        lease_expires_at: null,
        suppressed_until: addDaysIso(14),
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
    .addNode('verify_bundle', verifyBundleNode)
    .addNode('reject_or_redirect_topic', rejectOrRedirectTopicNode)
    .addConditionalEdges(START, routeFromStart, {
      dedupe_check: 'dedupe_check',
      draft_guide: 'draft_guide',
      patch_draft_fields: 'patch_draft_fields',
    })
    .addConditionalEdges('dedupe_check', routeAfterDedupe, {
      research_topic: 'research_topic',
      reject_or_redirect_topic: 'reject_or_redirect_topic',
    })
    .addConditionalEdges('research_topic', routeAfterResearch, {
      draft_guide: 'draft_guide',
      reject_or_redirect_topic: 'reject_or_redirect_topic',
    })
    .addConditionalEdges('draft_guide', routeAfterDraft, {
      compliance_and_critic_gate: 'compliance_and_critic_gate',
      reject_or_redirect_topic: 'reject_or_redirect_topic',
    })
    .addConditionalEdges('compliance_and_critic_gate', routeAfterComplianceGate, {
      render_bundle: 'render_bundle',
      patch_draft_fields: 'patch_draft_fields',
      reject_or_redirect_topic: 'reject_or_redirect_topic',
    })
    .addEdge('patch_draft_fields', 'compliance_and_critic_gate')
    .addEdge('render_bundle', 'verify_bundle')
    .addConditionalEdges('verify_bundle', routeAfterVerifyBundle, {
      patch_draft_fields: 'patch_draft_fields',
      reject_or_redirect_topic: 'reject_or_redirect_topic',
      [END]: END,
    })
    .addEdge('reject_or_redirect_topic', END);

  return graph.compile();
}
