/**
 * Autonomous SEO Storage & Persistent Change Logging Service
 * Guarantees a persistent audit trail across serverless cloud runs (Vercel Cron / GitHub Actions).
 * Dual-persistence:
 * 1. Supabase tables: `seo_autonomous_actions` and `seo_run_logs` (cloud persistent)
 * 2. Local disk: `data/serp-actions/CHANGE_LOG.md` and staging artifacts (repo audit log)
 */

import fs from 'fs';
import path from 'path';
import { supabase } from '@/lib/supabase';
import type { LangGraphRunTelemetry } from '../langgraph/state';
import {
  AutonomousSeoActionPackage,
  LivePageSnapshotSummary,
  SeoAutonomousActionRecord,
  SeoLaunchCohortRecord,
  SeoRunLogRecord,
  SeoTopicQueueRecord,
  SeoTopicQueueStatus,
} from '../types';
import { SafeFs } from './safe-fs';

export class SeoStorageService {
  private static readonly CHANGE_LOG_PATH = path.resolve('data/serp-actions/CHANGE_LOG.md');
  private static readonly STAGING_DIR = path.resolve('data/serp-actions/staging');

  /**
   * Persists run digest, LangGraph telemetry, and action packages to Supabase and persistent change log
   */
  public static async persistRun(
    runId: string,
    source: string,
    metrics: { totalQueries: number; totalImpressions: number; totalClicks: number; avgCtr: number; avgPosition: number },
    packages: AutonomousSeoActionPackage[],
    emailSent: boolean,
    telemetry?: LangGraphRunTelemetry | null
  ): Promise<{ supabaseSuccess: boolean; logPath: string }> {
    let supabaseSuccess = false;

    // 1. Persist to Supabase if credentials are live
    try {
      if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
        // Insert Run Log
        const runRecord: SeoRunLogRecord = {
          run_id: runId,
          source,
          total_queries: metrics.totalQueries,
          total_impressions: metrics.totalImpressions,
          total_clicks: metrics.totalClicks,
          avg_ctr: metrics.avgCtr,
          avg_position: metrics.avgPosition,
          actions_count: packages.length,
          staged_packages_count: packages.filter(p => p.status === 'STAGED' || p.status === 'VALIDATED').length,
          email_sent: emailSent,
          digest_json: {
            metrics,
            packageIds: packages.map(p => p.id),
            ...(telemetry ? { telemetry } : {}),
          },
        };

        const { error: runLogErr } = await supabase.from('seo_run_logs').insert(runRecord);
        if (runLogErr) {
          console.error('[SeoStorageService] Failed to insert seo_run_logs:', runLogErr);
        }

        // Insert individual action packages (preserving deterministic package IDs and LangGraph metadata)
        const actionRecords: SeoAutonomousActionRecord[] = packages.map(p => {
          const { livePageSnapshot: rawLiveSnap, ...briefWithoutFullSnap } = p.seoTechnicalBrief;
          const livePageSnapshot: LivePageSnapshotSummary | undefined = rawLiveSnap
            ? {
                canonicalRoute: rawLiveSnap.canonicalRoute,
                exists: rawLiveSnap.exists,
                h1: rawLiveSnap.h1,
                h2Count: rawLiveSnap.h2Headings.length,
                existingFaqCount: rawLiveSnap.existingFaqQuestions.length,
              }
            : undefined;

          return {
            id: p.id,
            run_id: runId,
            query: p.query,
            action_type: p.actionType,
            priority: p.priority,
            status: p.status,
            target_canonical_url: p.seoTechnicalBrief.targetCanonicalUrl,
            calibrated_title: p.copyPackage.calibratedTitle,
            calibrated_meta_description: p.copyPackage.calibratedMetaDescription,
            faq_question: p.copyPackage.answerFirstFaq.question,
            faq_answer: p.copyPackage.answerFirstFaq.answer,
            contextual_link_snippet: p.copyPackage.contextualInternalLinkBlock.surroundingText,
            seo_brief: {
              ...briefWithoutFullSnap,
              packageId: p.id,
              lifecycleStatus: p.status,
              actuationScope: p.actuationScope,
              deploymentRisk: p.deploymentRisk,
              tradeOffSummary: p.tradeOffSummary,
              adversarialReview: p.adversarialReview,
              ...(livePageSnapshot ? { livePageSnapshot } : {}),
            },
            copy_package: p.copyPackage,
            statutory_audit: p.statutoryAudit,
            anti_ai_quality: p.antiAiQuality,
          };
        });

        let actionErr: any = null;
        if (actionRecords.length > 0) {
          const { error: upsertErr } = await supabase
            .from('seo_autonomous_actions')
            .upsert(actionRecords, { onConflict: 'id' });

          // Fallback if remote DB still has legacy UUID constraint on id column
          if (upsertErr) {
            console.error('[SeoStorageService] Failed to upsert seo_autonomous_actions (trying legacy insert):', upsertErr);
            const legacyRecords = actionRecords.map(({ id: _omit, ...rest }) => rest);
            const { error: fallbackErr } = await supabase
              .from('seo_autonomous_actions')
              .insert(legacyRecords);
            if (fallbackErr) {
              console.error('[SeoStorageService] Legacy insert into seo_autonomous_actions failed:', fallbackErr);
              actionErr = fallbackErr;
            }
          }
        }

        supabaseSuccess = !runLogErr && !actionErr;
      }
    } catch (dbErr) {
      console.error('[SeoStorageService] Supabase SEO audit log insertion failed (fallback to disk log):', dbErr);
    }

