#!/usr/bin/env tsx
/**
 * SettlementCheck Graph 2 — Research & New Page Publisher CLI Runner
 *
 * Safe by default (dry-run unless `--write` is explicitly supplied).
 *
 * Usage:
 *   npx tsx scripts/sentinel/run-graph2-publisher.ts --mermaid
 *   npx tsx scripts/sentinel/run-graph2-publisher.ts --dry-run --mock --slug=garden-leave-settlement-agreement-uk
 *   npx tsx scripts/sentinel/run-graph2-publisher.ts --dry-run --max-topics=2
 *   npx tsx scripts/sentinel/run-graph2-publisher.ts --write --max-topics=1
 *   npx tsx scripts/sentinel/run-graph2-publisher.ts --write --slug=garden-leave-settlement-agreement-uk --query="garden leave settlement agreement uk"
 */

import fs from 'fs';
import path from 'path';
import {
  getGraph2MermaidDiagram,
  runGraph2ResearchPublisher,
} from '../../lib/agentic-engine/langgraph/research-publisher';
import { CockpitJobsService } from '../../lib/agentic-engine/services/cockpit-jobs-service';
import { getAiGatewayStats, resetAiGatewayStats } from '../../lib/ai/gateway';

function loadLocalEnv(): void {
  const envPath = path.resolve('.env.local');
  if (!fs.existsSync(envPath)) return;
  try {
    const content = fs.readFileSync(envPath, 'utf-8');
    const regex = /^\s*([\w.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^#\r\n]+))/gm;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(content)) !== null) {
      const key = match[1];
      const val =
        match[2] !== undefined
          ? match[2]
          : match[3] !== undefined
            ? match[3]
            : match[4].trim();
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  } catch {
    // Non-fatal in CI environments
  }
}

function getFlagValue(argv: string[], name: string): string | null {
  const prefix = `--${name}=`;
  const direct = argv.find((a) => a.startsWith(prefix));
  if (direct) return direct.slice(prefix.length).trim() || null;

  const idx = argv.indexOf(`--${name}`);
  if (idx >= 0 && argv[idx + 1] && !argv[idx + 1].startsWith('--')) {
    return argv[idx + 1].trim() || null;
  }
  return null;
}

async function main(): Promise<void> {
  loadLocalEnv();
  const argv = process.argv.slice(2);

  if (argv.includes('--mermaid')) {
    const mermaid = await getGraph2MermaidDiagram();
    console.log(mermaid);
    return;
  }

  const isMock = argv.includes('--mock');
  if (isMock) {
    process.env.DEFAULT_AI_PROVIDER = 'mock';
  }

  const writeMode = argv.includes('--write') && !argv.includes('--dry-run');
  const dryRun = !writeMode;
  const skipLiveGovUkFetch = isMock || argv.includes('--skip-govuk');
  const jsonOnly = argv.includes('--json');

  const targetSlug = getFlagValue(argv, 'slug');
  const targetQuery = getFlagValue(argv, 'query');
  const resumeThreadId =
    getFlagValue(argv, 'resume-thread-id') || process.env.COCKPIT_RESUME_THREAD_ID?.trim() || null;
  const humanGuidance =
    getFlagValue(argv, 'guidance') || process.env.COCKPIT_RESUME_GUIDANCE?.trim() || null;
  const jobId = getFlagValue(argv, 'job-id') || process.env.COCKPIT_JOB_ID || null;
  const providerFlag = (getFlagValue(argv, 'provider') || process.env.COCKPIT_PROVIDER || '').toLowerCase();
  if (providerFlag === 'gemini' || providerFlag === 'anthropic' || providerFlag === 'openai') {
    process.env.DEFAULT_AI_PROVIDER = providerFlag;
  }
  const maxTopicsRaw = getFlagValue(argv, 'max-topics');
  const maxTopics = maxTopicsRaw ? Math.min(Math.max(1, Number(maxTopicsRaw) || 1), 2) : 1;

  resetAiGatewayStats();

  let lastRunningStep = resumeThreadId ? 'legal_gates' : 'dedupe';
  const step5History: string[] = [];
  let prevPromptTokens = 0;
  let prevCompletionTokens = 0;
  let prevCacheReadTokens = 0;
  let prevCacheCreationTokens = 0;

  const hasSupabase = Boolean(
    (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim() &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  );
  const threadId = resumeThreadId ? `graph2_resume_${Date.now()}` : `graph2_${Date.now()}`;
  const checkpointerMode: 'supabase' | 'memory' = hasSupabase && !dryRun ? 'supabase' : 'memory';

  const consumeTokenDelta = () => {
    const snap = getAiGatewayStats();
    const deltaIn = Math.max(0, snap.promptTokens - prevPromptTokens);
    const deltaOut = Math.max(0, snap.completionTokens - prevCompletionTokens);
    const deltaCacheRead = Math.max(0, snap.cacheReadTokens - prevCacheReadTokens);
    const deltaCacheCreate = Math.max(0, snap.cacheCreationTokens - prevCacheCreationTokens);
    prevPromptTokens = snap.promptTokens;
    prevCompletionTokens = snap.completionTokens;
    prevCacheReadTokens = snap.cacheReadTokens;
    prevCacheCreationTokens = snap.cacheCreationTokens;
    const activeModel =
      snap.lastModelUsed ||
      Object.entries(snap.providerSuccesses)
        .filter(([, count]) => count > 0)
        .map(([p]) => p)
        .join(', ') ||
      undefined;
    const promptCache = {
      cacheReadTokens: snap.cacheReadTokens,
      cacheCreationTokens: snap.cacheCreationTokens,
      cacheHitRatePct: snap.cacheHitRatePct,
    };
    const providerAlerts = snap.providerAlerts;
    return { deltaIn, deltaOut, deltaCacheRead, deltaCacheCreate, activeModel, promptCache, providerAlerts };
  };

  if (jobId) {
    if (resumeThreadId) {
      const reusedMsg = `Reused from checkpoint (${resumeThreadId}) · 0 tokens`;
      await CockpitJobsService.updateStep(jobId, 'dedupe', {
        status: 'skipped',
        slug: targetSlug || undefined,
        detail: reusedMsg,
        metadata: {
          langgraphThreadId: threadId,
          checkpointerMode,
          resumedFromThreadId: resumeThreadId,
        },
      });
      await CockpitJobsService.updateStep(jobId, 'research', {
        status: 'skipped',
        slug: targetSlug || undefined,
        detail: reusedMsg,
      });
      await CockpitJobsService.updateStep(jobId, 'draft', {
        status: 'skipped',
        slug: targetSlug || undefined,
        detail: reusedMsg,
      });
      await CockpitJobsService.updateStep(jobId, 'legal_gates', {
        status: 'running',
        slug: targetSlug || undefined,
        detail: humanGuidance
          ? `Resuming from Step 5 checkpoint with founder guidance`
          : `Resuming from Step 5 checkpoint (${resumeThreadId}): applying targeted fix`,
      });
    } else {
      await CockpitJobsService.updateStep(jobId, 'dedupe', {
        status: 'running',
        detail: targetSlug ? `Checking /guides/${targetSlug}/ for overlap` : 'Selecting top queued topic & checking duplicates',
        metadata: {
          langgraphThreadId: threadId,
          checkpointerMode,
        },
      });
    }
  }

  if (!jsonOnly) {
    console.log('================================================================');
    console.log(' SettlementCheck · Graph 2 (Research & New Page Publisher)');
    console.log('================================================================');
    console.log(` Mode:       ${dryRun ? 'DRY-RUN (no files written)' : 'WRITE (staging files for review-required PR)'}`);
    console.log(` Max Topics: ${maxTopics} (hard-capped at 2)`);
    console.log(` Target:     ${targetSlug ? `slug="${targetSlug}"${targetQuery ? ` query="${targetQuery}"` : ''}` : 'Top QUEUED from seo_topic_queue'}`);
    console.log(` Thread ID:  ${threadId} (${checkpointerMode} checkpointer)`);
    if (resumeThreadId) {
      console.log(` Resume Src: ${resumeThreadId}${humanGuidance ? ' (with founder guidance)' : ''}`);
    }
    console.log(` Grounding:  ${skipLiveGovUkFetch ? 'Offline/Fallback' : 'Live GOV.UK Search API + April 2026 Statute'}`);
    console.log(` Supabase:   ${hasSupabase ? 'Live (configured)' : 'NOT CONFIGURED (local fallback)'}`);
    console.log('----------------------------------------------------------------\n');
  }

  const summary = await runGraph2ResearchPublisher({
    maxTopics,
    targetSlug,
    targetQuery,
    dryRun,
    skipLiveGovUkFetch,
    threadId,
    resumeFromThreadId: resumeThreadId,
    humanGuidance,
    onNodeUpdate: jobId
      ? async ({ node, update }) => {
          const traces = Array.isArray(update.traceEvents)
            ? (update.traceEvents as Array<{ slug?: string; routingDecision?: string }>)
            : [];
          const latestTrace = traces[traces.length - 1];
          const slug = latestTrace?.slug || targetSlug || undefined;
          const detail = latestTrace?.routingDecision;
          const { deltaIn, deltaOut, deltaCacheRead, deltaCacheCreate, activeModel, promptCache, providerAlerts } =
            consumeTokenDelta();
          const stepMeta: Record<string, unknown> =
            providerAlerts.length > 0 ? { promptCache, providerAlerts } : { promptCache };

          if (node === 'dedupe_check') {
            await CockpitJobsService.updateStep(jobId, 'dedupe', {
              status: 'done',
              slug,
              detail: detail || 'Duplicate & cannibalisation check complete',
            });
            const proceed = detail?.startsWith('PROCEED_NEW_GUIDE');
            if (proceed) {
              lastRunningStep = 'research';
              await CockpitJobsService.updateStep(jobId, 'research', {
                status: 'running',
                slug,
                detail: 'Ground-truthing topic against GOV.UK & April 2026 UK statutes',
              });
            }
          } else if (node === 'research_topic') {
            const hasErr = Boolean(update.branchError);
            await CockpitJobsService.updateStep(jobId, 'research', {
              status: hasErr ? 'failed' : 'done',
              slug,
              detail: detail || 'GOV.UK & statutory brief complete',
              tokensIn: deltaIn || undefined,
              tokensOut: deltaOut || undefined,
              cacheReadTokens: deltaCacheRead || undefined,
              cacheCreationTokens: deltaCacheCreate || undefined,
              provider: activeModel,
              metadata: stepMeta,
            });
            if (!hasErr) {
              lastRunningStep = 'draft';
              await CockpitJobsService.updateStep(jobId, 'draft', {
                status: 'running',
                slug,
                detail: 'Drafting UK guide sections, worked examples & FAQs',
              });
            }
          } else if (node === 'draft_guide') {
            const hasErr = Boolean(update.branchError);
            await CockpitJobsService.updateStep(jobId, 'draft', {
              status: hasErr ? 'failed' : 'done',
              slug,
              detail: detail || 'Drafted UK guide',
              tokensIn: deltaIn || undefined,
              tokensOut: deltaOut || undefined,
              cacheReadTokens: deltaCacheRead || undefined,
              cacheCreationTokens: deltaCacheCreate || undefined,
              provider: activeModel,
              metadata: stepMeta,
            });
            if (!hasErr) {
              lastRunningStep = 'legal_gates';
              await CockpitJobsService.updateStep(jobId, 'legal_gates', {
                status: 'running',
                slug,
                detail: 'Running 7 deterministic UK law & Anti-AI checks + Critic',
              });
            }
          } else if (node === 'compliance_and_critic_gate') {
            const audit = update.deterministicAudit as { passed?: boolean } | undefined;
            const verdict = update.criticVerdict as { decision?: string } | undefined;
            const passed = Boolean(audit?.passed && verdict?.decision === 'APPROVE');
            if (detail) step5History.push(`gate: ${detail}`);
            await CockpitJobsService.updateStep(jobId, 'legal_gates', {
              status: passed ? 'done' : 'running',
              slug,
              detail: detail || (passed ? 'Passed all legal & critic checks' : 'Applying surgical patch'),
              tokensIn: deltaIn || undefined,
              tokensOut: deltaOut || undefined,
              cacheReadTokens: deltaCacheRead || undefined,
              cacheCreationTokens: deltaCacheCreate || undefined,
              provider: activeModel,
              metadata: { ...stepMeta, step5History: [...step5History] },
            });
          } else if (node === 'patch_draft_fields') {
            lastRunningStep = 'legal_gates';
            if (detail) step5History.push(`patch: ${detail}`);
            await CockpitJobsService.updateStep(jobId, 'legal_gates', {
              status: 'running',
              slug,
              detail: detail || 'Applied surgical compliance patch; re-checking gates',
              tokensIn: deltaIn || undefined,
              tokensOut: deltaOut || undefined,
              cacheReadTokens: deltaCacheRead || undefined,
              cacheCreationTokens: deltaCacheCreate || undefined,
              provider: activeModel,
              metadata: { ...stepMeta, step5History: [...step5History] },
            });
          } else if (node === 'render_bundle') {
            await CockpitJobsService.updateStep(jobId, 'legal_gates', {
              status: 'running',
              slug,
              detail: detail || 'Rendered TSX + canonical draft bundle; running link & route verification',
            });
          } else if (node === 'verify_bundle') {
            const verifyErrors = (update.verifyErrors as string[] | undefined) || [];
            await CockpitJobsService.updateStep(jobId, 'legal_gates', {
              status: verifyErrors.length === 0 ? 'done' : 'running',
              slug,
              detail:
                detail ||
                (verifyErrors.length === 0
                  ? 'Verified internal links, trailing slashes & TSX bundle'
                  : `Bundle verification caught ${verifyErrors.length} issue(s); attempting self-heal`),
            });
          }
        }
      : undefined,
  });

  if (jsonOnly) {
    console.log(JSON.stringify(summary, null, 2));
    return;
  }

  console.log(`Run ID: ${summary.runId}`);
  console.log(`Selected Topics:        ${summary.selectedTopicCount}`);
  console.log(`Ready for PR:           ${summary.readyForPrCount}`);
  console.log(`Redirected to Graph 1:  ${summary.redirectedToG1Count}`);
  console.log(`Skipped Duplicates:     ${summary.skippedDuplicateCount}`);
  console.log(`Rejected (Compliance):  ${summary.rejectedComplianceCount}`);
  console.log(`Loop 1 Patch Retries:   ${summary.totalPatchRetries}`);

  if (summary.memoryBudgetWarnings.length > 0) {
    console.log('\nMemory Budget Warnings:');
    for (const warning of summary.memoryBudgetWarnings) {
      console.log(`  - ${warning}`);
    }
  }

  if (summary.outcomes.length > 0) {
    console.log('\nTopic Outcomes:');
    for (const outcome of summary.outcomes) {
      console.log(`  [${outcome.status}] /guides/${outcome.slug}/`);
      console.log(`    Query:  ${outcome.primaryQuery}`);
      console.log(`    Reason: ${outcome.reason}`);
      if (outcome.pageRelativePath) {
        console.log(`    Files:  ${outcome.pageRelativePath}, ${outcome.registryRelativePath}`);
      }
    }
  } else {
    console.log('\nNo QUEUED topics found to process.');
  }

  if (summary.prMetadata) {
    console.log('\nStaged PR Metadata (Review-Required):');
    console.log(`  Branch: ${summary.prMetadata.branchName}`);
    console.log(`  Title:  ${summary.prMetadata.prTitle}`);
    console.log(`  Labels: ${summary.prMetadata.labels.join(', ')}`);
  }

  console.log('\nExecution Trace:');
  for (const ev of summary.traceEvents) {
    const slugTag = ev.slug ? ` [${ev.slug}]` : '';
    console.log(`  - ${ev.node}${slugTag} (${ev.durationMs}ms): ${ev.routingDecision || 'ok'}`);
  }

  const aiStats = getAiGatewayStats();
  const activeProviders = Object.entries(aiStats.providerSuccesses)
    .filter(([, count]) => count > 0)
    .map(([provider, count]) => `${provider}:${count}`)
    .join(', ');
  console.log(
    `\nAI Gateway: ${aiStats.liveCalls} live call(s), ${aiStats.mockFallbacks} mock fallback(s) [${activeProviders || 'none'}], tokens=${aiStats.totalTokens}, cacheRead=${aiStats.cacheReadTokens}, cacheCreate=${aiStats.cacheCreationTokens} (${aiStats.cacheHitRatePct}% hit)`
  );

  if (jobId) {
    const finalPromptCache = {
      cacheReadTokens: aiStats.cacheReadTokens,
      cacheCreationTokens: aiStats.cacheCreationTokens,
      cacheHitRatePct: aiStats.cacheHitRatePct,
    };
    const finalTelemetryMeta: Record<string, unknown> = {
      langgraphThreadId: threadId,
      checkpointerMode,
      promptCache: finalPromptCache,
      ...(summary.resumedFromThreadId
        ? {
            resumedFromThreadId: summary.resumedFromThreadId,
            resumedFromCheckpointId: summary.resumedFromCheckpointId ?? null,
            resumeStage: summary.resumeStage ?? 'step5_patch',
          }
        : {}),
      ...(step5History.length > 0 ? { step5History } : {}),
      ...(aiStats.providerAlerts.length > 0 ? { providerAlerts: aiStats.providerAlerts } : {}),
    };
    const primaryOutcome = summary.outcomes[0];
    const resolvedSlug = primaryOutcome?.slug || targetSlug || undefined;
    const isDuplicateOrRedirect =
      primaryOutcome?.status === 'REDIRECTED_TO_G1' ||
      primaryOutcome?.status === 'SKIPPED_DUPLICATE';
    const isRejected =
      primaryOutcome?.status === 'REJECTED_COMPLIANCE' ||
      primaryOutcome?.status === 'ERROR';
    const providerLabel =
      aiStats.lastModelUsed ||
      Object.entries(aiStats.providerSuccesses)
        .filter(([, count]) => count > 0)
        .map(([p]) => p)
        .join(', ') ||
      'gemini';

    if (!primaryOutcome) {
      await CockpitJobsService.updateStep(jobId, 'dedupe', {
        status: 'done',
        slug: resolvedSlug,
        detail: 'Checked topic queue (0 queued topics)',
      });
    }
    if (isDuplicateOrRedirect || !primaryOutcome) {
      await CockpitJobsService.updateStep(jobId, 'research', {
        status: 'skipped',
        slug: resolvedSlug,
        detail: primaryOutcome ? primaryOutcome.reason : 'No queued topics to research',
      });
      await CockpitJobsService.updateStep(jobId, 'draft', {
        status: 'skipped',
        slug: resolvedSlug,
        detail: primaryOutcome ? primaryOutcome.reason : 'Skipped',
      });
      await CockpitJobsService.updateStep(jobId, 'legal_gates', {
        status: 'skipped',
        slug: resolvedSlug,
        detail: primaryOutcome ? primaryOutcome.reason : 'Skipped',
      });
    } else if (summary.rejectedComplianceCount > 0 && summary.readyForPrCount === 0) {
      await CockpitJobsService.failJob(
        jobId,
        primaryOutcome?.reason || 'Guide rejected by legal/compliance gate.',
        lastRunningStep === 'dedupe' ? 'legal_gates' : lastRunningStep,
        {
          providerUsed: providerLabel,
          tokensIn: aiStats.promptTokens,
          tokensOut: aiStats.completionTokens,
          metadata: finalTelemetryMeta,
        }
      );
      process.exitCode = 1;
    } else if (isRejected) {
      await CockpitJobsService.updateStep(jobId, lastRunningStep, {
        status: 'failed',
        slug: resolvedSlug,
        detail: primaryOutcome?.reason || 'Guide processing failed',
        metadata: finalTelemetryMeta,
      });
    } else {
      await CockpitJobsService.updateStep(jobId, 'legal_gates', {
        status: 'done',
        slug: resolvedSlug,
        metadata: finalTelemetryMeta,
      });
    }
  }
  console.log('================================================================');
}

main().catch((err) => {
  console.error('[Graph 2 CLI] Fatal error:', err);
  process.exit(1);
});
