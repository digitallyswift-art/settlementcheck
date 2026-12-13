#!/usr/bin/env tsx
/**
 * Graph 2 — Loop 3: Weekly Launch Cohort Learner (Day 7 / 14 / 28 / 60)
 *
 * Evaluates brand-new Graph 2 guides in `seo_launch_cohorts` against live GSC data:
 * - Day 7:  Records initial indexing & impressions (`day7_indexed`, `day7_impressions`, `day7_position`).
 * - Day 14: If still 0 impressions, flags `INDEX_ALERT` (never auto-reverts new pages).
 * - Day 28: Records Day 28 metrics and graduates the guide (`GRADUATED_TO_G1`) so Graph 1
 *           can take over ongoing CTR & snippet optimisation.
 * - Day 28/60 Distillation: Appends empirical winner/underperformer lessons to
 *           `data/agent-memory/graph2/winning-and-losing-patterns.md` for a lightweight
 *           Auto-Digest PR (`graph-2-memory-digest`). Never touches `program.md`.
 *
 * Usage:
 *   npx tsx scripts/sentinel/run-graph2-cohort-learner.ts --dry-run
 *   npx tsx scripts/sentinel/run-graph2-cohort-learner.ts --write
 */

import fs from 'fs';
import path from 'path';
import { normalizeCanonicalPath } from '../../lib/agentic-engine/guardrails/seo-blast-radius-guard';
import {
  Graph2MemoryService,
  type MemoryDigestEntry,
} from '../../lib/agentic-engine/services/graph2-memory-service';
import {
  GoogleSearchConsoleClient,
  type GscQueryRow,
} from '../../lib/agentic-engine/services/gsc-client';
import { SafeFs } from '../../lib/agentic-engine/services/safe-fs';
import { SeoStorageService } from '../../lib/agentic-engine/services/seo-storage-service';
import type { SeoLaunchCohortRecord } from '../../lib/agentic-engine/types';

const DIGEST_PR_BODY_PATH = path.resolve('data/serp-actions/graph2/latest-memory-digest-pr.md');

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
      if (!process.env[key]) process.env[key] = val;
    }
  } catch {
    // Non-fatal in CI
  }
}

interface RouteAggregateMetrics {
  impressions: number;
  clicks: number;
  weightedPosition: number;
}

function aggregateGscByRoute(rows: GscQueryRow[]): Map<string, RouteAggregateMetrics> {
  const acc = new Map<string, { impr: number; clicks: number; posWeightedSum: number }>();
  for (const row of rows) {
    if (!row.page) continue;
    const route = normalizeCanonicalPath(row.page);
    const cur = acc.get(route) || { impr: 0, clicks: 0, posWeightedSum: 0 };
    const impr = Math.max(0, row.impressions || 0);
    cur.impr += impr;
    cur.clicks += Math.max(0, row.clicks || 0);
    cur.posWeightedSum += (row.position || 0) * Math.max(1, impr);
    acc.set(route, cur);
  }

  const out = new Map<string, RouteAggregateMetrics>();
  acc.forEach((v, route) => {
    out.set(route, {
      impressions: v.impr,
      clicks: v.clicks,
      weightedPosition: v.impr > 0 ? Number((v.posWeightedSum / v.impr).toFixed(1)) : 0,
    });
  });
  return out;
}

function daysSince(isoDate: string): number {
  const ms = Date.now() - new Date(isoDate).getTime();
  return Math.max(0, Math.floor(ms / (24 * 60 * 60 * 1000)));
}

