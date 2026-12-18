#!/usr/bin/env tsx
/**
 * Records immutable Day 0 outcomes-ledger baselines for SEO changes that the Sentinel
 * auto-merged into main (actuation path B: source PR). Without this, auto-merged edits
 * were never measured, never fed the strategy learner, and could never be reverted.
 *
 * Inputs:
 *   - data/serp-actions/staging/latest-pr-summary.json  (appliedActions with packageId, file)
 *   - data/serp-actions/staging/latest-staged-actions.json (full packages incl. real GSC metrics)
 *   - --sha=<merge commit SHA>  (required; used by the watchdog to open a revert PR)
 *
 * Usage:
 *   npx tsx scripts/sentinel/record-auto-merge-baselines.ts --sha=<merge-sha>
 */

import fs from 'fs';
import path from 'path';
import { SeoOutcomesLedger } from '../../lib/agentic-engine/services/seo-outcomes-ledger';
import type { AutonomousSeoActionPackage } from '../../lib/agentic-engine/types';

const PR_SUMMARY_JSON_PATH = path.resolve('data/serp-actions/staging/latest-pr-summary.json');
const STAGED_JSON_PATH = path.resolve('data/serp-actions/staging/latest-staged-actions.json');

interface AppliedAction {
  packageId?: string;
  query: string;
  file?: string;
}

function readJson<T>(p: string): T | null {
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, 'utf-8')) as T;
  } catch (err) {
    console.error(`Failed to parse ${p}:`, err);
    return null;
  }
}

async function main() {
  const shaArg = process.argv.find(a => a.startsWith('--sha='));
  const commitSha = shaArg ? shaArg.slice('--sha='.length).trim() : '';
  if (!/^[0-9a-f]{7,40}$/i.test(commitSha)) {
    console.error('A valid --sha=<merge commit SHA> is required.');
    process.exit(1);
  }

  const summary = readJson<{ appliedActions?: AppliedAction[] }>(PR_SUMMARY_JSON_PATH);
  const staged = readJson<AutonomousSeoActionPackage[]>(STAGED_JSON_PATH);
  if (!summary || !staged) {
    console.error('Missing PR summary or staged packages; no baselines recorded.');
    process.exit(1);
  }

  // Group applied files by package
  const filesByPackage = new Map<string, Set<string>>();
  for (const action of summary.appliedActions || []) {
    if (!action.packageId) {
      console.warn(`Applied action for "${action.query}" has no packageId (pre-provenance summary); skipped.`);
      continue;
    }
    const set = filesByPackage.get(action.packageId) || new Set<string>();
    if (action.file) set.add(action.file);
    filesByPackage.set(action.packageId, set);
  }

  if (filesByPackage.size === 0) {
    console.log('No auto-applied packages in this run; nothing to record.');
    return;
  }

  const appliedAt = new Date().toISOString();
  let recorded = 0;
  for (const [packageId, files] of Array.from(filesByPackage.entries())) {
    const pkg = staged.find(p => p.id === packageId);
    if (!pkg) {
      console.warn(`Package ${packageId} not found in staged actions; skipped.`);
      continue;
    }
    const entry = await SeoOutcomesLedger.recordActionApplied(
      { ...pkg, status: 'VALIDATED' },
      { actuation: 'SOURCE_PR', commitSha, files: Array.from(files), appliedAt }
    );
    recorded++;
    console.log(
      `Recorded SOURCE_PR baseline for "${entry.query}" (${entry.targetUrl}) @ ${commitSha.slice(0, 7)}${entry.baselineMissing ? ' [baselineMissing: excluded from learning]' : ''}`
    );
  }

  console.log(`Done: ${recorded} auto-merged change(s) recorded in the outcomes ledger.`);
}

main().catch(err => {
  console.error('record-auto-merge-baselines failed:', err);
  process.exit(1);
});
