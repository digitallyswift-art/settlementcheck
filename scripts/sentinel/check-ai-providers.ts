#!/usr/bin/env tsx
/**
 * Free, 0-Token AI Provider Model Health Sentinel
 *
 * Verifies configured Gemini, Anthropic, and OpenAI model IDs against each vendor's
 * metadata endpoint so retired models or invalid keys are caught loudly before any
 * Graph 1 / Graph 2 run silently fails over.
 *
 * Exits with code 1 if any configured provider returns MODEL_RETIRED, AUTH_INVALID,
 * QUOTA_EXHAUSTED, or ERROR.
 */

import fs from 'fs';
import path from 'path';
import { checkAllAiProvidersHealth } from '../../lib/ai/model-registry';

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
    // Non-fatal in CI
  }
}

async function main(): Promise<void> {
  loadLocalEnv();
  const report = await checkAllAiProvidersHealth();

  console.log('================================================================');
  console.log(' SettlementCheck · AI Provider Health Sentinel (0 Tokens)');
  console.log('================================================================');
  console.log(` Checked At: ${report.checkedAt}`);
  console.log(` Summary:    ${report.healthyCount}/${report.configuredCount} configured providers healthy`);
  console.log('----------------------------------------------------------------');

  let hasConfiguredFailure = false;
  for (const p of report.providers) {
    const icon =
      p.status === 'HEALTHY'
        ? '[OK]'
        : p.status === 'UNCONFIGURED'
          ? '[SKIP]'
          : `[FAIL:${p.status}]`;
    console.log(
      ` ${icon} ${p.provider.padEnd(10)} frontier=${p.frontierModel} fast=${p.fastModel} (${p.latencyMs}ms)`
    );
    console.log(`      ${p.message}`);
    if (p.status !== 'HEALTHY' && p.status !== 'UNCONFIGURED') {
      console.log(`      Action: update env var "${p.envVar}" in Vercel & GitHub Secrets.`);
      hasConfiguredFailure = true;
    }
  }
  console.log('================================================================');

  if (report.configuredCount === 0) {
    console.error('No AI provider API keys configured in this environment.');
    process.exit(1);
  }
  if (hasConfiguredFailure) {
    console.error('One or more configured AI providers failed health verification.');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('[AI Provider Health Sentinel] Fatal error:', err);
  process.exit(1);
});
