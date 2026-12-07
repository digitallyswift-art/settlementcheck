/**
 * Synthetic "Canary User" Funnel Heartbeat CLI
 * Usage:
 *   npm run sentinel:canary
 *   CANARY_BASE_URL=http://localhost:3000 npm run sentinel:canary
 */

import fs from 'node:fs';
import path from 'node:path';
import { SyntheticCanaryWorker } from '../../lib/agentic-engine/workers/synthetic-canary-worker';

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

async function main() {
  loadEnvLocal();
  const baseUrl = process.env.CANARY_BASE_URL || 'https://settlementcheck.co.uk';
  console.log(`[Canary] Starting Synthetic User Heartbeat against ${baseUrl}...`);

  const report = await SyntheticCanaryWorker.execute({ baseUrl });

  console.log(JSON.stringify(report, null, 2));

  if (!report.passed) {
    console.error(`[Canary] FAILED. Alert dispatched: ${report.alertSent}`);
    process.exit(1);
  }

  console.log('[Canary] PASSED across desktop (1440x900) and mobile (375x812).');
}

main().catch((err) => {
  console.error('[Canary] Fatal runner error:', err);
  process.exit(1);
});