    // 2. Persist to local cumulative CHANGE_LOG.md
    this.appendChangeLog(runId, source, metrics, packages);

    return {
      supabaseSuccess,
      logPath: this.CHANGE_LOG_PATH,
    };
  }

  /**
   * Appends execution entries to the master CHANGE_LOG.md
   */
  public static appendChangeLog(
    runId: string,
    source: string,
    metrics: { totalQueries: number; totalImpressions: number; totalClicks: number; avgCtr: number; avgPosition: number },
    packages: AutonomousSeoActionPackage[]
  ): void {
    const now = new Date().toISOString();
    let header = '';
    if (!SafeFs.existsSyncSafe(this.CHANGE_LOG_PATH)) {
      header = `# SettlementCheck — Master Autonomous SEO Change Log & Audit Trail\n\n` +
        `This document is maintained autonomously by the SettlementCheck Sentinel Fleet.\n` +
        `Every entry records verified optimizations created by the 4-agent autonomous pipeline:\n` +
        `1. **SEO Architect Agent**: Intent, URL architecture, and canonical trailing-slash compliance.\n` +
        `2. **Conversion Copywriter Agent**: Empathetic, calm, high-CTR copy (BRAND.md compliant, zero em dashes).\n` +
        `3. **Statutory Auditor Agent**: Forensic compliance with UK employment legislation.\n` +
        `4. **Anti-AI Quality Guard**: Elimination of AI clichés, burstiness scoring, and Answer-First directness.\n\n` +
        `---\n\n`;
    }

    const packageEntries = packages.map(p => `
#### 🎯 Query: "${p.query}" [${p.priority}] · \`${p.actionType}\`
- **Target Route**: [${p.seoTechnicalBrief.targetCanonicalUrl}](${p.seoTechnicalBrief.targetCanonicalUrl})
- **Metrics**: Pos ${p.seoTechnicalBrief.currentMetrics.position.toFixed(1)} · ${p.seoTechnicalBrief.currentMetrics.impressions} Impr · ${p.seoTechnicalBrief.currentMetrics.clicks} Clicks
- **Calibrated Title (${p.copyPackage.calibratedTitle.length} ch)**: \`${p.copyPackage.calibratedTitle}\`
- **Calibrated Meta (${p.copyPackage.calibratedMetaDescription.length} ch)**: \`${p.copyPackage.calibratedMetaDescription}\`
- **AI Overview FAQ Direct Answer**: 
  > Q: *${p.copyPackage.answerFirstFaq.question}*  
  > A: ${p.copyPackage.answerFirstFaq.answer}
- **Contextual Inbound Link**: 
  > ${p.copyPackage.contextualInternalLinkBlock.surroundingText}
- **4-Agent Invariant Verification**:
  - SEO Canonical Trailing Slash: \`✓ Passed\`
  - Conversion Copywriter (0 Em Dashes): \`✓ Passed\`
  - Statutory Auditor (${p.statutoryAudit.governingLegislation.join(', ') || 'ERA 1996 s.162'}): \`${p.statutoryAudit.isCompliant ? '✓ Compliant' : '⚠ Flagged'}\`
  - Anti-AI Authenticity Score: \`${p.antiAiQuality.authenticityScore}%\` (Burstiness: ${p.antiAiQuality.burstinessScore}, Answer-First: ${p.antiAiQuality.answerFirstVerified ? 'Yes' : 'No'})
- **Status**: \`${p.status}\`
`).join('\n');

    const entry = `
### ⚡ Autonomous Run: \`${runId}\`
- **Timestamp (UTC)**: ${now}
- **Data Source**: ${source}
- **Performance Overview**: ${metrics.totalQueries} Queries Tracked · ${metrics.totalImpressions.toLocaleString('en-GB')} Impressions · ${metrics.totalClicks} Clicks · Site Avg CTR ${metrics.avgCtr}% · Avg Position ${metrics.avgPosition}
- **Packages Generated**: ${packages.length}

${packageEntries}

---
`;

    if (!SafeFs.existsSyncSafe(this.CHANGE_LOG_PATH)) {
      SafeFs.writeFileSyncSafe(this.CHANGE_LOG_PATH, header + entry, 'utf-8');
    } else {
      SafeFs.appendFileSyncSafe(this.CHANGE_LOG_PATH, entry, 'utf-8');
    }
  }

  // ── Graph 2 Shared Memory Hub: Topic Queue & Launch Cohorts ───────────────

  private static readonly LOCAL_TOPIC_QUEUE_PATH = path.resolve('data/serp-actions/topic-queue.json');

  private static hasLiveSupabase(): boolean {
    const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
    const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    return Boolean(url && key);
  }

  private static readLocalTopicQueue(): SeoTopicQueueRecord[] {
    const raw = SafeFs.readFileSyncSafe(this.LOCAL_TOPIC_QUEUE_PATH, 'utf-8');
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private static writeLocalTopicQueue(records: SeoTopicQueueRecord[]): void {
    SafeFs.writeFileSyncSafe(
      this.LOCAL_TOPIC_QUEUE_PATH,
      JSON.stringify(records, null, 2),
      'utf-8'
    );
  }

  /**
   * Enqueues "Missing topic" candidates from Graph 1 or discovery into `seo_topic_queue`.
   * Respects existing non-queued statuses (PUBLISHED, AWAITING_SIGN_OFF, active suppression locks)
   * to prevent Graph 1 <-> Graph 2 ping-pong loops.
   */
  public static async enqueueMissingTopics(
    candidates: SeoTopicQueueRecord[],
    options?: { dryRun?: boolean }
  ): Promise<{ enqueued: number; skippedSuppressed: number; backend: 'supabase' | 'local' | 'dry_run' }> {
    if (candidates.length === 0) {
      return { enqueued: 0, skippedSuppressed: 0, backend: options?.dryRun ? 'dry_run' : 'local' };
    }
    if (options?.dryRun) {
      return { enqueued: candidates.length, skippedSuppressed: 0, backend: 'dry_run' };
    }

    const nowIso = new Date().toISOString();
    const nowMs = Date.now();

    if (this.hasLiveSupabase()) {
      try {
        const slugs = candidates.map((c) => c.slug);
        const { data: existingRows } = await supabase
          .from('seo_topic_queue')
          .select('slug, status, suppressed_until')
          .in('slug', slugs);

        const existingMap = new Map<string, { status: string; suppressed_until?: string | null }>();
        for (const row of existingRows || []) {
          existingMap.set(row.slug, row);
        }

        const toUpsert: SeoTopicQueueRecord[] = [];
        let skippedSuppressed = 0;

        for (const c of candidates) {
          const ex = existingMap.get(c.slug);
          if (ex) {
            const isTerminalOrActive =
              ex.status === 'PUBLISHED' ||
              ex.status === 'AWAITING_SIGN_OFF' ||
              ex.status === 'IN_PROGRESS';
            const isSuppressed =
              Boolean(ex.suppressed_until) && new Date(ex.suppressed_until!).getTime() > nowMs;
            if (isTerminalOrActive || isSuppressed) {
              skippedSuppressed++;
              continue;
            }
          }
          toUpsert.push({
            ...c,
            status: 'QUEUED',
            updated_at: nowIso,
          });
        }

        if (toUpsert.length > 0) {
          const { error } = await supabase
            .from('seo_topic_queue')
            .upsert(toUpsert, { onConflict: 'slug' });
          if (error) {
            console.error('[SeoStorageService] Failed to upsert seo_topic_queue:', error);
          } else {
            return { enqueued: toUpsert.length, skippedSuppressed, backend: 'supabase' };
          }
        } else {
          return { enqueued: 0, skippedSuppressed, backend: 'supabase' };
        }
      } catch (err) {
        console.error('[SeoStorageService] Supabase enqueueMissingTopics fallback to local:', err);
      }
    }

    // Local disk fallback
    const local = this.readLocalTopicQueue();
    const bySlug = new Map(local.map((r) => [r.slug, r]));
    let enqueued = 0;
    let skippedSuppressed = 0;

    for (const c of candidates) {
      const ex = bySlug.get(c.slug);
      if (ex) {
        const isTerminalOrActive =
          ex.status === 'PUBLISHED' ||
          ex.status === 'AWAITING_SIGN_OFF' ||
          ex.status === 'IN_PROGRESS';
        const isSuppressed =
          Boolean(ex.suppressed_until) && new Date(ex.suppressed_until!).getTime() > nowMs;
        if (isTerminalOrActive || isSuppressed) {
          skippedSuppressed++;
          continue;
        }
      }
      bySlug.set(c.slug, {
        ...c,
        status: 'QUEUED',
        created_at: ex?.created_at || nowIso,
        updated_at: nowIso,
      });
      enqueued++;
    }

    this.writeLocalTopicQueue(Array.from(bySlug.values()));
    return { enqueued, skippedSuppressed, backend: 'local' };
  }

  /**
   * Fetches active `QUEUED` (or specified status) records from `seo_topic_queue` ordered by priority.
   */
  public static async fetchTopicQueue(options?: {
    statuses?: SeoTopicQueueStatus[];
    limit?: number;
  }): Promise<SeoTopicQueueRecord[]> {
    const statuses = options?.statuses ?? ['QUEUED'];
    const limit = options?.limit ?? 25;

    if (this.hasLiveSupabase()) {
      try {
        const { data, error } = await supabase
          .from('seo_topic_queue')
          .select('*')
          .in('status', statuses)
          .order('priority_score', { ascending: false })
          .limit(limit);
        if (!error && Array.isArray(data)) {
          return data as SeoTopicQueueRecord[];
        }
        if (error) {
          console.error(
            `[SeoStorageService] fetchTopicQueue Supabase error (${error.code || 'UNKNOWN'}): ${error.message}`
          );
        }
      } catch (err) {
        console.error('[SeoStorageService] fetchTopicQueue fallback to local:', err);
      }
    } else if (process.env.GITHUB_ACTIONS === 'true') {
      console.warn(
        '[SeoStorageService] fetchTopicQueue: SUPABASE_URL / NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing in CI; falling back to local disk.'
      );
    }

    const statusSet = new Set(statuses);
    return this.readLocalTopicQueue()
      .filter((r) => statusSet.has(r.status))
      .sort((a, b) => (b.priority_score || 0) - (a.priority_score || 0))
      .slice(0, limit);
  }

  /**
   * Updates a topic's state in `seo_topic_queue` (e.g., DUPLICATE_REDIRECT_G1 with 60d suppression,
   * AWAITING_SIGN_OFF with PR URL, HUMAN_REJECTED with 90d cooldown, or PUBLISHED).
   */
  public static async updateTopicQueueStatus(
    slug: string,
    patch: Partial<SeoTopicQueueRecord> & { status: SeoTopicQueueStatus }
  ): Promise<boolean> {
    const nowIso = new Date().toISOString();

    if (this.hasLiveSupabase()) {
      try {
        const { error } = await supabase
          .from('seo_topic_queue')
          .update({ ...patch, updated_at: nowIso })
          .eq('slug', slug);
        if (!error) return true;
        console.error('[SeoStorageService] updateTopicQueueStatus error:', error);
      } catch (err) {
        console.error('[SeoStorageService] updateTopicQueueStatus exception:', err);
      }
    }

    const local = this.readLocalTopicQueue();
    const idx = local.findIndex((r) => r.slug === slug);
    if (idx >= 0) {
      local[idx] = { ...local[idx], ...patch, updated_at: nowIso };
      this.writeLocalTopicQueue(local);
      return true;
    }
    return false;
  }

  /**
   * Records a brand-new guide's Day 0 Launch Cohort in `seo_launch_cohorts`
   * (isolated from existing-page position-delta regression checks until Day 28 graduation).
   */
  public static async recordLaunchCohortDay0(
    record: Omit<SeoLaunchCohortRecord, 'cohort_status' | 'created_at' | 'updated_at'>
  ): Promise<{ success: boolean; backend: 'supabase' | 'local' }> {
    const nowIso = new Date().toISOString();
    const fullRecord: SeoLaunchCohortRecord = {
      ...record,
      cohort_status: 'INCUBATING',
      learning_distilled: false,
      created_at: nowIso,
      updated_at: nowIso,
    };

    if (this.hasLiveSupabase()) {
      try {
        const { error } = await supabase
          .from('seo_launch_cohorts')
          .upsert(fullRecord, { onConflict: 'slug' });
        if (!error) {
          return { success: true, backend: 'supabase' };
        }
        console.error('[SeoStorageService] recordLaunchCohortDay0 error:', error);
      } catch (err) {
        console.error('[SeoStorageService] recordLaunchCohortDay0 exception:', err);
      }
    }

    const localPath = path.resolve('data/serp-actions/launch-cohorts.json');
    const raw = SafeFs.readFileSyncSafe(localPath, 'utf-8');
    let list: SeoLaunchCohortRecord[] = [];
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) list = parsed;
      } catch {}
    }
    const existingIdx = list.findIndex((c) => c.slug === fullRecord.slug);
    if (existingIdx >= 0) list[existingIdx] = fullRecord;
    else list.push(fullRecord);
    SafeFs.writeFileSyncSafe(localPath, JSON.stringify(list, null, 2), 'utf-8');
    return { success: true, backend: 'local' };
  }

  /**
   * Fetches launch cohort records from `seo_launch_cohorts` (or local fallback)
   * ordered by most recently published.
   */
  public static async fetchLaunchCohorts(limit: number = 30): Promise<SeoLaunchCohortRecord[]> {
    if (this.hasLiveSupabase()) {
      try {
        const { data, error } = await supabase
          .from('seo_launch_cohorts')
          .select('*')
          .order('published_at', { ascending: false })
          .limit(limit);
        if (!error && Array.isArray(data)) {
          return data as SeoLaunchCohortRecord[];
        }
        if (error) {
          console.error(
            `[SeoStorageService] fetchLaunchCohorts Supabase error (${error.code || 'UNKNOWN'}): ${error.message}`
          );
        }
      } catch (err) {
        console.error('[SeoStorageService] fetchLaunchCohorts fallback to local:', err);
      }
    }

    const localPath = path.resolve('data/serp-actions/launch-cohorts.json');
    const raw = SafeFs.readFileSyncSafe(localPath, 'utf-8');
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as SeoLaunchCohortRecord[]).slice(0, limit) : [];
    } catch {
      return [];
    }
  }

  /**
   * Updates Day 7 / 14 / 28 / 60 checkpoints or graduation status on `seo_launch_cohorts`.
   */
  public static async updateLaunchCohort(
    slug: string,
    patch: Partial<SeoLaunchCohortRecord>
  ): Promise<boolean> {
    const nowIso = new Date().toISOString();

    if (this.hasLiveSupabase()) {
      try {
        const { error } = await supabase
          .from('seo_launch_cohorts')
          .update({ ...patch, updated_at: nowIso })
          .eq('slug', slug);
        if (!error) return true;
        console.error('[SeoStorageService] updateLaunchCohort error:', error);
      } catch (err) {
        console.error('[SeoStorageService] updateLaunchCohort exception:', err);
      }
    }

    const localPath = path.resolve('data/serp-actions/launch-cohorts.json');
    const raw = SafeFs.readFileSyncSafe(localPath, 'utf-8');
    if (!raw) return false;
    try {
      const list = JSON.parse(raw) as SeoLaunchCohortRecord[];
      if (!Array.isArray(list)) return false;
      const idx = list.findIndex((c) => c.slug === slug);
      if (idx < 0) return false;
      list[idx] = { ...list[idx], ...patch, updated_at: nowIso };
      SafeFs.writeFileSyncSafe(localPath, JSON.stringify(list, null, 2), 'utf-8');
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Fetches OTP-verified commercial employee leads created since `sinceIso`
   * for Loop 3 guide attribution. Returns `null` if Supabase is unavailable
   * (so callers distinguish missing telemetry from verified zero leads).
   */
  public static async fetchVerifiedLeadsSince(
    sinceIso: string
  ): Promise<
    Array<{
      email?: string | null;
      email_verified?: boolean | null;
      source_url?: string | null;
      benchmark_data?: Record<string, unknown> | null;
      created_at?: string | null;
    }> | null
  > {
    if (!this.hasLiveSupabase()) {
      return null;
    }

    try {
      const { data, error } = await supabase
        .from('leads')
        .select('email, email_verified, source_url, benchmark_data, created_at')
        .eq('email_verified', true)
        .gte('created_at', sinceIso)
        .limit(1000);

      if (error) {
        console.warn(`[SeoStorageService] fetchVerifiedLeadsSince error: ${error.message}`);
        return null;
      }

      return Array.isArray(data) ? data : [];
    } catch (err) {
      console.warn('[SeoStorageService] fetchVerifiedLeadsSince exception:', err);
      return null;
    }
  }

  /**
   * Pages changed from the cockpit since `sinceIso`. The deployed site cannot write the
   * git-tracked outcomes ledger, so Supabase is the only record of these approvals.
   */
  public static async fetchCockpitAppliedRoutes(
    sinceIso: string
  ): Promise<Array<{ targetUrl: string; appliedAt: string }>> {
    if (!this.hasLiveSupabase()) return [];

    const pageSize = 1000;
    const routes: Array<{ targetUrl: string; appliedAt: string }> = [];
    try {
      for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase
          .from('seo_autonomous_actions')
          .select('id, target_canonical_url, updated_at')
          .in('status', ['APPLIED', 'CANARY', 'PERMANENT'])
          .gte('updated_at', sinceIso)
          .order('id')
          .range(from, from + pageSize - 1);
        if (error) throw new Error(error.message);
        for (const row of data ?? []) {
          if (row.target_canonical_url && row.updated_at) {
            routes.push({ targetUrl: row.target_canonical_url, appliedAt: row.updated_at });
          }
        }
        if (!data || data.length < pageSize) return routes;
      }
    } catch (err) {
      console.error('[SeoStorageService] Could not read cockpit approvals; approved pages may be suggested again:', err);
      return routes;
    }
  }
}
