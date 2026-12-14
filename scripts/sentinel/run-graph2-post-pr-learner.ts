#!/usr/bin/env tsx
/**
 * Graph 2 — Loop 2: Post-PR Diff Learner, Day 0 Launch Cohort & IndexNow Ping
 *
 * Triggered when a `graph-2-new-guide` PR is merged or closed:
 * - On MERGE:
 *   1. Records Day 0 baseline in `seo_launch_cohorts` (isolated from Graph 1 regression checks).
 *   2. Marks `seo_topic_queue` status = `PUBLISHED`.
 *   3. Pings IndexNow for instant Bing / ChatGPT / Perplexity discovery.
 *   4. Computes human edit distance (if `--base-sha` & `--merge-sha` supplied) and proposes
 *      distilled `.md` memory updates for a lightweight Auto-Digest PR (`graph-2-memory-digest`).
 * - On CLOSE (unmerged):
 *   1. Marks `seo_topic_queue` status = `HUMAN_REJECTED` with a 90-day suppression lock.
 *   2. Appends a postmortem/decision entry for the lightweight Auto-Digest PR.
 *
 * Governance: Never mutates `data/agent-memory/graph2/program.md`.
 *
 * Usage:
 *   npx tsx scripts/sentinel/run-graph2-post-pr-learner.ts --dry-run --merged --slug=garden-leave-settlement-agreement-uk
 *   npx tsx scripts/sentinel/run-graph2-post-pr-learner.ts --merged --pr-url=https://github.com/... --base-sha=... --merge-sha=...
 *   npx tsx scripts/sentinel/run-graph2-post-pr-learner.ts --rejected --slug=example-slug --reason="Too niche"
 */

import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { compareGuideDrafts } from '../../lib/agentic-engine/services/draft-semantic-diff';
import {
  Graph2MemoryService,
  type MemoryDigestEntry,
} from '../../lib/agentic-engine/services/graph2-memory-service';
import { SafeFs } from '../../lib/agentic-engine/services/safe-fs';
import { SeoStorageService } from '../../lib/agentic-engine/services/seo-storage-service';
import type { GuideDraftDocument } from '../../lib/agentic-engine/types';

const SITE_BASE = 'https://settlementcheck.co.uk';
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

function getFlag(argv: string[], name: string): string | null {
  const prefix = `--${name}=`;
  const found = argv.find((a) => a.startsWith(prefix));
  if (found) return found.slice(prefix.length).trim() || null;
  const idx = argv.indexOf(`--${name}`);
  if (idx >= 0 && argv[idx + 1] && !argv[idx + 1].startsWith('--')) {
    return argv[idx + 1].trim() || null;
  }
  return null;
}

