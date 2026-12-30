/**
 * Cockpit Jobs & Live Execution Trace Service
 *
 * Persists real-time step-by-step execution state (`steps_log`), AI provider/token
 * consumption, and explicit errors for every Cockpit action so the UI never relies
 * on blind timers or swallowed GitHub Actions errors.
 */

import path from 'path';
import crypto from 'crypto';
import { supabase } from '@/lib/supabase';
import { estimateAiCostUsd } from '@/lib/ai/gateway';
import { SafeFs } from './safe-fs';
import { SeoStorageService } from './seo-storage-service';

export type CockpitJobType =
  | 'GRAPH2_DRAFT'
  | 'GRAPH2_REVISE'
  | 'GRAPH1_SCAN'
  | 'GSC_DISCOVER'
  | 'OUTCOMES_SYNC';

export type CockpitJobStatus =
  | 'QUEUED'
  | 'RUNNING'
  | 'COMPLETED'
  | 'FAILED'
  | 'TIMED_OUT';

export type CockpitJobStepStatus = 'pending' | 'running' | 'done' | 'failed' | 'skipped';
export type CockpitJobStepKind = 'code' | 'llm' | 'git' | 'deploy';

export interface CockpitJobStep {
  key: string;
  label: string;
  kind: CockpitJobStepKind;
  status: CockpitJobStepStatus;
  detail?: string;
  startedAt?: string;
  completedAt?: string;
  tokensIn?: number;
  tokensOut?: number;
  cacheReadTokens?: number;
  cacheCreationTokens?: number;
  provider?: string;
}

export interface CockpitPromptCacheSummary {
  cacheReadTokens: number;
  cacheCreationTokens: number;
  cacheHitRatePct: number;
}

export interface CockpitCheckpointItem {
  checkpointId: string;
  parentCheckpointId: string | null;
  checkpointNs: string;
  scope: 'parent' | 'subgraph';
  subgraphName: string | null;
  createdAt: string;
}

export interface CockpitCheckpointSummary {
  threadId: string;
  mode: 'supabase' | 'memory';
  count: number;
  parentCount: number;
  subgraphCount: number;
  latestCheckpointId: string | null;
  latestAt: string | null;
  items: CockpitCheckpointItem[];
}

