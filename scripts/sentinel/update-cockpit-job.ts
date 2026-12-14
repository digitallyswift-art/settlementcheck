#!/usr/bin/env tsx
/**
 * CLI helper for GitHub Actions workflows to update `cockpit_jobs` step progress,
 * completion, or failure states in Supabase.
 *
 * Usage:
 *   npx tsx scripts/sentinel/update-cockpit-job.ts --job-id=<uuid> --step=verify --status=running --detail="Running npm run verify"
 *   npx tsx scripts/sentinel/update-cockpit-job.ts --job-id=<uuid> --complete --pr-number=42 --branch="graph2/..."
 *   npx tsx scripts/sentinel/update-cockpit-job.ts --job-id=<uuid> --fail --error="npm run verify failed" --step=verify
 */

import fs from 'fs';
import path from 'path';
import {
  CockpitJobsService,
  type CockpitJobStepStatus,
  type CockpitJobType,
} from '../../lib/agentic-engine/services/cockpit-jobs-service';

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
    // Non-fatal
  }
}

function getFlag(argv: string[], name: string): string | null {
  const prefix = `--${name}=`;
  const direct = argv.find((a) => a.startsWith(prefix));
  if (direct) return direct.slice(prefix.length).trim() || null;
  const idx = argv.indexOf(`--${name}`);
  if (idx >= 0 && argv[idx + 1] && !argv[idx + 1].startsWith('--')) {
    return argv[idx + 1].trim() || null;
  }
  return null;
}

async function main(): Promise<void> {
  loadLocalEnv();
  const argv = process.argv.slice(2);
  const runIdRaw = getFlag(argv, 'github-run-id');
  const githubRunId = runIdRaw && /^\d+$/.test(runIdRaw) ? Number(runIdRaw) : undefined;
  const githubRunUrl = getFlag(argv, 'github-run-url') || undefined;
  const branchName = getFlag(argv, 'branch') || undefined;
  const prNumberRaw = getFlag(argv, 'pr-number');
  const prNumber = prNumberRaw && /^\d+$/.test(prNumberRaw) ? Number(prNumberRaw) : undefined;
  const previewUrl = getFlag(argv, 'preview-url') || undefined;
  const slug = getFlag(argv, 'slug') || undefined;

  if (argv.includes('--create')) {
    const jobType = (getFlag(argv, 'job-type') || 'GRAPH2_REVISE') as CockpitJobType;
    const title = getFlag(argv, 'title') || `Revise /guides/${slug || 'guide'}/`;
    const providerRequested = getFlag(argv, 'provider') || 'auto';
    const created = await CockpitJobsService.createJob({
      jobType,
      title,
      slug,
      branchName,
      prNumber,
      providerRequested,
    });
    console.log(created.id);
    return;
  }

  const jobId = getFlag(argv, 'job-id');
  if (!jobId) {
    console.log('[update-cockpit-job] No --job-id provided; skipping.');
    return;
  }

  const onlyIfNotFailed = argv.includes('--if-not-failed');

  if (argv.includes('--fail')) {
    const error = getFlag(argv, 'error') || 'Workflow failed during execution. Check GitHub Actions logs.';
    const step = getFlag(argv, 'step') || undefined;
    await CockpitJobsService.failJob(jobId, error, step, {
      githubRunId,
      githubRunUrl,
      onlyIfNotFailed,
    });
    console.log(`[update-cockpit-job] Marked job ${jobId} FAILED (${error})`);
    return;
  }

  if (argv.includes('--complete')) {
    const detail = getFlag(argv, 'detail') || undefined;
    await CockpitJobsService.completeJob(jobId, {
      detail,
      githubRunId,
      githubRunUrl,
      branchName,
      prNumber,
      previewUrl,
      slug,
    });
    console.log(`[update-cockpit-job] Marked job ${jobId} COMPLETED`);
    return;
  }

  const step = getFlag(argv, 'step');
  const status = (getFlag(argv, 'status') || 'running') as CockpitJobStepStatus;
  const detail = getFlag(argv, 'detail') || undefined;
  if (!step) {
    throw new Error('Missing --step, --complete, or --fail flag.');
  }

  await CockpitJobsService.updateStep(jobId, step, {
    status,
    detail,
    githubRunId,
    githubRunUrl,
    branchName,
    prNumber,
    previewUrl,
    slug,
  });
  console.log(`[update-cockpit-job] Updated job ${jobId} step "${step}" -> ${status}`);
}

main().catch((err) => {
  console.error('[update-cockpit-job] Error:', err);
  process.exit(0); // Never fail a workflow purely on telemetry update
});
