#!/usr/bin/env node
/**
 * SettlementCheck Autonomous SEO Degradation Watchdog CLI
 * 1. Executes Macro Anomaly Sentinel across live GSC timeseries (site-wide surges & drops,
 *    root cause diagnosis across Git, queries, and Google updates, urgent alert email).
 * 2. Measures applied changes against a clean 7-day post-change GSC window:
 *    - Runtime overlays: alert / auto-rollback, canary graduation.
 *    - Auto-merged source PRs: REVERT_RECOMMENDED + revert PR (never auto-merged) when
 *      OPEN_REVERT_PRS=true (set in CI).
 *
 * Usage:
 *   npm run watchdog:seo
 */

import { execFileSync } from 'child_process';
import path from 'path';
import {
  seoDegradationWatchdogWorker,
  type RevertCandidate,
} from '../../lib/agentic-engine/workers/seo-degradation-watchdog-worker';
import { SeoAnomalySentinel } from '../../lib/agentic-engine/services/seo-anomaly-sentinel';
import { SafeFs } from '../../lib/agentic-engine/services/safe-fs';

const REVERT_CANDIDATES_PATH = path.resolve('data/serp-actions/watchdog/revert-candidates.json');

function run(cmd: string, args: string[]): string {
  return execFileSync(cmd, args, { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function openRevertPr(candidate: RevertCandidate): string | null {
  if (!candidate.commitSha || !/^[0-9a-f]{7,40}$/i.test(candidate.commitSha)) {
    console.warn(`  [revert] Skipping ${candidate.packageId}: no valid commit SHA recorded.`);
    return null;
  }
  const short = candidate.commitSha.slice(0, 7);
  const branch = `watchdog/revert-${short}`;
  let stashed = false;
  try {
    // Keep ledger/incident edits out of the revert branch; restored in `finally`.
    if (run('git', ['status', '--porcelain'])) {
      run('git', ['stash', 'push', '--include-untracked', '-m', `watchdog-revert-${short}`]);
      stashed = true;
    }
    const existing = run('gh', ['pr', 'list', '--head', branch, '--state', 'open', '--json', 'url', '--jq', '.[0].url']);
    if (existing) {
      console.log(`  [revert] PR already open for ${short}: ${existing}`);
      return existing;
    }
    run('git', ['fetch', 'origin', 'main']);
    run('git', ['checkout', '-B', branch, 'origin/main']);
    try {
      run('git', ['revert', '--no-edit', candidate.commitSha]);
    } catch (revertErr: any) {
      try { run('git', ['revert', '--abort']); } catch {}
      console.error(`  [revert] git revert ${short} failed (conflict?): ${revertErr?.message || revertErr}`);
      return null;
    }
    run('git', ['push', '--force-with-lease', 'origin', branch]);
    const body = [
      '## SEO Degradation Watchdog: revert recommended',
      '',
      `- **Query**: ${candidate.query}`,
      `- **Page**: ${candidate.targetCanonicalUrl}`,
      `- **Auto-merged commit**: \`${candidate.commitSha}\``,
      `- **Files**: ${candidate.files.map(f => `\`${f}\``).join(', ') || 'n/a'}`,
      `- **Evidence**: ${candidate.reason}`,
      '',
      'Opened automatically by the watchdog. **Not auto-merged**: review the GSC evidence before merging.',
    ].join('\n');
    const url = run('gh', [
      'pr', 'create', '--base', 'main', '--head', branch,
      '--title', `revert(seo): roll back auto-merged change ${short} ("${candidate.query}")`,
      '--body', body,
      '--label', 'needs-human-signoff',
    ]);
    console.log(`  [revert] Opened revert PR: ${url}`);
    return url;
  } catch (err: any) {
    console.error(`  [revert] Failed to open revert PR for ${short}:`, err?.message || err);
    return null;
  } finally {
    try { run('git', ['checkout', 'main']); } catch (e: any) { console.error('  [revert] checkout main failed:', e?.message || e); }
    if (stashed) {
      try { run('git', ['stash', 'pop']); } catch (e: any) { console.error('  [revert] stash pop failed; ledger edits remain in stash:', e?.message || e); }
    }
  }
}

async function main() {
  console.log('======================================================');
  console.log('🛡️  SettlementCheck Autonomous SEO Degradation Watchdog');
  console.log('======================================================\n');

  // STEP 1: Macro Domain Velocity Anomaly Scan
  console.log('--- Step 1: Macro Domain Anomaly Sentinel Scan ---');
  try {
    const anomalyReport = await SeoAnomalySentinel.executeDailySentinel();
    console.log(`• Status:            ${anomalyReport.severity}`);
    console.log(`• Summary:           ${anomalyReport.summary}`);
    console.log(`• Primary Diagnosis: ${anomalyReport.primaryDiagnosis}`);
    console.log(`• Email Alert Sent:  ${anomalyReport.alertEmailSent ? 'YES [✓]' : 'NO'}`);
    if (anomalyReport.incidentDossierPath) {
      console.log(`• Incident Dossier:  ${anomalyReport.incidentDossierPath}`);
    }
    if (anomalyReport.codebaseVector.probableCulpritCommit) {
      console.log(`• Culprit Commit:    ${anomalyReport.codebaseVector.probableCulpritCommit.hash} ("${anomalyReport.codebaseVector.probableCulpritCommit.message}")`);
    }
  } catch (err: any) {
    console.error('Macro Anomaly Sentinel error (continuing to package scan):', err.message);
  }

  // STEP 2: Individual change audits
  console.log('\n--- Step 2: Change Audits (clean 7-day post-change window) ---');
  const report = await seoDegradationWatchdogWorker.execute({
    autoRollbackEnabled: process.env.AUTO_ROLLBACK !== 'false',
  });

  console.log(`• Runtime packages evaluated:  ${report.activePackagesEvaluated}`);
  console.log(`• Auto-merged PRs evaluated:   ${report.sourcePrEntriesEvaluated}`);
  console.log(`• Healthy:                     ${report.healthyCount}`);
  console.log(`• Observing (< 7 clean days):  ${report.observingCount}`);
  console.log(`• Data missing:                ${report.dataMissingCount}`);
  console.log(`• Graduated to PERMANENT:      ${report.graduatedToPermanentCount}`);
  console.log(`• Regression alerts:           ${report.alertsTriggered}`);
  console.log(`• Auto-rollbacks:              ${report.autoRollbacksTriggered}`);
  console.log(`• Revert PRs recommended:      ${report.revertRecommendedCount}`);

  for (const audit of report.audits) {
    console.log(
      `  [${audit.actionTaken}] (${audit.actuation}) "${audit.query}" (${audit.targetCanonicalUrl}) | Pos ${audit.baselinePosition.toFixed(1)} -> ${audit.currentPosition.toFixed(1)} | CTR ${audit.baselineCtr}% -> ${audit.currentCtr}% | window ${audit.measurementWindow ?? 'n/a'}`
    );
    if (audit.alertMessage) {
      console.log(`    ${audit.alertMessage}`);
    }
  }

  SafeFs.writeFileSyncSafe(
    REVERT_CANDIDATES_PATH,
    JSON.stringify({ generatedAt: report.timestamp, candidates: report.revertCandidates }, null, 2) + '\n',
    'utf-8'
  );

  if (report.revertCandidates.length > 0) {
    if (process.env.OPEN_REVERT_PRS === 'true') {
      console.log(`\n--- Step 3: Opening ${report.revertCandidates.length} revert PR(s) (never auto-merged) ---`);
      for (const candidate of report.revertCandidates) openRevertPr(candidate);
    } else {
      console.log(`\n${report.revertCandidates.length} revert candidate(s) written to ${path.relative(process.cwd(), REVERT_CANDIDATES_PATH)} (set OPEN_REVERT_PRS=true to open PRs).`);
    }
  }

  console.log('\n✅ SEO Degradation Watchdog scan complete.\n');
}

main().catch(err => {
  console.error('SEO Watchdog error:', err);
  process.exit(1);
});
