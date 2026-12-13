#!/usr/bin/env tsx
/**
 * SettlementCheck Graph 2 — Public UK Forum Demand Seeder (`source: 'forum_demand'`)
 *
 * Mines r/LegalAdviceUK, r/UKJobs, and MoneySavingExpert Employment Forum for
 * emerging UK employee settlement anxieties, deduplicates against live routes,
 * and optionally enqueues net-new topics into `seo_topic_queue`.
 *
 * Usage:
 *   npx tsx scripts/sentinel/seed-forum-demand.ts --dry-run
 *   npx tsx scripts/sentinel/seed-forum-demand.ts --enqueue --max=5
 */

import fs from 'fs';
import path from 'path';
import { SeoStorageService } from '../../lib/agentic-engine/services/seo-storage-service';
import {
  mineUkForumDemand,
  type ManualForumSeedInput,
} from '../../lib/agentic-engine/tools/uk-forum-demand-tool';
import type { SeoTopicQueueStatus } from '../../lib/agentic-engine/types';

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
  const argv = process.argv.slice(2);
  const enqueue = argv.includes('--enqueue') && !argv.includes('--dry-run');
  const maxFlag = argv.find((a) => a.startsWith('--max='));
  const maxCandidates = maxFlag ? Math.min(10, Math.max(1, Number(maxFlag.split('=')[1]) || 5)) : 5;
  const seedFileFlag = argv.find((a) => a.startsWith('--seed-file='));
  const defaultSeedPath = path.resolve('data/forum-demand/seeds.json');
  const resolvedSeedPath = seedFileFlag
    ? path.resolve(seedFileFlag.split('=')[1])
    : defaultSeedPath;
  let manualSeeds: ManualForumSeedInput[] | undefined;
  if (fs.existsSync(resolvedSeedPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(resolvedSeedPath, 'utf-8'));
      if (Array.isArray(parsed) && parsed.length > 0) {
        manualSeeds = parsed as ManualForumSeedInput[];
      }
    } catch {
      // Ignore malformed optional seed file
    }
  }

  const allStatuses: SeoTopicQueueStatus[] = [
    'QUEUED',
    'IN_PROGRESS',
    'DUPLICATE_REDIRECT_G1',
    'AWAITING_SIGN_OFF',
    'PUBLISHED',
    'HUMAN_REJECTED',
  ];
  const existingQueue = await SeoStorageService.fetchTopicQueue({
    statuses: allStatuses,
    limit: 100,
  });

  console.log('================================================================');
  console.log(' SettlementCheck · UK Forum Demand Miner (source: forum_demand)');
  console.log('================================================================');
  console.log(` Mode: ${enqueue ? 'ENQUEUE into seo_topic_queue' : 'DRY-RUN (preview only)'}`);
  console.log(' Sources: Gemini Google Search Grounding (r/LegalAdviceUK, r/UKJobs, MSE) + data/forum-demand/seeds.json');
  console.log('----------------------------------------------------------------\n');

  const result = await mineUkForumDemand({
    maxCandidates,
    existingQueue,
    manualSeeds,
    runId: `forum_seed_${Date.now()}`,
  });

  console.log('Source Health:');
  for (const [src, st] of Object.entries(result.sourceStatus)) {
    console.log(
      `  - ${src}: ${st.ok ? 'OK' : 'DEGRADED'} (${st.count} relevant threads)${st.error ? ` [${st.error}]` : ''}`
    );
  }
  console.log(
    `\nScanned: ${result.threadsScanned} relevant threads | Net-new candidates: ${result.candidates.length} | Skipped duplicates: ${result.skippedDuplicates} | Skipped US/noise: ${result.skippedUsOrIrrelevant}\n`
  );

  for (const c of result.candidates) {
    console.log(`  [+] /guides/${c.slug}/  (priority=${c.priority_score})`);
    console.log(`      Query:  "${c.primary_query}"`);
    console.log(`      Signal: ${c.decision_reason}`);
  }

  if (enqueue && result.candidates.length > 0) {
    const writeRes = await SeoStorageService.enqueueMissingTopics(result.candidates);
    console.log(
      `\nEnqueued ${writeRes.enqueued} topic(s) into seo_topic_queue (${writeRes.backend}, skipped ${writeRes.skippedSuppressed} active/suppressed).`
    );
  } else if (result.candidates.length === 0) {
    console.log('No net-new deduplicated forum demand candidates found in this window.');
  } else {
    console.log('\nDry-run complete. Re-run with `--enqueue` to persist to seo_topic_queue.');
  }
  console.log('================================================================');
}

main().catch((err) => {
  console.error('[Forum Demand Seeder] Fatal error:', err);
  process.exit(1);
});
