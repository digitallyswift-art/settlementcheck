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
  const jobId = getFlagValue(argv, 'job-id') || process.env.COCKPIT_JOB_ID || null;
  const providerFlag = (getFlagValue(argv, 'provider') || process.env.COCKPIT_PROVIDER || '').toLowerCase();
  if (providerFlag === 'gemini' || providerFlag === 'anthropic' || providerFlag === 'openai') {
    process.env.DEFAULT_AI_PROVIDER = providerFlag;
  }
  const maxTopicsRaw = getFlagValue(argv, 'max-topics');
  const maxTopics = maxTopicsRaw ? Math.min(Math.max(1, Number(maxTopicsRaw) || 1), 2) : 1;

  resetAiGatewayStats();

  if (jobId) {
    await CockpitJobsService.updateStep(jobId, 'dedupe', {
      status: 'running',
      detail: targetSlug ? `Checking /guides/${targetSlug}/ for overlap` : 'Selecting top queued topic & checking duplicates',
    });
  }

  if (!jsonOnly) {
    console.log('================================================================');
    console.log(' SettlementCheck · Graph 2 (Research & New Page Publisher)');
    console.log('================================================================');
    console.log(` Mode:       ${dryRun ? 'DRY-RUN (no files written)' : 'WRITE (staging files for review-required PR)'}`);
    console.log(` Max Topics: ${maxTopics} (hard-capped at 2)`);
    console.log(` Target:     ${targetSlug ? `slug="${targetSlug}"${targetQuery ? ` query="${targetQuery}"` : ''}` : 'Top QUEUED from seo_topic_queue'}`);
    const hasSupabase = Boolean(
      (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim() &&
        (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
    );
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
    `\nAI Gateway: ${aiStats.liveCalls} live call(s), ${aiStats.mockFallbacks} mock fallback(s) [${activeProviders || 'none'}], tokens=${aiStats.totalTokens}`
  );

  if (jobId) {
    const primaryOutcome = summary.outcomes[0];
    const resolvedSlug = primaryOutcome?.slug || targetSlug || undefined;
    const isDuplicateOrRedirect =
      primaryOutcome?.status === 'REDIRECTED_TO_G1' ||
      primaryOutcome?.status === 'SKIPPED_DUPLICATE';
    const isRejected =
      primaryOutcome?.status === 'REJECTED_COMPLIANCE' ||
      primaryOutcome?.status === 'ERROR';
    const providerLabel = Object.entries(aiStats.providerSuccesses)
      .filter(([, count]) => count > 0)
      .map(([p]) => p)
      .join(', ') || aiStats.lastModelUsed || 'gemini';

    await CockpitJobsService.updateStep(jobId, 'dedupe', {
      status: 'done',
      slug: resolvedSlug,
      detail: primaryOutcome
        ? `${primaryOutcome.status} for /guides/${primaryOutcome.slug}/`
        : 'Checked topic queue (0 queued topics)',
    });
    await CockpitJobsService.updateStep(jobId, 'research', {
      status: isDuplicateOrRedirect || !primaryOutcome ? 'skipped' : 'done',
      slug: resolvedSlug,
      detail: isDuplicateOrRedirect
        ? primaryOutcome.reason
        : primaryOutcome
          ? 'Grounded in GOV.UK & UK statute'
          : 'No queued topics to research',
    });
    await CockpitJobsService.updateStep(jobId, 'draft', {
      status: primaryOutcome?.status === 'READY_FOR_PR' ? 'done' : isRejected ? 'done' : 'skipped',
      slug: resolvedSlug,
      detail: primaryOutcome?.wordCount ? `Drafted ${primaryOutcome.wordCount} words` : primaryOutcome?.reason,
      provider: providerLabel,
      tokensIn: aiStats.promptTokens,
      tokensOut: aiStats.completionTokens,
    });
    await CockpitJobsService.updateStep(jobId, 'legal_gates', {
      status:
        primaryOutcome?.status === 'READY_FOR_PR'
          ? 'done'
          : isRejected
            ? 'failed'
            : 'skipped',
      slug: resolvedSlug,
      detail: primaryOutcome?.reason || 'Completed legal & anti-AI checks',
    });

    if (summary.rejectedComplianceCount > 0 && summary.readyForPrCount === 0) {
      await CockpitJobsService.failJob(
        jobId,
        primaryOutcome?.reason || 'Guide rejected by legal/compliance gate.',
        'legal_gates',
        {
          providerUsed: providerLabel,
          tokensIn: aiStats.promptTokens,
          tokensOut: aiStats.completionTokens,
        }
      );
      process.exitCode = 1;
    }
  }
  console.log('================================================================');
}

main().catch((err) => {
  console.error('[Graph 2 CLI] Fatal error:', err);
  process.exit(1);
});
