#!/usr/bin/env tsx
/**
 * SettlementCheck LangGraph.js SEO Workflow Runner (Opt-In Learning & Parity CLI)
 *
 * Usage:
 *   npx tsx scripts/sentinel/run-seo-langgraph.ts --mermaid
 *   npx tsx scripts/sentinel/run-seo-langgraph.ts --dry-run --stream
 *   npx tsx scripts/sentinel/run-seo-langgraph.ts --dry-run --stream --mock --limit=4
 *   npx tsx scripts/sentinel/run-seo-langgraph.ts --dry-run --compare --mock --limit=4
 *   npx tsx scripts/sentinel/run-seo-langgraph.ts --dry-run --hitl
 *   npx tsx scripts/sentinel/run-seo-langgraph.ts --dry-run --stream --simulate-invalid
 */

import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { execSync } from 'child_process';
import { Command, MemorySaver } from '@langchain/langgraph';
import type { HitlDecision, HitlInterruptPayload, LangGraphTraceEvent } from '../../lib/agentic-engine/langgraph';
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

function parseLimit(argv: string[]): number {
  const flag = argv.find(a => a.startsWith('--limit='));
  if (!flag) return 6;
  const parsed = Number(flag.split('=')[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 6;
}

function parseThreadId(argv: string[]): string {
  const flag = argv.find(a => a.startsWith('--thread='));
  return flag ? flag.split('=')[1] : `seo_run_${Date.now()}`;
}

async function promptHitlDecision(payload: HitlInterruptPayload): Promise<HitlDecision> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = (q: string) => new Promise<string>(resolve => rl.question(q, resolve));

  console.log('\n----------------------------------------------------------------');
  console.log(' [HITL INTERRUPT] High-Risk / Core-Route SEO Action Paused');
  console.log('----------------------------------------------------------------');
  console.log(` Package ID:   ${payload.packageId}`);
  console.log(` Query:        "${payload.query}"`);
  console.log(` Target Route: ${payload.targetCanonicalUrl}`);
  console.log(` Risk / Scope: ${payload.deploymentRisk} (${payload.actuationScope})`);
  console.log(` Title:        "${payload.proposedTitle}"`);
  console.log(` Reason:       ${payload.reason}`);
  console.log(' Options:');
  console.log('   [1] approve');
  console.log('   [2] downgrade_to_additive');
  console.log('   [3] reject');

  const answer = (await ask(' Choose [1/2/3] (default 1): ')).trim();
  rl.close();

  if (answer === '2' || answer === 'downgrade_to_additive') return 'downgrade_to_additive';
  if (answer === '3' || answer === 'reject') return 'reject';
  return 'approve';
}

function formatTraceLine(ev: LangGraphTraceEvent): string {
  const idx = ev.opportunityIndex !== undefined ? `[opp#${ev.opportunityIndex + 1}] ` : '';
  const risk = ev.deploymentRisk ? ` | risk=${ev.deploymentRisk}` : '';
  const rev = ev.revisionCount !== undefined ? ` | rev=${ev.revisionCount}` : '';
  const route = ev.routingDecision ? ` -> ${ev.routingDecision}` : '';
  return `   ${idx}${ev.node} (${ev.durationMs}ms${rev}${risk})${route}`;
}

async function main(): Promise<void> {
  loadLocalEnv();

  const argv = process.argv.slice(2);
  const limit = parseLimit(argv);
  const threadId = parseThreadId(argv);
  const dryRun = argv.includes('--dry-run');
  const streamMode = argv.includes('--stream');
  const showMermaid = argv.includes('--mermaid');
  let enableHitl = argv.includes('--hitl');
  const compareMode = argv.includes('--compare');
  const simulateInvalidFirstPass = argv.includes('--simulate-invalid');
  const usePortfolioSelector = !argv.includes('--legacy-select');
  const sendEmail = argv.includes('--email');

  if (enableHitl && (process.env.CI === 'true' || !process.stdin.isTTY)) {
    console.warn('[CI Guard] --hitl is disabled in non-interactive/CI environments to prevent stdin hang.');
    enableHitl = false;
  }

  if (argv.includes('--mock')) {
    process.env.DEFAULT_AI_PROVIDER = 'mock';
  }

  resetAiGatewayStats();

  const { buildSeoWorkflowGraph, executeLangGraphSeoWorkflow } = await import(
    '../../lib/agentic-engine/langgraph'
  );
  const { GoogleSearchConsoleClient } = await import(
    '../../lib/agentic-engine/services/gsc-client'
  );
  const { SeoWorkflowOrchestrator } = await import(
    '../../lib/agentic-engine/orchestrator/seo-workflow-orchestrator'
  );

  if (showMermaid) {
    const graph = buildSeoWorkflowGraph(new MemorySaver());
    const drawable = await graph.getGraphAsync({ xray: true });
    console.log('================================================================');
    console.log(' LangGraph SEO Workflow (Production 2-Agent + Deterministic Gate) — Mermaid (xray: true)');
    console.log('================================================================\n');
    console.log(drawable.drawMermaid());
    console.log('');
    if (!streamMode && !compareMode && !enableHitl) {
      return;
    }
  }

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
  console.log(' SettlementCheck LangGraph.js SEO Workflow Runner');
  console.log(` AI Provider: ${activeProvider} | Dry-Run: ${dryRun} | HITL: ${enableHitl} | Thread: ${threadId}`);
  console.log(
    ` Subgraph: 2-Agent + Gate (5-node production) | Selector: ${usePortfolioSelector ? 'smart-select (Stage 2)' : 'legacy'}`
  );
  console.log('================================================================\n');

  console.log('1. Pulling Search Console performance signals...');
  const gscData = await GoogleSearchConsoleClient.pullLatestSearchData();
  console.log(
    `   Source: ${gscData.source} | Queries: ${gscData.rows.length} | Impressions: ${gscData.totalImpressions.toLocaleString('en-GB')}\n`
  );

  if (compareMode) {
    console.log('2. Running Side-by-Side Comparison (Native Orchestrator vs Production LangGraph 2-Agent + Gate)...');
    console.log(`   (Both engines forced into dry-run mode | Selector: ${usePortfolioSelector ? 'smart-select' : 'legacy'})\n`);

    const lgGraph = buildSeoWorkflowGraph(new MemorySaver());
    const drawable = await lgGraph.getGraphAsync({ xray: true });
    const nodeIds = Object.keys(drawable.nodes || {}).filter(
      id => !id.endsWith('__start__') && !id.endsWith('__end__')
    );
    const subgraphNodes = nodeIds.filter(id => id.startsWith('opportunity_subgraph:'));
    const subgraphNodeNames = subgraphNodes.map(id => id.replace('opportunity_subgraph:', ''));

    const nativeStart = Date.now();
    const nativeRes = await SeoWorkflowOrchestrator.executeDualAgentWorkflow(gscData, {
      limit,
      dryRun: true,
      usePortfolioSelector,
    });
    const nativeMs = Date.now() - nativeStart;

    const lgStart = Date.now();
    const lgOut = await executeLangGraphSeoWorkflow(gscData, {
      limit,
      dryRun: true,
      enableHitl: false,
      threadId,
      simulateInvalidFirstPass,
      usePortfolioSelector,
    });
    const lgMs = Date.now() - lgStart;
    const lgRes = lgOut.result;

    const avgAntiAi = (pkgs: typeof nativeRes.packagesCreated) =>
      pkgs.length > 0
        ? (
            pkgs.reduce((acc, p) => acc + p.antiAiQuality.authenticityScore, 0) / pkgs.length
          ).toFixed(1)
        : '0.0';
    const countLivePages = (pkgs: typeof nativeRes.packagesCreated) =>
      pkgs.filter(p => Boolean(p.seoTechnicalBrief.livePageSnapshot?.exists)).length;

    console.log('   Architecture & Execution Metrics Summary:');
    console.log('   ------------------------------------------------------------------------------------------');
    console.log(
      `   Native Orchestrator:           sequential 4-agent loop | ${nativeRes.validationStatus.totalPassed}/${nativeRes.totalOpportunitiesProcessed} VALIDATED | LivePages: ${countLivePages(nativeRes.packagesCreated)} | Avg Anti-AI: ${avgAntiAi(nativeRes.packagesCreated)}% | ${nativeMs}ms`
    );
    console.log(
      `   LangGraph (2-Agent + Gate):    ${subgraphNodes.length} subgraph nodes (${nodeIds.length} total xray) | ${lgOut.traceEvents.length} trace events | ${lgRes.validationStatus.totalPassed}/${lgRes.totalOpportunitiesProcessed} VALIDATED | LivePages: ${countLivePages(lgRes.packagesCreated)} | Avg Anti-AI: ${avgAntiAi(lgRes.packagesCreated)}% | ${lgMs}ms`
    );
    console.log(`     Subgraph nodes: ${subgraphNodeNames.join(', ')}`);
    console.log('   ------------------------------------------------------------------------------------------\n');

    console.log('   Package-by-Package Parity & Output Quality Table:');
    console.log('   ----------------------------------------------------------------------------------------------------------------');
    console.log(
      '   # | Query                        | Route                             | Native (Risk/Scope/AntiAI)   | LangGraph (Risk/Scope/AntiAI)   | Parity'
    );
    console.log('   ----------------------------------------------------------------------------------------------------------------');

    let parityMatches = 0;
    const maxLen = Math.max(nativeRes.packagesCreated.length, lgRes.packagesCreated.length);

    for (let i = 0; i < maxLen; i++) {
      const nPkg = nativeRes.packagesCreated[i];
      const lPkg = lgRes.packagesCreated[i];

      const route = (
        lPkg?.seoTechnicalBrief.targetCanonicalUrl ||
        nPkg?.seoTechnicalBrief.targetCanonicalUrl ||
        ''
      )
        .replace('https://settlementcheck.co.uk', '')
        .slice(0, 33)
        .padEnd(33);

      const nSummary = nPkg
        ? `${nPkg.deploymentRisk}/${nPkg.actuationScope === 'FULL_META_AND_FAQ' ? 'FULL' : 'ADD'}/${nPkg.status} (${nPkg.antiAiQuality.authenticityScore}%)`
        : 'MISSING';
      const lSummary = lPkg
        ? `${lPkg.deploymentRisk}/${lPkg.actuationScope === 'FULL_META_AND_FAQ' ? 'FULL' : 'ADD'}/${lPkg.status} (${lPkg.antiAiQuality.authenticityScore}%)`
        : 'MISSING';

      const isMatch =
        Boolean(nPkg && lPkg) &&
        nPkg.query === lPkg.query &&
        nPkg.seoTechnicalBrief.targetCanonicalUrl === lPkg.seoTechnicalBrief.targetCanonicalUrl &&
        nPkg.deploymentRisk === lPkg.deploymentRisk &&
        nPkg.actuationScope === lPkg.actuationScope &&
        nPkg.status === lPkg.status;

      if (isMatch) parityMatches++;

      const qLabel = (lPkg?.query || nPkg?.query || '').slice(0, 28).padEnd(28);
      console.log(
        `   ${i + 1} | ${qLabel} | ${route} | ${nSummary.padEnd(28)} | ${lSummary.padEnd(31)} | ${isMatch ? 'EXACT' : 'DIFF'}`
      );
    }
    console.log('   ----------------------------------------------------------------------------------------------------------------');
    console.log(
      `   Contract Parity: ${parityMatches}/${maxLen} packages matched | Native: ${nativeMs}ms | LangGraph: ${lgMs}ms\n`
    );

    console.log('   Execution Trace (LangGraph Opportunity #1):');
    const opp1Trace = lgOut.traceEvents.filter(e => e.opportunityIndex === 0);
    for (const ev of opp1Trace) {
      console.log(`    ${formatTraceLine(ev)}`);
    }
    console.log('');
    const gwStats = getAiGatewayStats();
    console.log(
      `   AI Gateway: liveCalls=${gwStats.liveCalls}, retries=${gwStats.retries}, mockFallbacks=${gwStats.mockFallbacks}, providers=${JSON.stringify(gwStats.providerSuccesses)}\n`
    );
    if (activeProvider !== 'mock' && gwStats.mockFallbacks > 0) {
      console.warn(
        `   [AI Gateway WARNING] ${gwStats.mockFallbacks} call(s) fell back to mock despite activeProvider=${activeProvider}.`
      );
    }
    return;
  }

  const checkpointer = new MemorySaver();
  const graph = buildSeoWorkflowGraph(checkpointer);
  const config = { configurable: { thread_id: threadId } };
  const runId = `langgraph_${Date.now()}`;
  const timestamp = new Date().toISOString();

  const initialInput = {
    runId,
    timestamp,
    gscData,
    limit,
    dryRun,
    enableHitl,
    maxRevisions: 2,
    simulateInvalidFirstPass,
    usePortfolioSelector,
  };

  console.log('2. Executing LangGraph Workflow...');

  if (streamMode) {
    const stream = await graph.stream(initialInput, {
      ...config,
      streamMode: 'updates',
      subgraphs: true,
    });

    for await (const chunk of stream) {
      const [namespace, update] = Array.isArray(chunk) ? chunk : [[], chunk];
      const nsLabel = Array.isArray(namespace) && namespace.length > 0 ? `[${namespace.join('/')}] ` : '';
      if (update && typeof update === 'object') {
        for (const [nodeName, nodePayload] of Object.entries(update)) {
          const payload = nodePayload as { traceEvents?: LangGraphTraceEvent[] } | null;
          if (payload?.traceEvents && payload.traceEvents.length > 0) {
            for (const ev of payload.traceEvents) {
              console.log(`${nsLabel}${formatTraceLine(ev)}`);
            }
          } else {
            console.log(`   ${nsLabel}${nodeName}`);
          }
        }
      }
    }
  } else {
    await graph.invoke(initialInput, config);
  }

  // Handle single or multi-branch HITL interrupts in a loop
  while (true) {
    const snapshot = await graph.getState(config);
    const interruptedTasks = (snapshot.tasks || []).filter(
      t => Array.isArray(t.interrupts) && t.interrupts.length > 0
    );

    if (interruptedTasks.length === 0) {
      break;
    }

    const resumeMap: Record<string, { decision: HitlDecision }> = {};
    for (const task of interruptedTasks) {
      for (const intr of task.interrupts) {
        const payload = intr.value as HitlInterruptPayload;
        const decision = await promptHitlDecision(payload);
        if (intr.id) {
          resumeMap[intr.id] = { decision };
        }
      }
    }

    const resumeValue =
      Object.keys(resumeMap).length === 1 && interruptedTasks[0].interrupts.length === 1
        ? Object.values(resumeMap)[0]
        : resumeMap;

    await graph.invoke(new Command({ resume: resumeValue }), config);
  }

  const finalSnapshot = await graph.getState(config);
  const result = finalSnapshot.values.result;
  const traceEvents: LangGraphTraceEvent[] = finalSnapshot.values.traceEvents || [];

  if (!result) {
    throw new Error('LangGraph workflow finished without a result.');
  }

  console.log(`\n   Run ID:      ${result.runId}`);
  console.log(
    `   Processed:   ${result.totalOpportunitiesProcessed} opportunities (${result.validationStatus.totalPassed} VALIDATED, ${result.validationStatus.totalFailed} REJECTED)`
  );
  console.log(`   Trace Steps: ${traceEvents.length} node transitions recorded in checkpoint`);

  for (let i = 0; i < result.packagesCreated.length; i++) {
    const pkg = result.packagesCreated[i];
    console.log(
      `\n   [Package ${i + 1}] "${pkg.query}" -> ${pkg.seoTechnicalBrief.targetCanonicalUrl}`
    );
    console.log(
      `     Status: ${pkg.status} | Risk: ${pkg.deploymentRisk} | Scope: ${pkg.actuationScope} | Anti-AI: ${pkg.antiAiQuality.authenticityScore}%`
    );
    console.log(
      `     Title (${pkg.copyPackage.calibratedTitle.length}ch): "${pkg.copyPackage.calibratedTitle}"`
    );
    const liveSnap = pkg.seoTechnicalBrief.livePageSnapshot;
    if (liveSnap?.exists) {
      console.log(
        `     Live Page: ${liveSnap.canonicalRoute} | H1="${liveSnap.h1 || 'N/A'}" | H2s=${liveSnap.h2Headings.length} | Existing FAQs=${liveSnap.existingFaqQuestions.length}`
      );
    }
    console.log(`     FAQ Q:     "${pkg.copyPackage.answerFirstFaq.question}"`);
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
  console.log(' LangGraph SEO Workflow Run Completed.');
  console.log('================================================================\n');

  if (sendEmail && !dryRun) {
    console.log('--email flag detected. Dispatching stakeholder intelligence digest...');
    execSync('npx tsx scripts/sentinel/send-digest-email.ts', { stdio: 'inherit' });
  }
}

main().catch(err => {
  console.error('Fatal LangGraph SEO Runner Error:', err);
  process.exit(1);
});
