#!/usr/bin/env tsx
/**
 * SettlementCheck Autonomous SEO Workflow Runner
 *
 * Executes the production LangGraph 2-Agent + Deterministic Gate workflow
 * (`executeLangGraphSeoWorkflow`) with Stage 2 Smart Select (`SeoOpportunitySelector`)
 * and Live Page Reader (`readLivePage`) by default:
 *   1. `seo_strategist_writer` (Live Page Reader + Strategy Skills + Copywriting)
 *   2. `deterministic_safety_gate` (UK Law + Anti-AI + Blast Radius + Validation)
 *   3. `adversarial_seo_critic` (Independent Adversarial Reviewer + Counter-Proposal)
 *   4. `finalize_package` + `SeoStorageService.persistRun` (Supabase + CHANGE_LOG.md + staging)
 *
 * Reversible fallback: pass `--native` or set `USE_LANGGRAPH_SEO=false` to run
 * `SeoWorkflowOrchestrator.executeDualAgentWorkflow`.
 *
 * Usage:
 *   npx tsx scripts/sentinel/run-seo-orchestrator.ts
 *   npx tsx scripts/sentinel/run-seo-orchestrator.ts --dry-run
 *   npx tsx scripts/sentinel/run-seo-orchestrator.ts --email
 */

import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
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
    // Non-fatal in CI environments where env vars come from Secrets
  }
}

async function main(): Promise<void> {
  loadLocalEnv();

  const { GoogleSearchConsoleClient } = await import(
    '../../lib/agentic-engine/services/gsc-client'
  );
  const { SeoWorkflowOrchestrator } = await import(
    '../../lib/agentic-engine/orchestrator/seo-workflow-orchestrator'
  );

  const useLangGraph =
    !process.argv.includes('--native') && process.env.USE_LANGGRAPH_SEO !== 'false';
  const usePortfolioSelector =
    !process.argv.includes('--legacy-select') && process.env.USE_SMART_SELECT !== 'false';
  const dryRun = process.argv.includes('--dry-run');

  resetAiGatewayStats();

  const activeProvider = process.env.DEFAULT_AI_PROVIDER
    ? process.env.DEFAULT_AI_PROVIDER
    : process.env.GEMINI_API_KEY
      ? 'gemini'
      : process.env.ANTHROPIC_API_KEY
        ? 'anthropic'
        : process.env.OPENAI_API_KEY
          ? 'openai'
          : 'mock';

  console.log('================================================================');
  console.log(' SettlementCheck Autonomous SEO Workflow Orchestrator');
  console.log(
    ` Engine: ${useLangGraph ? 'LangGraph (2-Agent + Deterministic Gate)' : 'Native Orchestrator'} | Smart-Select: ${usePortfolioSelector} | Dry-Run: ${dryRun}`
  );
  console.log(` AI Gateway Provider: ${activeProvider}`);
  console.log('================================================================\n');

  console.log('1. Pulling Search Console performance signals...');
  const gscData = await GoogleSearchConsoleClient.pullLatestSearchData();
  console.log(`   Source:      ${gscData.source}`);
  console.log(
    `   Queries:     ${gscData.rows.length} (${gscData.totalImpressions.toLocaleString('en-GB')} impressions, ${gscData.totalClicks} clicks)\n`
  );

  let result;
  if (useLangGraph) {
    console.log('2. Executing LangGraph Consolidated Workflow...');
    const { executeLangGraphSeoWorkflow } = await import(
      '../../lib/agentic-engine/langgraph'
    );
    const lgOut = await executeLangGraphSeoWorkflow(gscData, {
      limit: 6,
      dryRun,
      enableHitl: false,
      usePortfolioSelector,
    });
    result = lgOut.result;
    console.log(`   Thread ID:   ${lgOut.threadId} (${lgOut.traceEvents.length} trace transitions)`);
  } else {
    console.log('2. Executing 4-Agent Dual-Loop Workflow...');
    result = await SeoWorkflowOrchestrator.executeDualAgentWorkflow(gscData, {
      limit: 6,
      outputMarkdown: true,
      dryRun,
      usePortfolioSelector,
    });
  }

  console.log(`   Run ID:      ${result.runId}`);
  console.log(
    `   Processed:   ${result.totalOpportunitiesProcessed} opportunities (${result.validationStatus.totalPassed} VALIDATED, ${result.validationStatus.totalFailed} REJECTED)`
  );
  console.log(`   JSON Stage:  ${path.relative(process.cwd(), result.stagedJsonPath)}`);
  console.log(`   MD Digest:   ${path.relative(process.cwd(), result.stagedMarkdownPath)}\n`);

  for (let i = 0; i < result.packagesCreated.length; i++) {
    const pkg = result.packagesCreated[i];
    console.log(
      `   [Package ${i + 1}] "${pkg.query}" -> ${pkg.seoTechnicalBrief.targetCanonicalUrl}`
    );
    console.log(
      `     Status: ${pkg.status} | Risk: ${pkg.deploymentRisk} | Scope: ${pkg.actuationScope} | Anti-AI: ${pkg.antiAiQuality.authenticityScore}%`
    );
    console.log(
      `     Title (${pkg.copyPackage.calibratedTitle.length}ch): "${pkg.copyPackage.calibratedTitle}"`
    );
  }

  const gwStats = getAiGatewayStats();
  console.log(
    `\n   AI Gateway:  liveCalls=${gwStats.liveCalls}, retries=${gwStats.retries}, mockFallbacks=${gwStats.mockFallbacks}, providers=${JSON.stringify(gwStats.providerSuccesses)}`
  );
  if (activeProvider !== 'mock' && gwStats.mockFallbacks > 0) {
    console.warn(
      `   [AI Gateway WARNING] ${gwStats.mockFallbacks} call(s) fell back to mock despite activeProvider=${activeProvider}.`
    );
  }

  console.log('\n================================================================');
  console.log(' Autonomous SEO Orchestration Run Completed.');
  console.log('================================================================\n');

  if (process.argv.includes('--email') && !dryRun) {
    console.log('--email flag detected. Dispatching stakeholder intelligence digest...');
    execSync('npx tsx scripts/sentinel/send-digest-email.ts', { stdio: 'inherit' });
  }
}

main().catch((err) => {
  console.error('Fatal SEO Orchestrator Runner Error:', err);
  process.exit(1);
});