async function main(): Promise<void> {
  loadLocalEnv();
  const argv = process.argv.slice(2);
  const writeMode = argv.includes('--write') && !argv.includes('--dry-run');
  const dryRun = !writeMode;
  const runId = `loop3_${Date.now()}`;
  const nowIso = new Date().toISOString();

  console.log('================================================================');
  console.log(' SettlementCheck · Graph 2 Loop 3 (Weekly Launch Cohort Learner)');
  console.log('================================================================');
  console.log(` Mode: ${dryRun ? 'DRY-RUN (preview only)' : 'WRITE (updating cohorts & Auto-Digest)'}`);
  console.log('----------------------------------------------------------------\n');

  const cohorts = await SeoStorageService.fetchLaunchCohorts(50);
  if (cohorts.length === 0) {
    console.log('No launch cohorts in seo_launch_cohorts yet. Exiting cleanly.');
    return;
  }

  const gsc = await GoogleSearchConsoleClient.pullLatestSearchData();
  const routeMetrics = aggregateGscByRoute(gsc.rows);
  console.log(
    `Loaded ${cohorts.length} launch cohort(s) and ${routeMetrics.size} GSC route aggregates (${gsc.source}).\n`
  );

  const digestEntries: MemoryDigestEntry[] = [];
  let updatedCount = 0;
  let graduatedCount = 0;
  let alertCount = 0;

  for (const cohort of cohorts) {
    if (cohort.cohort_status === 'ARCHIVED') continue;
    const ageDays = daysSince(cohort.published_at);
    const routeKey = normalizeCanonicalPath(cohort.canonical_url);
    const metrics = routeMetrics.get(routeKey) || {
      impressions: 0,
      clicks: 0,
      weightedPosition: 0,
    };

    const patch: Partial<SeoLaunchCohortRecord> = {};

    // Day 7 checkpoint
    if (ageDays >= 7 && !cohort.day7_checked_at) {
      patch.day7_indexed = metrics.impressions > 0;
      patch.day7_impressions = metrics.impressions;
      patch.day7_position = metrics.weightedPosition || null;
      patch.day7_checked_at = nowIso;
    }

    // Day 14 checkpoint + INDEX_ALERT
    if (ageDays >= 14 && !cohort.day14_checked_at) {
      patch.day14_indexed = metrics.impressions > 0;
      patch.day14_impressions = metrics.impressions;
      patch.day14_clicks = metrics.clicks;
      patch.day14_position = metrics.weightedPosition || null;
      patch.day14_checked_at = nowIso;
      if (metrics.impressions === 0) {
        patch.cohort_status = 'INDEX_ALERT';
        alertCount++;
      }
    }

    // Day 28 checkpoint + Graduation to Graph 1
    if (ageDays >= 28 && !cohort.day28_checked_at) {
      patch.day28_impressions = metrics.impressions;
      patch.day28_clicks = metrics.clicks;
      patch.day28_position = metrics.weightedPosition || null;
      patch.day28_checked_at = nowIso;
      if (cohort.cohort_status !== 'GRADUATED_TO_G1') {
        patch.cohort_status = 'GRADUATED_TO_G1';
        patch.graduated_at = nowIso;
        graduatedCount++;
      }
    }

    // Day 60 checkpoint
    if (ageDays >= 60 && !cohort.day60_checked_at) {
      patch.day60_impressions = metrics.impressions;
      patch.day60_clicks = metrics.clicks;
      patch.day60_position = metrics.weightedPosition || null;
      patch.day60_checked_at = nowIso;
    }

    // Distill empirical winner/loser lesson at Day 28+ (once per cohort)
    if (ageDays >= 28 && !cohort.learning_distilled) {
      const isWinner = metrics.impressions >= 150 || metrics.clicks >= 5;
      const outcomeLabel = isWinner ? 'WINNING LAUNCH' : 'LOW-TRACTION LAUNCH';
      digestEntries.push({
        targetFile: 'winningPatterns',
        sectionHeading: `${outcomeLabel}: /guides/${cohort.slug}/ (Day ${ageDays})`,
        sourceRunId: runId,
        evidenceSummary: `GSC 28d: ${metrics.impressions} impressions, ${metrics.clicks} clicks, avg pos ${metrics.weightedPosition || 'N/A'} (archetype=${cohort.archetype}, words=${cohort.word_count}, editDistance=${cohort.human_edit_distance}).`,
        bullets: [
          isWinner
            ? `Replicate \`${cohort.archetype}\` structure & Answer-First depth (~${cohort.word_count} words) for related UK "${cohort.primary_query}" sub-topics.`
            : `Audit internal linking and query demand before commissioning more low-volume \`${cohort.archetype}\` guides similar to "${cohort.primary_query}".`,
        ],
      });
      patch.learning_distilled = true;
    }

    if (Object.keys(patch).length > 0) {
      updatedCount++;
      console.log(
        `  [Day ${ageDays}] /guides/${cohort.slug}/ -> impr=${metrics.impressions}, clicks=${metrics.clicks}, pos=${metrics.weightedPosition || 'N/A'}, updates=${Object.keys(patch).join(',')}`
      );
      if (!dryRun) {
        await SeoStorageService.updateLaunchCohort(cohort.slug, patch);
      }
    }
  }

  console.log(
    `\nSummary: updated=${updatedCount}, graduatedToG1=${graduatedCount}, indexAlerts=${alertCount}, digestLessons=${digestEntries.length}`
  );

  if (digestEntries.length > 0) {
    if (dryRun) {
      console.log('\n[Auto-Digest Preview] Proposed PR Body:');
      console.log(Graph2MemoryService.formatAutoDigestPrBody(digestEntries));
    } else {
      const applied = Graph2MemoryService.applyMemoryDigestEntries(digestEntries);
      SafeFs.writeFileSyncSafe(DIGEST_PR_BODY_PATH, applied.prBodyMarkdown + '\n', 'utf-8');
      console.log(
        `[Auto-Digest] Staged updates to ${applied.filesModified.join(', ')} (program.md untouched).`
      );
    }
  }
  console.log('================================================================');
}

main().catch((err) => {
  console.error('[Loop 3 Cohort Learner] Fatal error:', err);
  process.exit(1);
});