export interface CockpitJobRecord {
  id: string;
  job_type: CockpitJobType;
  title: string;
  slug: string | null;
  branch_name: string | null;
  pr_number: number | null;
  status: CockpitJobStatus;
  current_step: string | null;
  steps_log: CockpitJobStep[];
  github_run_id: number | null;
  github_run_url: string | null;
  preview_url: string | null;
  provider_requested: string | null;
  provider_used: string | null;
  tokens_in: number;
  tokens_out: number;
  estimated_cost_usd: number;
  error_message: string | null;
  metadata: Record<string, unknown>;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export interface CreateCockpitJobInput {
  jobType: CockpitJobType;
  title: string;
  slug?: string | null;
  branchName?: string | null;
  prNumber?: number | null;
  providerRequested?: string | null;
  createdBy?: string | null;
  metadata?: Record<string, unknown>;
}

export interface TokenUsageSummary {
  days: number;
  totalJobs: number;
  completedJobs: number;
  failedJobs: number;
  tokensIn: number;
  tokensOut: number;
  totalTokens: number;
  estimatedCostUsd: number;
  byProvider: Record<string, { jobs: number; tokensIn: number; tokensOut: number; costUsd: number }>;
}

const LOCAL_JOBS_PATH = path.resolve('data/serp-actions/cockpit-jobs.json');
const STALE_TIMEOUT_MS = 18 * 60 * 1000;

function hasSupabaseConfig(): boolean {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return Boolean(url && key);
}

export function buildDefaultStepsForJobType(jobType: CockpitJobType): CockpitJobStep[] {
  switch (jobType) {
    case 'GRAPH2_DRAFT':
      return [
        { key: 'dispatch', label: 'Dispatch GitHub Runner', kind: 'git', status: 'pending', detail: 'Queueing Graph 2 worker' },
        { key: 'dedupe', label: 'Duplicate & Cannibalisation Check', kind: 'code', status: 'pending', detail: 'Checking against live guides (0 tokens)' },
        { key: 'research', label: 'UK Legal & GOV.UK Grounding', kind: 'llm', status: 'pending', detail: 'Building statutory brief from GOV.UK & HMRC' },
        { key: 'draft', label: 'Draft UK Guide', kind: 'llm', status: 'pending', detail: 'Writing structured guide with April 2026 rates' },
        { key: 'legal_gates', label: '7 Legal & Anti-AI Checks', kind: 'code', status: 'pending', detail: 'Running deterministic statutory & brand guards' },
        { key: 'verify', label: 'Full Site Build & Link Verify', kind: 'code', status: 'pending', detail: 'Running TypeScript, link check & guardrails' },
        { key: 'push_pr', label: 'Create Review PR & Vercel Preview', kind: 'deploy', status: 'pending', detail: 'Opening review-required PR & preview build' },
      ];
    case 'GRAPH2_REVISE':
      return [
        { key: 'dispatch', label: 'Dispatch Revision Runner', kind: 'git', status: 'pending', detail: 'Checking out PR branch' },
        { key: 'reconstruct', label: 'Load Current Draft', kind: 'code', status: 'pending', detail: 'Reading existing guide sections & FAQs' },
        { key: 'revise', label: 'Apply Your Improvements', kind: 'llm', status: 'pending', detail: 'Applying editorial instructions cleanly' },
        { key: 'legal_gates', label: '7 Legal & Anti-AI Checks', kind: 'code', status: 'pending', detail: 'Re-validating statutory accuracy & tone' },
        { key: 'verify', label: 'Full Site Build & Link Verify', kind: 'code', status: 'pending', detail: 'Running npm run verify' },
        { key: 'push_pr', label: 'Push Commit & Rebuild Preview', kind: 'deploy', status: 'pending', detail: 'Updating PR branch & Vercel preview URL' },
      ];
    case 'GRAPH1_SCAN':
      return [
        { key: 'dispatch', label: 'Dispatch Graph 1 Scan', kind: 'git', status: 'pending', detail: 'Starting daily/manual optimiser' },
        { key: 'gsc_pull', label: 'Pull Live GSC & Cluster Queries', kind: 'code', status: 'pending', detail: 'Fetching 28d impressions & CTR' },
        { key: 'strategist', label: 'AI Strategist & Writer', kind: 'llm', status: 'pending', detail: 'Reading live pages & drafting improvements' },
        { key: 'safety_gate', label: 'Deterministic Safety Gate', kind: 'code', status: 'pending', detail: 'Checking pixel budgets, UK law & blast radius' },
        { key: 'critic', label: 'Adversarial SEO Critic', kind: 'llm', status: 'pending', detail: 'Independent review & counter-proposals' },
        { key: 'stage', label: 'Stage Packages for Approval', kind: 'code', status: 'pending', detail: 'Saving packages to Decisions inbox' },
      ];
    case 'GSC_DISCOVER':
      return [
        { key: 'gsc_pull', label: 'Fetch GSC Unmapped Queries', kind: 'code', status: 'pending', detail: 'Scanning last 28 days of search queries' },
        { key: 'dedupe', label: 'Filter & Deduplicate Gaps', kind: 'code', status: 'pending', detail: 'Checking against existing routes & queue' },
        { key: 'enqueue', label: 'Save Prioritised Topics', kind: 'code', status: 'pending', detail: 'Writing net-new UK topics to Topic Queue' },
      ];
    case 'OUTCOMES_SYNC':
      return [
        { key: 'gsc_pull', label: 'Fetch Live GSC Performance', kind: 'code', status: 'pending', detail: 'Checking Day 7/14/28/60 checkpoints' },
        { key: 'reconcile', label: 'Compute Uplift & Strategy Weights', kind: 'code', status: 'pending', detail: 'Updating Bayesian strategy learner' },
      ];
  }
}

export function estimateCostUsd(
  provider: string | null | undefined,
  tokensIn: number,
  tokensOut: number,
  cacheUsage?: { cacheReadTokens?: number; cacheCreationTokens?: number }
): number {
  return estimateAiCostUsd(provider, tokensIn, tokensOut, cacheUsage);
}

function readLocalJobs(): CockpitJobRecord[] {
  const raw = SafeFs.readFileSyncSafe(LOCAL_JOBS_PATH, 'utf-8');
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CockpitJobRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalJobs(jobs: CockpitJobRecord[]): void {
  SafeFs.writeFileSyncSafe(LOCAL_JOBS_PATH, JSON.stringify(jobs.slice(0, 100), null, 2), 'utf-8');
}

function normalizeJobRow(row: any): CockpitJobRecord {
  return {
    id: String(row.id),
    job_type: row.job_type,
    title: row.title || '',
    slug: row.slug ?? null,
    branch_name: row.branch_name ?? null,
    pr_number: row.pr_number ?? null,
    status: row.status || 'QUEUED',
    current_step: row.current_step ?? null,
    steps_log: Array.isArray(row.steps_log) ? row.steps_log : [],
    github_run_id: row.github_run_id ?? null,
    github_run_url: row.github_run_url ?? null,
    preview_url: row.preview_url ?? null,
    provider_requested: row.provider_requested ?? null,
    provider_used: row.provider_used ?? null,
    tokens_in: Number(row.tokens_in ?? 0),
    tokens_out: Number(row.tokens_out ?? 0),
    estimated_cost_usd: Number(row.estimated_cost_usd ?? 0),
    error_message: row.error_message ?? null,
    metadata: row.metadata && typeof row.metadata === 'object' ? row.metadata : {},
    created_by: row.created_by ?? null,
    created_at: row.created_at || new Date().toISOString(),
    updated_at: row.updated_at || new Date().toISOString(),
    completed_at: row.completed_at ?? null,
  };
}

export class CockpitJobsService {
  public static async createJob(input: CreateCockpitJobInput): Promise<CockpitJobRecord> {
    const now = new Date().toISOString();
    const steps = buildDefaultStepsForJobType(input.jobType);
    const id = crypto.randomUUID();

    const record: CockpitJobRecord = {
      id,
      job_type: input.jobType,
      title: input.title,
      slug: input.slug ?? null,
      branch_name: input.branchName ?? null,
      pr_number: input.prNumber ?? null,
      status: 'QUEUED',
      current_step: steps[0]?.key ?? null,
      steps_log: steps,
      github_run_id: null,
      github_run_url: null,
      preview_url: null,
      provider_requested: input.providerRequested ?? 'auto',
      provider_used: null,
      tokens_in: 0,
      tokens_out: 0,
      estimated_cost_usd: 0,
      error_message: null,
      metadata: input.metadata ?? {},
      created_by: input.createdBy ?? null,
      created_at: now,
      updated_at: now,
      completed_at: null,
    };

    if (hasSupabaseConfig()) {
      try {
        const { data, error } = await supabase
          .from('cockpit_jobs')
          .insert({
            id: record.id,
            job_type: record.job_type,
            title: record.title,
            slug: record.slug,
            branch_name: record.branch_name,
            pr_number: record.pr_number,
            status: record.status,
            current_step: record.current_step,
            steps_log: record.steps_log,
            provider_requested: record.provider_requested,
            metadata: record.metadata,
            created_by: record.created_by,
          })
          .select('*')
          .single();

        if (!error && data) {
          return normalizeJobRow(data);
        }
        if (error) {
          console.warn('[CockpitJobsService] Supabase createJob fallback:', error.message);
        }
      } catch (err) {
        console.warn('[CockpitJobsService] Supabase createJob error:', err);
      }
    }

    const jobs = readLocalJobs();
    jobs.unshift(record);
    writeLocalJobs(jobs);
    return record;
  }

  /** With readOnly, a stale job is reported as timed out but nothing is saved. */
  public static async getJob(jobId: string, readOnly = false): Promise<CockpitJobRecord | null> {
    if (!jobId) return null;

    if (hasSupabaseConfig()) {
      try {
        const { data, error } = await supabase
          .from('cockpit_jobs')
          .select('*')
          .eq('id', jobId)
          .maybeSingle();

        if (!error && data) {
          return await this.reconcileStaleJob(normalizeJobRow(data), readOnly);
        }
      } catch (err) {
        console.warn('[CockpitJobsService] getJob error:', err);
      }
    }

    const found = readLocalJobs().find((j) => j.id === jobId) || null;
    return found ? await this.reconcileStaleJob(found, readOnly) : null;
  }

  public static async listJobs(options?: {
    limit?: number;
    jobType?: CockpitJobType;
    slug?: string;
    status?: CockpitJobStatus;
    readOnly?: boolean;
  }): Promise<CockpitJobRecord[]> {
    const limit = Math.min(Math.max(1, options?.limit ?? 25), 100);

    if (hasSupabaseConfig()) {
      try {
        let query = supabase
          .from('cockpit_jobs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(limit);

        if (options?.jobType) query = query.eq('job_type', options.jobType);
        if (options?.slug) query = query.eq('slug', options.slug);
        if (options?.status) query = query.eq('status', options.status);

        const { data, error } = await query;
        if (!error && Array.isArray(data)) {
          const normalized = data.map(normalizeJobRow);
          return await Promise.all(normalized.map((j) => this.reconcileStaleJob(j, options?.readOnly)));
        }
      } catch (err) {
        console.warn('[CockpitJobsService] listJobs error:', err);
      }
    }

    let jobs = readLocalJobs();
    if (options?.jobType) jobs = jobs.filter((j) => j.job_type === options.jobType);
    if (options?.slug) jobs = jobs.filter((j) => j.slug === options.slug);
    if (options?.status) jobs = jobs.filter((j) => j.status === options.status);
    return jobs.slice(0, limit);
  }

  public static async updateStep(
    jobId: string,
    stepKey: string,
    patch: {
      status: CockpitJobStepStatus;
      detail?: string;
      tokensIn?: number;
      tokensOut?: number;
      cacheReadTokens?: number;
      cacheCreationTokens?: number;
      provider?: string;
      githubRunId?: number;
      githubRunUrl?: string;
      branchName?: string;
      prNumber?: number;
      previewUrl?: string;
      slug?: string;
      metadata?: Record<string, unknown>;
    }
  ): Promise<CockpitJobRecord | null> {
    const existing = await this.getJob(jobId);
    if (!existing) return null;

    const now = new Date().toISOString();
    let matched = false;
    const updatedSteps: CockpitJobStep[] = existing.steps_log.map((step) => {
      if (step.key !== stepKey) return step;
      matched = true;
      return {
        ...step,
        status: patch.status,
        detail: patch.detail ?? step.detail,
        startedAt:
          patch.status === 'running' && !step.startedAt ? now : step.startedAt || (patch.status === 'done' ? now : undefined),
        completedAt: patch.status === 'done' || patch.status === 'failed' || patch.status === 'skipped' ? now : step.completedAt,
        tokensIn: patch.tokensIn !== undefined ? (step.tokensIn || 0) + patch.tokensIn : step.tokensIn,
        tokensOut: patch.tokensOut !== undefined ? (step.tokensOut || 0) + patch.tokensOut : step.tokensOut,
        cacheReadTokens:
          patch.cacheReadTokens !== undefined
            ? (step.cacheReadTokens || 0) + patch.cacheReadTokens
            : step.cacheReadTokens,
        cacheCreationTokens:
          patch.cacheCreationTokens !== undefined
            ? (step.cacheCreationTokens || 0) + patch.cacheCreationTokens
            : step.cacheCreationTokens,
        provider: patch.provider ?? step.provider,
      };
    });

    if (!matched) {
      updatedSteps.push({
        key: stepKey,
        label: stepKey,
        kind: 'code',
        status: patch.status,
        detail: patch.detail,
        startedAt: now,
        completedAt: patch.status === 'done' || patch.status === 'failed' ? now : undefined,
      });
    }

    const totalIn = updatedSteps.reduce((acc, s) => acc + (s.tokensIn || 0), 0);
    const totalOut = updatedSteps.reduce((acc, s) => acc + (s.tokensOut || 0), 0);
    const totalCacheRead = updatedSteps.reduce((acc, s) => acc + (s.cacheReadTokens || 0), 0);
    const totalCacheCreate = updatedSteps.reduce((acc, s) => acc + (s.cacheCreationTokens || 0), 0);
    const nextTokensIn = Math.max(existing.tokens_in, totalIn);
    const nextTokensOut = Math.max(existing.tokens_out, totalOut);
    const providerUsed = patch.provider || existing.provider_used;
    const mergedMetadata = patch.metadata ? { ...existing.metadata, ...patch.metadata } : existing.metadata;
    const metaCache = mergedMetadata.promptCache as Partial<CockpitPromptCacheSummary> | undefined;
    const effectiveCacheRead = Math.max(totalCacheRead, Number(metaCache?.cacheReadTokens || 0));
    const effectiveCacheCreate = Math.max(totalCacheCreate, Number(metaCache?.cacheCreationTokens || 0));

    const fields: Partial<CockpitJobRecord> = {
      status: existing.status === 'QUEUED' ? 'RUNNING' : existing.status,
      current_step: stepKey,
      steps_log: updatedSteps,
      tokens_in: nextTokensIn,
      tokens_out: nextTokensOut,
      provider_used: providerUsed,
      estimated_cost_usd: estimateCostUsd(providerUsed, nextTokensIn, nextTokensOut, {
        cacheReadTokens: effectiveCacheRead,
        cacheCreationTokens: effectiveCacheCreate,
      }),
      github_run_id: patch.githubRunId ?? existing.github_run_id,
      github_run_url: patch.githubRunUrl ?? existing.github_run_url,
      branch_name: patch.branchName ?? existing.branch_name,
      pr_number: patch.prNumber ?? existing.pr_number,
      preview_url: patch.previewUrl ?? existing.preview_url,
      slug: patch.slug ?? existing.slug,
      metadata: mergedMetadata,
      updated_at: now,
    };

    return await this.persistPatch(jobId, fields);
  }

  public static async completeJob(
    jobId: string,
    patch?: {
      detail?: string;
      providerUsed?: string | null;
      tokensIn?: number;
      tokensOut?: number;
      githubRunId?: number;
      githubRunUrl?: string;
      branchName?: string;
      prNumber?: number;
      previewUrl?: string;
      slug?: string;
      metadata?: Record<string, unknown>;
    }
  ): Promise<CockpitJobRecord | null> {
    const existing = await this.getJob(jobId);
    if (!existing) return null;
    if (existing.status === 'FAILED' || existing.status === 'TIMED_OUT') {
      return existing;
    }

    const now = new Date().toISOString();
    const updatedSteps: CockpitJobStep[] = existing.steps_log.map((step) => {
      if (step.status === 'pending' || step.status === 'running') {
        return {
          ...step,
          status: 'done',
          detail: step.key === existing.current_step && patch?.detail ? patch.detail : step.detail,
          startedAt: step.startedAt || now,
          completedAt: now,
        };
      }
      return step;
    });

    const tokensIn = patch?.tokensIn ?? existing.tokens_in;
    const tokensOut = patch?.tokensOut ?? existing.tokens_out;
    const providerUsed = patch?.providerUsed ?? existing.provider_used;
    const mergedMetadata = patch?.metadata ? { ...existing.metadata, ...patch.metadata } : existing.metadata;
    const metaCache = mergedMetadata.promptCache as Partial<CockpitPromptCacheSummary> | undefined;

    return await this.persistPatch(jobId, {
      status: 'COMPLETED',
      current_step: updatedSteps[updatedSteps.length - 1]?.key ?? existing.current_step,
      steps_log: updatedSteps,
      provider_used: providerUsed,
      tokens_in: tokensIn,
      tokens_out: tokensOut,
      estimated_cost_usd: estimateCostUsd(providerUsed, tokensIn, tokensOut, {
        cacheReadTokens: Number(metaCache?.cacheReadTokens || 0),
        cacheCreationTokens: Number(metaCache?.cacheCreationTokens || 0),
      }),
      github_run_id: patch?.githubRunId ?? existing.github_run_id,
      github_run_url: patch?.githubRunUrl ?? existing.github_run_url,
      branch_name: patch?.branchName ?? existing.branch_name,
      pr_number: patch?.prNumber ?? existing.pr_number,
      preview_url: patch?.previewUrl ?? existing.preview_url,
      slug: patch?.slug ?? existing.slug,
      metadata: mergedMetadata,
      error_message: null,
      updated_at: now,
      completed_at: now,
    });
  }

  public static async failJob(
    jobId: string,
    errorMessage: string,
    failedStepKey?: string,
    extra?: {
      githubRunId?: number;
      githubRunUrl?: string;
      providerUsed?: string | null;
      tokensIn?: number;
      tokensOut?: number;
      metadata?: Record<string, unknown>;
      onlyIfNotFailed?: boolean;
    }
  ): Promise<CockpitJobRecord | null> {
    const existing = await this.getJob(jobId);
    if (!existing) return null;
    if (extra?.onlyIfNotFailed && (existing.status === 'FAILED' || existing.status === 'TIMED_OUT')) {
      return existing;
    }

    const now = new Date().toISOString();
    const targetKey = failedStepKey || existing.current_step || existing.steps_log.find((s) => s.status === 'running')?.key;

    const updatedSteps: CockpitJobStep[] = existing.steps_log.map((step) => {
      if (step.key === targetKey || (step.status === 'running' && !targetKey)) {
        return {
          ...step,
          status: 'failed',
          detail: errorMessage.slice(0, 280),
          completedAt: now,
        };
      }
      return step;
    });

    const tokensIn = extra?.tokensIn ?? existing.tokens_in;
    const tokensOut = extra?.tokensOut ?? existing.tokens_out;
    const providerUsed = extra?.providerUsed ?? existing.provider_used;
    const mergedMetadata = extra?.metadata ? { ...existing.metadata, ...extra.metadata } : existing.metadata;
    const metaCache = mergedMetadata.promptCache as Partial<CockpitPromptCacheSummary> | undefined;

    return await this.persistPatch(jobId, {
      status: 'FAILED',
      current_step: targetKey ?? existing.current_step,
      steps_log: updatedSteps,
      error_message: errorMessage.slice(0, 1200),
      github_run_id: extra?.githubRunId ?? existing.github_run_id,
      github_run_url: extra?.githubRunUrl ?? existing.github_run_url,
      provider_used: providerUsed,
      tokens_in: tokensIn,
      tokens_out: tokensOut,
      estimated_cost_usd: estimateCostUsd(providerUsed, tokensIn, tokensOut, {
        cacheReadTokens: Number(metaCache?.cacheReadTokens || 0),
        cacheCreationTokens: Number(metaCache?.cacheCreationTokens || 0),
      }),
      metadata: mergedMetadata,
      updated_at: now,
      completed_at: now,
    });
  }

  public static async cancelJob(jobId: string, reason = 'Cancelled from Cockpit.'): Promise<CockpitJobRecord | null> {
    const existing = await this.getJob(jobId);
    if (!existing) return null;
    if (existing.status === 'COMPLETED' || existing.status === 'FAILED' || existing.status === 'TIMED_OUT') {
      return existing;
    }

    const now = new Date().toISOString();
    const updatedSteps: CockpitJobStep[] = existing.steps_log.map((step) => {
      if (step.status === 'running') {
        return { ...step, status: 'failed', detail: reason, completedAt: now };
      }
      if (step.status === 'pending') {
        return { ...step, status: 'skipped' };
      }
      return step;
    });

    return await this.persistPatch(jobId, {
      status: 'FAILED',
      steps_log: updatedSteps,
      error_message: reason,
      updated_at: now,
      completed_at: now,
    });
  }

  public static async deleteJob(jobId: string): Promise<boolean> {
    if (!jobId) return false;
    if (hasSupabaseConfig()) {
      try {
        const { error } = await supabase.from('cockpit_jobs').delete().eq('id', jobId);
        if (!error) return true;
        console.warn('[CockpitJobsService] deleteJob Supabase error:', error.message);
      } catch (err) {
        console.warn('[CockpitJobsService] deleteJob error:', err);
      }
    }

    const jobs = readLocalJobs();
    const next = jobs.filter((j) => j.id !== jobId);
    if (next.length !== jobs.length) {
      writeLocalJobs(next);
      return true;
    }
    return false;
  }

  public static async getCheckpointsForThread(
    threadId: string,
    mode: 'supabase' | 'memory' = 'supabase',
    limit = 25
  ): Promise<CockpitCheckpointSummary | null> {
    const cleanThreadId = (threadId || '').trim();
    if (!cleanThreadId) return null;

    if (mode === 'memory' || !hasSupabaseConfig()) {
      return {
        threadId: cleanThreadId,
        mode: 'memory',
        count: 0,
        parentCount: 0,
        subgraphCount: 0,
        latestCheckpointId: null,
        latestAt: null,
        items: [],
      };
    }

    try {
      const clampedLimit = Math.min(Math.max(1, limit), 50);
      const { data, error } = await supabase
        .from('langgraph_checkpoints')
        .select('checkpoint_id, parent_checkpoint_id, checkpoint_ns, created_at')
        .eq('thread_id', cleanThreadId)
        .order('created_at', { ascending: false })
        .limit(clampedLimit);

      if (error || !Array.isArray(data)) {
        if (error) {
          console.warn('[CockpitJobsService] getCheckpointsForThread Supabase error:', error.message);
        }
        return {
          threadId: cleanThreadId,
          mode: 'supabase',
          count: 0,
          parentCount: 0,
          subgraphCount: 0,
          latestCheckpointId: null,
          latestAt: null,
          items: [],
        };
      }

      const items: CockpitCheckpointItem[] = data.map((row: any) => {
        const ns = String(row.checkpoint_ns ?? '');
        const isSubgraph = ns.length > 0;
        const subgraphName = isSubgraph ? ns.split(':')[0] || ns : null;
        return {
          checkpointId: String(row.checkpoint_id),
          parentCheckpointId: row.parent_checkpoint_id ? String(row.parent_checkpoint_id) : null,
          checkpointNs: ns,
          scope: isSubgraph ? 'subgraph' : 'parent',
          subgraphName,
          createdAt: row.created_at || new Date().toISOString(),
        };
      });

      const parentCount = items.filter((i) => i.scope === 'parent').length;
      const subgraphCount = items.filter((i) => i.scope === 'subgraph').length;

      return {
        threadId: cleanThreadId,
        mode: 'supabase',
        count: items.length,
        parentCount,
        subgraphCount,
        latestCheckpointId: items[0]?.checkpointId ?? null,
        latestAt: items[0]?.createdAt ?? null,
        items,
      };
    } catch (err) {
      console.warn('[CockpitJobsService] getCheckpointsForThread error:', err);
      return null;
    }
  }

  public static async getTokenSummary(days = 30, readOnly = false): Promise<TokenUsageSummary> {
    const jobs = await this.listJobs({ limit: 100, readOnly });
    const cutoffMs = Date.now() - days * 24 * 60 * 60 * 1000;
    const recent = jobs.filter((j) => new Date(j.created_at).getTime() >= cutoffMs);

    const byProvider: TokenUsageSummary['byProvider'] = {};
    let tokensIn = 0;
    let tokensOut = 0;
    let estimatedCostUsd = 0;
    let completedJobs = 0;
    let failedJobs = 0;

    for (const j of recent) {
      if (j.status === 'COMPLETED') completedJobs++;
      if (j.status === 'FAILED' || j.status === 'TIMED_OUT') failedJobs++;
      tokensIn += j.tokens_in || 0;
      tokensOut += j.tokens_out || 0;
      estimatedCostUsd += j.estimated_cost_usd || 0;

      const pKey = j.provider_used || j.provider_requested || 'unrecorded';
      if (!byProvider[pKey]) {
        byProvider[pKey] = { jobs: 0, tokensIn: 0, tokensOut: 0, costUsd: 0 };
      }
      byProvider[pKey].jobs += 1;
      byProvider[pKey].tokensIn += j.tokens_in || 0;
      byProvider[pKey].tokensOut += j.tokens_out || 0;
      byProvider[pKey].costUsd += j.estimated_cost_usd || 0;
    }

    return {
      days,
      totalJobs: recent.length,
      completedJobs,
      failedJobs,
      tokensIn,
      tokensOut,
      totalTokens: tokensIn + tokensOut,
      estimatedCostUsd: Number(estimatedCostUsd.toFixed(4)),
      byProvider,
    };
  }

  private static async reconcileStaleJob(job: CockpitJobRecord, readOnly = false): Promise<CockpitJobRecord> {
    if (job.status !== 'QUEUED' && job.status !== 'RUNNING') {
      return job;
    }
    const ageMs = Date.now() - new Date(job.updated_at || job.created_at).getTime();
    if (ageMs < STALE_TIMEOUT_MS) {
      return job;
    }

    const now = new Date().toISOString();
    const msg = 'Timed out after 18 minutes without a completion signal from the runner. Check GitHub Actions logs or retry.';
    if (readOnly) return { ...job, status: 'TIMED_OUT', error_message: msg, completed_at: now };
    const updated = await this.persistPatch(job.id, {
      status: 'TIMED_OUT',
      error_message: msg,
      updated_at: now,
      completed_at: now,
    });

    // Compensating lease recovery: release any stuck IN_PROGRESS topic back to QUEUED
    if (job.job_type === 'GRAPH2_DRAFT' && job.slug) {
      try {
        const rows = await SeoStorageService.fetchTopicQueue({
          statuses: ['IN_PROGRESS'],
          limit: 50,
        });
        const stuck = rows.find((r) => r.slug === job.slug);
        if (stuck) {
          await SeoStorageService.updateTopicQueueStatus(job.slug, {
            status: 'QUEUED',
            lease_expires_at: null,
            decision_reason: `Recovered from timed-out Cockpit job ${job.id} after 18 minutes.`,
          });
        }
      } catch (err) {
        console.warn('[CockpitJobsService] Non-fatal topic lease recovery error:', err);
      }
    }

    return updated || { ...job, status: 'TIMED_OUT', error_message: msg, completed_at: now };
  }

  private static async persistPatch(
    jobId: string,
    patch: Partial<CockpitJobRecord>
  ): Promise<CockpitJobRecord | null> {
    if (hasSupabaseConfig()) {
      try {
        const { data, error } = await supabase
          .from('cockpit_jobs')
          .update(patch)
          .eq('id', jobId)
          .select('*')
          .maybeSingle();

        if (!error && data) {
          return normalizeJobRow(data);
        }
      } catch (err) {
        console.warn('[CockpitJobsService] persistPatch Supabase error:', err);
      }
    }

    const jobs = readLocalJobs();
    const idx = jobs.findIndex((j) => j.id === jobId);
    if (idx < 0) return null;
    jobs[idx] = { ...jobs[idx], ...patch };
    writeLocalJobs(jobs);
    return jobs[idx];
  }
}
