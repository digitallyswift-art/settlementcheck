/**
 * CRM workflow drift test.
 *
 * Asserts:
 *  1. Every stage in `lib/crm/workflow-stages.ts` points at an existing worker
 *     module with the declared exportName.
 *  2. No worker file in `lib/agentic-engine/workers/` that names itself a CRM
 *     worker (file starts with `crm-`, `sla-`, `sra-practising-`,
 *     `unclaimed-matter-`, or `territorial-supply-`) is missing from the
 *     registered stages — so a sixth worker cannot be added without also
 *     updating the diagram and this doc:
 *       - docs/cockpit/crm-workflow.md
 *       - lib/crm/workflow-stages.ts
 *
 * Run from the test:evals script. Non-zero exit on drift.
 */

import { promises as fs } from 'node:fs';
import * as path from 'node:path';

import { CRM_WORKER_STAGES } from '../../lib/crm/workflow-stages';

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const WORKER_DIR = path.join(REPO_ROOT, 'lib', 'agentic-engine', 'workers');

const CRM_WORKER_FILE_PREFIXES = [
  'crm-',
  'sla-',
  'sra-practising-',
  'unclaimed-matter-',
  'territorial-supply-',
];

async function main(): Promise<void> {
  const errors: string[] = [];

  // (1) Every registered stage resolves.
  for (const stage of CRM_WORKER_STAGES) {
    const abs = path.join(REPO_ROOT, stage.modulePath);
    let source: string;
    try {
      source = await fs.readFile(abs, 'utf8');
    } catch (err) {
      errors.push(`stage "${stage.id}": module not found at ${stage.modulePath}`);
      continue;
    }
    const exportRe = new RegExp(`export\\s+(const|class|function)\\s+${stage.exportName}\\b`);
    if (!exportRe.test(source)) {
      errors.push(
        `stage "${stage.id}": expected export "${stage.exportName}" in ${stage.modulePath} but did not find it`,
      );
    }
  }

  // (2) Every CRM-shaped worker file is registered.
  const files = await fs.readdir(WORKER_DIR);
  const registeredFiles = new Set(
    CRM_WORKER_STAGES.map((s) => path.basename(s.modulePath)),
  );
  const unregistered = files.filter((f) => {
    if (!f.endsWith('-worker.ts')) return false;
    if (registeredFiles.has(f)) return false;
    return CRM_WORKER_FILE_PREFIXES.some((p) => f.startsWith(p));
  });
  if (unregistered.length > 0) {
    errors.push(
      `CRM worker files not registered in lib/crm/workflow-stages.ts: ${unregistered.join(', ')}. ` +
        `Also update docs/cockpit/crm-workflow.md.`,
    );
  }

  if (errors.length > 0) {
    console.error('[crm-workflow-drift] FAIL');
    for (const e of errors) console.error('  - ' + e);
    process.exit(1);
  }

  console.log(
    `[crm-workflow-drift] OK: ${CRM_WORKER_STAGES.length} stages verified, no unregistered CRM workers.`,
  );
}

main().catch((err) => {
  console.error('[crm-workflow-drift] CRASH', err);
  process.exit(1);
});
