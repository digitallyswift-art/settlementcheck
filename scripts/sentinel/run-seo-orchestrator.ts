#!/usr/bin/env tsx
/**
 * SettlementCheck Autonomous 4-Agent SEO Workflow Runner
 *
 * Replaces the legacy hardcoded JS template script (`autonomous-actuator.mjs`)
 * by invoking the real TypeScript `SeoWorkflowOrchestrator.executeDualAgentWorkflow`:
 *   1. `seoOpportunityWorker` (SeoArchitectAgent + query cluster deduplication)
 *   2. `seoCopyWorker` (ConversionCopywriterAgent via `callAI` + deterministic guardrails)
 *   3. `legalComplianceWorker` (LegalComplianceAuditorAgent + April 2026 statutory caps)
 *   4. `AntiAiQualityGuard` + `evaluateSeoBlastRadius` + `AdversarialSeoHeadAgent`
 *   5. `SeoStorageService.persistRun` (Supabase + `data/serp-actions/CHANGE_LOG.md` + staging files)
 *
 * Usage:
 *   npx tsx scripts/sentinel/run-seo-orchestrator.ts
 *   npx tsx scripts/sentinel/run-seo-orchestrator.ts --email
 */

import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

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
  console.log(' SettlementCheck Autonomous 4-Agent SEO Workflow Orchestrator');
  console.log(` AI Gateway Provider: ${activeProvider}`);
  console.log('================================================================\n');

  console.log('1. Pulling Search Console performance signals...');
  const gscData = await GoogleSearchConsoleClient.pullLatestSearchData();
  console.log(`   Source:      ${gscData.source}`);
  console.log(
    `   Queries:     ${gscData.rows.length} (${gscData.totalImpressions.toLocaleString('en-GB')} impressions, ${gscData.totalClicks} clicks)\n`
  );

  console.log('2. Executing 4-Agent Dual-Loop Workflow...');
  const result = await SeoWorkflowOrchestrator.executeDualAgentWorkflow(gscData, {
    limit: 6,
    outputMarkdown: true,
  });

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

  console.log('\n================================================================');
  console.log(' 4-Agent SEO Orchestration Run Completed.');
  console.log('================================================================\n');

  if (process.argv.includes('--email')) {
    console.log('--email flag detected. Dispatching stakeholder intelligence digest...');
    execSync('node scripts/sentinel/send-digest-email.mjs', { stdio: 'inherit' });
  }
}

main().catch((err) => {
  console.error('Fatal SEO Orchestrator Runner Error:', err);
  process.exit(1);
});