function addDaysIso(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function discoverSlugsFromChangedFiles(filesCsv: string | null): string[] {
  if (!filesCsv) return [];
  const slugs = new Set<string>();
  for (const raw of filesCsv.split(/[,\n\s]+/).map((s) => s.trim()).filter(Boolean)) {
    const match = raw.match(
      /^(?:data\/guides\/([a-z0-9-]+)(?:\.draft)?\.json|app\/guides\/([a-z0-9-]+)\/page\.tsx)$/i
    );
    if (match) {
      slugs.add((match[1] || match[2]).toLowerCase());
    }
  }
  return Array.from(slugs);
}

interface HumanEditAnalysis {
  mode: 'semantic_draft_json' | 'legacy_tsx_numstat' | 'none';
  distance: number;
  changedLines: number;
  totalLines: number;
  changedFields: string[];
  editorialLessons: string[];
}

function readGitFileAtSha(sha: string, relPath: string): string | null {
  try {
    return execSync(`git show ${sha}:"${relPath}"`, {
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return null;
  }
}

function computeHumanEditAnalysis(
  slug: string,
  baseSha: string | null,
  mergeSha: string | null,
  archetype: string
): HumanEditAnalysis {
  if (!baseSha || !mergeSha || baseSha === mergeSha) {
    return {
      mode: 'none',
      distance: 0,
      changedLines: 0,
      totalLines: 0,
      changedFields: [],
      editorialLessons: [],
    };
  }

  // Primary path (Phase 1+): Semantic diff on canonical `data/guides/<slug>.draft.json`
  const draftRel = `data/guides/${slug}.draft.json`;
  const origDraftRaw = readGitFileAtSha(baseSha, draftRel);
  const mergedDraftRaw =
    readGitFileAtSha(mergeSha, draftRel) ||
    (fs.existsSync(path.resolve(draftRel)) ? fs.readFileSync(path.resolve(draftRel), 'utf-8') : null);

  if (origDraftRaw && mergedDraftRaw) {
    try {
      const origDraft = JSON.parse(origDraftRaw) as Partial<GuideDraftDocument>;
      const mergedDraft = JSON.parse(mergedDraftRaw) as Partial<GuideDraftDocument>;
      const semantic = compareGuideDrafts(origDraft, mergedDraft, archetype);
      return {
        mode: 'semantic_draft_json',
        distance: semantic.distance,
        changedLines: semantic.changedUnitCount,
        totalLines: semantic.totalUnitCount,
        changedFields: semantic.changedFields,
        editorialLessons: semantic.editorialLessons,
      };
    } catch {
      // Fall through to legacy TSX diff if JSON malformed
    }
  }

  // Fallback path (legacy pre-Phase-1 PRs without `.draft.json`)
  const pageRel = `app/guides/${slug}/page.tsx`;
  if (!fs.existsSync(path.resolve(pageRel))) {
    return {
      mode: 'none',
      distance: 0,
      changedLines: 0,
      totalLines: 0,
      changedFields: [],
      editorialLessons: [],
    };
  }
  try {
    // Only diff if the file already existed at `baseSha` (guards against comparing against `main` before creation)
    const existedAtBase = readGitFileAtSha(baseSha, pageRel) !== null;
    if (!existedAtBase) {
      return {
        mode: 'none',
        distance: 0,
        changedLines: 0,
        totalLines: 0,
        changedFields: [],
        editorialLessons: [],
      };
    }
    const totalLines = fs.readFileSync(path.resolve(pageRel), 'utf-8').split('\n').length;
    const numstat = execSync(`git diff --numstat ${baseSha} ${mergeSha} -- "${pageRel}"`, {
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (!numstat) {
      return {
        mode: 'legacy_tsx_numstat',
        distance: 0,
        changedLines: 0,
        totalLines,
        changedFields: [],
        editorialLessons: [],
      };
    }
    const [addedStr, deletedStr] = numstat.split(/\s+/);
    const changedLines = (Number(addedStr) || 0) + (Number(deletedStr) || 0);
    const distance = totalLines > 0 ? Number(Math.min(1, changedLines / totalLines).toFixed(3)) : 0;
    return {
      mode: 'legacy_tsx_numstat',
      distance,
      changedLines,
      totalLines,
      changedFields: [],
      editorialLessons:
        distance >= 0.05
          ? [
              `Inspect merged TSX diff for \`/guides/${slug}/\` (${Math.round(distance * 100)}% lines changed) and tighten opening framing / UK tone for \`${archetype}\` guides.`,
            ]
          : [],
    };
  } catch {
    return {
      mode: 'none',
      distance: 0,
      changedLines: 0,
      totalLines: 0,
      changedFields: [],
      editorialLessons: [],
    };
  }
}

function estimatePageWordCount(slug: string): number {
  const pagePath = path.resolve(`app/guides/${slug}/page.tsx`);
  if (!fs.existsSync(pagePath)) return 0;
  try {
    const text = fs.readFileSync(pagePath, 'utf-8').replace(/<[^>]+>/g, ' ');
    return text.split(/\s+/).filter((w) => /[a-zA-Z]{2,}/.test(w)).length;
  } catch {
    return 0;
  }
}

async function pingIndexNow(urls: string[], dryRun: boolean): Promise<void> {
  if (urls.length === 0) return;
  if (dryRun) {
    console.log(`[IndexNow] DRY-RUN would ping ${urls.length} URL(s): ${urls.join(', ')}`);
    return;
  }
  const key = process.env.INDEXNOW_KEY || '6BBF580BBE0BA7A27BDD225BD91A979F';
  const payload = {
    host: 'settlementcheck.co.uk',
    key,
    keyLocation: `${SITE_BASE}/${key}.txt`,
    urlList: urls,
  };
  for (const endpoint of ['https://api.indexnow.org/indexnow', 'https://www.bing.com/indexnow']) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify(payload),
      });
      if (res.ok || res.status === 202) {
        console.log(`[IndexNow] Pinged ${endpoint} -> HTTP ${res.status} (${urls.length} URL(s))`);
        return;
      }
    } catch {
      // Try next endpoint
    }
  }
  console.warn('[IndexNow] Non-fatal: both IndexNow endpoints failed.');
}

async function main(): Promise<void> {
  loadLocalEnv();
  const argv = process.argv.slice(2);
  const dryRun = argv.includes('--dry-run');
  const isMerged = argv.includes('--merged') || (!argv.includes('--rejected') && process.env.PR_MERGED === 'true');
  const prUrl = getFlag(argv, 'pr-url') || process.env.PR_URL || null;
  const baseSha = getFlag(argv, 'base-sha') || process.env.AGENT_BASE_SHA || null;
  const mergeSha = getFlag(argv, 'merge-sha') || process.env.MERGE_SHA || null;
  const rejectReason = getFlag(argv, 'reason') || 'PR closed without merge during human sign-off.';
  const explicitSlug = getFlag(argv, 'slug');
  const changedFiles = getFlag(argv, 'changed-files') || process.env.CHANGED_FILES || null;
  const runId = `loop2_${Date.now()}`;

  const slugs = explicitSlug ? [explicitSlug.toLowerCase()] : discoverSlugsFromChangedFiles(changedFiles);

  console.log('================================================================');
  console.log(' SettlementCheck · Graph 2 Loop 2 (Post-PR Diff & Day 0 Learner)');
  console.log('================================================================');
  console.log(` Outcome: ${isMerged ? 'PR MERGED' : 'PR REJECTED / CLOSED'}`);
  console.log(` Mode:    ${dryRun ? 'DRY-RUN' : 'LIVE'}`);
  console.log(` Slugs:   ${slugs.join(', ') || '(none detected)'}`);
  console.log('----------------------------------------------------------------\n');

  if (slugs.length === 0) {
    console.log('No Graph 2 guide slugs found in PR diff. Exiting cleanly.');
    return;
  }

  const digestEntries: MemoryDigestEntry[] = [];
  const urlsToPing: string[] = [];

  for (const slug of slugs) {
    const canonicalUrl = `${SITE_BASE}/guides/${slug}/`;
    const registryPath = path.resolve(`data/guides/${slug}.json`);
    let primaryQuery = slug.replace(/-/g, ' ');
    let archetype = 'STATUTORY_EXPLAINER';

    if (fs.existsSync(registryPath)) {
      try {
        const reg = JSON.parse(fs.readFileSync(registryPath, 'utf-8')) as {
          primaryQuery?: string;
          archetype?: string;
        };
        if (reg.primaryQuery) primaryQuery = reg.primaryQuery;
        if (reg.archetype) archetype = reg.archetype;
      } catch {
        // Fallback to slug-derived values
      }
    }

    if (isMerged) {
      const diff = computeHumanEditAnalysis(slug, baseSha, mergeSha, archetype);
      const wordCount = estimatePageWordCount(slug);
      urlsToPing.push(canonicalUrl);

      if (!dryRun) {
        await SeoStorageService.recordLaunchCohortDay0({
          slug,
          canonical_url: canonicalUrl,
          primary_query: primaryQuery,
          archetype,
          word_count: wordCount,
          pr_url: prUrl,
          agent_base_sha: baseSha,
          merged_sha: mergeSha,
          human_edit_distance: diff.distance,
          published_at: new Date().toISOString(),
        });
        await SeoStorageService.updateTopicQueueStatus(slug, {
          status: 'PUBLISHED',
          pr_url: prUrl,
          decision_reason: `Published via human-approved PR (${diff.mode}, editDistance=${diff.distance}). Day 0 recorded in seo_launch_cohorts.`,
          run_id: runId,
        });
      }

      console.log(
        `[MERGED] /guides/${slug}/ -> Day 0 cohort staged (words=${wordCount}, mode=${diff.mode}, editDistance=${diff.distance}, fields=${diff.changedFields.join(',') || 'none'})`
      );

      digestEntries.push({
        targetFile: 'topicDecisions',
        sectionHeading: `Published /guides/${slug}/`,
        sourceRunId: runId,
        evidenceSummary: `PR merged${prUrl ? ` (${prUrl})` : ''}; ${diff.mode} edit distance ${diff.distance}${diff.changedFields.length > 0 ? ` (edited: ${diff.changedFields.join(', ')})` : ''}.`,
        bullets: [
          `Approved archetype \`${archetype}\` for query "${primaryQuery}" (Day 0 cohort incubating; graduates to Graph 1 at Day 28).`,
        ],
      });

      if (diff.editorialLessons.length > 0) {
        digestEntries.push({
          targetFile: 'editorialPlaybook',
          sectionHeading: `Human Review Calibration (/guides/${slug}/)`,
          sourceRunId: runId,
          evidenceSummary:
            diff.mode === 'semantic_draft_json'
              ? `Reviewer edited ${diff.changedFields.join(', ')} (${Math.round(diff.distance * 100)}% semantic edit distance) before merge.`
              : `Reviewer modified ${diff.changedLines} of ${diff.totalLines} lines (${Math.round(diff.distance * 100)}% edit distance) before merge.`,
          bullets: diff.editorialLessons.slice(0, 4),
        });
      }
    } else {
      if (!dryRun) {
        await SeoStorageService.updateTopicQueueStatus(slug, {
          status: 'HUMAN_REJECTED',
          pr_url: prUrl,
          suppressed_until: addDaysIso(90),
          decision_reason: rejectReason,
          run_id: runId,
        });
      }

      console.log(`[REJECTED] /guides/${slug}/ -> Suppressed for 90 days (${rejectReason})`);

      digestEntries.push({
        targetFile: 'topicDecisions',
        sectionHeading: `Rejected /guides/${slug}/ (90d Cooldown)`,
        sourceRunId: runId,
        evidenceSummary: `PR closed without merge${prUrl ? ` (${prUrl})` : ''}.`,
        bullets: [
          `Do not re-propose "${primaryQuery}" (\`/guides/${slug}/\`) for 90 days. Reason: ${rejectReason}`,
        ],
      });

      // If the reviewer provided a concrete rejection explanation, promote it to editorialPlaybook
      const isGenericReason = rejectReason.trim() === 'PR closed without merge during human sign-off.';
      if (!isGenericReason && rejectReason.trim().length >= 12) {
        digestEntries.push({
          targetFile: 'editorialPlaybook',
          sectionHeading: `Human Rejection Lesson (/guides/${slug}/)`,
          sourceRunId: runId,
          evidenceSummary: `PR rejected during human sign-off (${archetype}, query="${primaryQuery}").`,
          bullets: [
            `Avoid repeating rejected angle/framing for "${primaryQuery}": ${rejectReason.trim().slice(0, 240)}`,
          ],
        });
      }
    }
  }

  if (urlsToPing.length > 0) {
    await pingIndexNow(urlsToPing, dryRun);
  }

  if (digestEntries.length > 0) {
    if (dryRun) {
      console.log('\n[Auto-Digest Preview] Proposed PR Body:');
      console.log(Graph2MemoryService.formatAutoDigestPrBody(digestEntries));
    } else {
      const applied = Graph2MemoryService.applyMemoryDigestEntries(digestEntries);
      SafeFs.writeFileSyncSafe(DIGEST_PR_BODY_PATH, applied.prBodyMarkdown + '\n', 'utf-8');
      console.log(
        `\n[Auto-Digest] Staged updates to ${applied.filesModified.join(', ')} (program.md untouched).`
      );
    }
  }
  console.log('================================================================');
}

main().catch((err) => {
  console.error('[Loop 2 Post-PR Learner] Fatal error:', err);
  process.exit(1);
});
