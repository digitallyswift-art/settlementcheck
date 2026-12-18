/**
 * Autonomous SEO Degradation Watchdog & Self-Healing Rollback Worker
 *
 * Evaluates every live SEO change against a CLEAN post-change window of live GSC data
 * (the last 7 complete days after the change, see `gsc-window-metrics.ts`):
 *   - Runtime overlays (Cockpit APPLIED / CANARY / PERMANENT packages): auto-rollback on severe regression.
 *   - Auto-merged source PRs (ledger entries with `actuation: 'SOURCE_PR'`): marked
 *     REVERT_RECOMMENDED and surfaced as revert candidates (a human merges the revert PR).
 *
 * Governance thresholds (28-day-equivalent metrics vs Day 0 baseline):
 *   - Alert:    rank worse by >= 15%, OR impressions down >= 20% (without a rank gain),
 *               OR CTR down >= 15% relative (>= 50 window impressions).
 *   - Rollback: rank worse by >= 25%, OR impressions down >= 30% (without a rank gain),
 *               OR CTR down >= 30% relative with clicks also down (>= 100 window impressions).
 *   - No decision before 7 complete post-change days exist (plus GSC data lag).
 *   - Missing baseline or absent-from-GSC data is reported as DATA_MISSING, never HEALTHY.
 *   - Canary graduation: >= 14 days, measured, and no regression -> PERMANENT.
 */

import { AgenticWorker, OutcomesLedgerEntry, SeoMetricSnapshot } from '../types';
import { SeoActuatorService, AppliedSeoRecord } from '../services/seo-actuator-service';
import { SeoOutcomesLedger } from '../services/seo-outcomes-ledger';
import { GscWindowCache, resolvePostChangeWindow } from '../services/gsc-window-metrics';
import { supabase } from '@/lib/supabase';

export interface SeoDegradationWatchdogInput {
  autoRollbackEnabled?: boolean;
  /** Test hook: 28-day-equivalent current metrics by query (bypasses the live GSC window). */
  simulatedCurrentMetricsByQuery?: Record<
    string,
    { position: number; impressions: number; clicks: number; ctr: number }
  >;
  now?: number;
}

export type WatchdogAction =
  | 'HEALTHY'
  | 'OBSERVING'
  | 'DATA_MISSING'
  | 'GRADUATED_TO_PERMANENT'
  | 'REGRESSION_ALERT'
  | 'AUTO_ROLLED_BACK'
  | 'REVERT_RECOMMENDED';

export interface PackageRegressionAudit {
  packageId: string;
  query: string;
  targetCanonicalUrl: string;
  actuation: 'RUNTIME_OVERLAY' | 'SOURCE_PR';
  previousStatus: string;
  newStatus: string;
  baselinePosition: number;
  currentPosition: number;
  positionDropPercent: number;
  baselineImpressions: number;
  currentImpressions: number;
  impressionDropPercent: number;
  baselineCtr: number;
  currentCtr: number;
  ctrDropPercent: number;
  windowImpressions: number | null;
  measurementWindow: string | null;
  daysSinceApplied: number;
  actionTaken: WatchdogAction;
  alertMessage?: string;
}

export interface RevertCandidate {
  packageId: string;
  query: string;
  targetCanonicalUrl: string;
  commitSha: string | null;
  files: string[];
  reason: string;
}

export interface SeoDegradationWatchdogReport {
  runId: string;
  timestamp: string;
  activePackagesEvaluated: number;
  sourcePrEntriesEvaluated: number;
  healthyCount: number;
  observingCount: number;
  dataMissingCount: number;
  graduatedToPermanentCount: number;
  alertsTriggered: number;
  autoRollbacksTriggered: number;
  revertRecommendedCount: number;
  revertCandidates: RevertCandidate[];
  audits: PackageRegressionAudit[];
}

interface MetricComparison {
  positionDropPercent: number;
  impressionDropPercent: number;
  ctrDropPercent: number;
  isSevere: boolean;
  isModerate: boolean;
  reasons: string[];
}

export class SeoDegradationWatchdog {
  public static readonly ALERT_RANK_DROP_PCT = 15;
  public static readonly AUTO_ROLLBACK_RANK_DROP_PCT = 25;
  public static readonly ALERT_IMPR_DROP_PCT = 20;
  public static readonly AUTO_ROLLBACK_IMPR_DROP_PCT = 30;
  public static readonly ALERT_CTR_DROP_PCT = 15;
  public static readonly AUTO_ROLLBACK_CTR_DROP_PCT = 30;
  public static readonly MIN_WINDOW_IMPRESSIONS_FOR_CTR_ALERT = 50;
  public static readonly MIN_WINDOW_IMPRESSIONS_FOR_CTR_ROLLBACK = 100;
  public static readonly ROLLING_WINDOW_DAYS = 7;
  public static readonly CANARY_GRADUATION_DAYS = 14;

  public static compareMetrics(
    baseline: SeoMetricSnapshot,
    current: SeoMetricSnapshot,
    windowImpressions: number | null
  ): MetricComparison {
    const round1 = (n: number) => Math.round(n * 10) / 10;
    // Higher GSC position number = worse rank (Pos 10 -> Pos 15 is a 50% drop)
    const positionDropPercent = round1(((current.position - baseline.position) / baseline.position) * 100);
    const impressionDropPercent = round1(((baseline.impressions - current.impressions) / baseline.impressions) * 100);
    const ctrDropPercent = baseline.ctr > 0 ? round1(((baseline.ctr - current.ctr) / baseline.ctr) * 100) : 0;
    const rankImproved = positionDropPercent <= -15;
    const winImpr = windowImpressions ?? 0;
    const reasons: string[] = [];

    const severeRank = positionDropPercent >= this.AUTO_ROLLBACK_RANK_DROP_PCT;
    const severeImpr = !rankImproved && impressionDropPercent >= this.AUTO_ROLLBACK_IMPR_DROP_PCT;
    const severeCtr =
      winImpr >= this.MIN_WINDOW_IMPRESSIONS_FOR_CTR_ROLLBACK &&
      ctrDropPercent >= this.AUTO_ROLLBACK_CTR_DROP_PCT &&
      current.clicks < baseline.clicks;

    const moderateRank = positionDropPercent >= this.ALERT_RANK_DROP_PCT;
    const moderateImpr = !rankImproved && impressionDropPercent >= this.ALERT_IMPR_DROP_PCT;
    const moderateCtr =
      winImpr >= this.MIN_WINDOW_IMPRESSIONS_FOR_CTR_ALERT && ctrDropPercent >= this.ALERT_CTR_DROP_PCT;

    if (severeRank || moderateRank) reasons.push(`rank ${positionDropPercent}% worse`);
    if (severeImpr || moderateImpr) reasons.push(`impressions -${impressionDropPercent}%`);
    if (severeCtr || moderateCtr) reasons.push(`CTR -${ctrDropPercent}%`);

    return {
      positionDropPercent,
      impressionDropPercent,
      ctrDropPercent,
      isSevere: severeRank || severeImpr || severeCtr,
      isModerate: moderateRank || moderateImpr || moderateCtr,
      reasons,
    };
  }

  private static validBaseline(b: Partial<SeoMetricSnapshot> | undefined | null): SeoMetricSnapshot | null {
    if (!b) return null;
    const position = Number(b.position);
    const impressions = Number(b.impressions);
    if (!Number.isFinite(position) || position <= 0) return null;
    if (!Number.isFinite(impressions) || impressions <= 0) return null;
    const clicks = Number.isFinite(Number(b.clicks)) ? Number(b.clicks) : 0;
    const ctr = Number.isFinite(Number(b.ctr)) ? Number(b.ctr) : (clicks / impressions) * 100;
    return { position, impressions, clicks, ctr };
  }

  /**
   * Resolves the current 28-day-equivalent metrics for a change from the clean rolling
   * post-change window. Returns a status when no measurement is possible.
   */
  private static async measureCurrent(
    query: string,
    targetUrl: string,
    appliedAt: string | undefined,
    cache: GscWindowCache,
    now: number,
    simulatedMap?: SeoDegradationWatchdogInput['simulatedCurrentMetricsByQuery']
  ): Promise<
    | { kind: 'measured'; current: SeoMetricSnapshot; windowImpressions: number | null; window: string | null }
    | { kind: 'observing' | 'data_missing'; reason: string; window: string | null }
  > {
    const simulated = simulatedMap?.[query] || simulatedMap?.[query.toLowerCase().trim()];
    if (simulated) {
      return { kind: 'measured', current: simulated, windowImpressions: simulated.impressions, window: 'simulated' };
    }
    if (!appliedAt) return { kind: 'data_missing', reason: 'No appliedAt timestamp recorded.', window: null };

    const window = resolvePostChangeWindow(appliedAt, { rollingDays: this.ROLLING_WINDOW_DAYS, now });
    if (!window) {
      return { kind: 'observing', reason: `Fewer than ${this.ROLLING_WINDOW_DAYS} complete post-change days in GSC.`, window: null };
    }
    const label = `${window.startDate}..${window.endDate}`;
    const { snapshot, raw, unavailable } = await cache.getSnapshot(window, query, targetUrl);
    if (unavailable) return { kind: 'data_missing', reason: 'Live GSC unavailable.', window: label };
    if (!snapshot || !raw) {
      return { kind: 'data_missing', reason: 'Query/page absent from live GSC in the post-change window.', window: label };
    }
    return { kind: 'measured', current: snapshot, windowImpressions: raw.impressions, window: label };
  }

  public static async evaluateActivePackages(
    input?: SeoDegradationWatchdogInput
  ): Promise<SeoDegradationWatchdogReport> {
    const now = input?.now ?? Date.now();
    const runId = `seo_watchdog_${now}`;
    const timestamp = new Date(now).toISOString();
    const autoRollback = input?.autoRollbackEnabled !== false;
    const cache = new GscWindowCache();

    const allPackages = await SeoActuatorService.getAllPackages();
    const activePackages = allPackages.filter(
      p => p.status === 'APPLIED' || p.status === 'CANARY' || p.status === 'PERMANENT'
    );

    const audits: PackageRegressionAudit[] = [];
    for (const pkg of activePackages) {
      audits.push(await this.auditRuntimePackage(pkg, cache, autoRollback, now, input?.simulatedCurrentMetricsByQuery));
    }

    // Auto-merged source PRs tracked only in the outcomes ledger
    const ledger = await SeoOutcomesLedger.getLedger();
    const sourcePrEntries = ledger.filter(
      e =>
        e.actuation === 'SOURCE_PR' &&
        SeoOutcomesLedger.resolveSource(e) === 'live' &&
        e.status === 'APPLIED'
    );
    const revertCandidates: RevertCandidate[] = [];
    for (const entry of sourcePrEntries) {
      const audit = await this.auditSourcePrEntry(entry, cache, now, input?.simulatedCurrentMetricsByQuery);
      audits.push(audit);
      if (audit.actionTaken === 'REVERT_RECOMMENDED') {
        revertCandidates.push({
          packageId: entry.packageId,
          query: entry.query,
          targetCanonicalUrl: entry.targetUrl,
          commitSha: entry.commitSha || null,
          files: entry.files || [],
          reason: audit.alertMessage || 'Severe post-change regression',
        });
      }
    }

    const count = (a: WatchdogAction) => audits.filter(x => x.actionTaken === a).length;
    return {
      runId,
      timestamp,
      activePackagesEvaluated: activePackages.length,
      sourcePrEntriesEvaluated: sourcePrEntries.length,
      healthyCount: count('HEALTHY'),
      observingCount: count('OBSERVING'),
      dataMissingCount: count('DATA_MISSING'),
      graduatedToPermanentCount: count('GRADUATED_TO_PERMANENT'),
      alertsTriggered: count('REGRESSION_ALERT'),
      autoRollbacksTriggered: count('AUTO_ROLLED_BACK'),
      revertRecommendedCount: count('REVERT_RECOMMENDED'),
      revertCandidates,
      audits,
    };
  }

  private static baseAudit(
    fields: Pick<PackageRegressionAudit, 'packageId' | 'query' | 'targetCanonicalUrl' | 'actuation' | 'previousStatus' | 'daysSinceApplied'>,
    baseline: SeoMetricSnapshot | null
  ): PackageRegressionAudit {
    return {
      ...fields,
      newStatus: fields.previousStatus,
      baselinePosition: baseline?.position ?? 0,
      currentPosition: 0,
      positionDropPercent: 0,
      baselineImpressions: baseline?.impressions ?? 0,
      currentImpressions: 0,
      impressionDropPercent: 0,
      baselineCtr: baseline?.ctr ?? 0,
      currentCtr: 0,
      ctrDropPercent: 0,
      windowImpressions: null,
      measurementWindow: null,
      actionTaken: 'DATA_MISSING',
    };
  }

  private static daysSince(iso: string | undefined, now: number): number {
    if (!iso) return 0;
    const t = new Date(iso).getTime();
    return Number.isNaN(t) ? 0 : Math.max(0, Math.floor((now - t) / (24 * 60 * 60 * 1000)));
  }

  private static async auditRuntimePackage(
    pkg: AppliedSeoRecord,
    cache: GscWindowCache,
    autoRollback: boolean,
    now: number,
    simulatedMap?: SeoDegradationWatchdogInput['simulatedCurrentMetricsByQuery']
  ): Promise<PackageRegressionAudit> {
    const baseline = this.validBaseline({ position: pkg.position, impressions: pkg.impressions, clicks: pkg.clicks, ctr: pkg.ctr });
    const daysSinceApplied = this.daysSince(pkg.appliedAt, now);
    const audit = this.baseAudit(
      {
        packageId: pkg.id,
        query: pkg.query,
        targetCanonicalUrl: pkg.targetCanonicalUrl,
        actuation: 'RUNTIME_OVERLAY',
        previousStatus: pkg.status,
        daysSinceApplied,
      },
      baseline
    );

    if (!baseline) {
      audit.alertMessage = 'No real Day 0 baseline recorded; cannot evaluate (no default substituted).';
      return audit;
    }

    const measured = await this.measureCurrent(pkg.query, pkg.targetCanonicalUrl, pkg.appliedAt, cache, now, simulatedMap);
    audit.measurementWindow = measured.window;
    if (measured.kind !== 'measured') {
      audit.actionTaken = measured.kind === 'observing' ? 'OBSERVING' : 'DATA_MISSING';
      audit.alertMessage = measured.reason;
      return audit;
    }

    const cmp = this.compareMetrics(baseline, measured.current, measured.windowImpressions);
    Object.assign(audit, {
      currentPosition: measured.current.position,
      currentImpressions: measured.current.impressions,
      currentCtr: measured.current.ctr,
      positionDropPercent: cmp.positionDropPercent,
      impressionDropPercent: cmp.impressionDropPercent,
      ctrDropPercent: cmp.ctrDropPercent,
      windowImpressions: measured.windowImpressions,
    });

    if (cmp.isSevere) {
      audit.alertMessage = `CRITICAL REGRESSION (${cmp.reasons.join(', ')}): Pos ${baseline.position.toFixed(1)} -> ${measured.current.position.toFixed(1)} over ${measured.window}.${autoRollback ? ' Auto-reverted to baseline.' : ''}`;
      if (autoRollback) {
        const res = await SeoActuatorService.rollbackPackage(pkg.id, { reason: audit.alertMessage, markAsRolledBack: true });
        if (!res.success) {
          console.error(`[SeoDegradationWatchdog] Rollback failed for ${pkg.id}:`, res.error);
          audit.actionTaken = 'REGRESSION_ALERT';
          audit.alertMessage += ` Rollback FAILED: ${res.error}`;
          return audit;
        }
        await SeoOutcomesLedger.updateEntryStatus(pkg.id, 'ROLLED_BACK', audit.alertMessage);
        audit.newStatus = 'ROLLED_BACK';
        audit.actionTaken = 'AUTO_ROLLED_BACK';
      } else {
        audit.actionTaken = 'REGRESSION_ALERT';
      }
      return audit;
    }

    if (cmp.isModerate) {
      audit.actionTaken = 'REGRESSION_ALERT';
      audit.alertMessage = `REGRESSION WARNING (${cmp.reasons.join(', ')}) over ${measured.window}. Monitor in Cockpit.`;
      return audit;
    }

    if (pkg.status === 'CANARY' && daysSinceApplied >= this.CANARY_GRADUATION_DAYS) {
      if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
        const { error } = await supabase
          .from('seo_autonomous_actions')
          .update({ status: 'PERMANENT' })
          .eq('id', pkg.id);
        if (error) {
          console.error(`[SeoDegradationWatchdog] Canary graduation update failed for ${pkg.id}:`, error);
          audit.actionTaken = 'HEALTHY';
          audit.alertMessage = `Canary graduation deferred: Supabase update failed (${error.message}).`;
          return audit;
        }
      } else {
        console.warn('[SeoDegradationWatchdog] Supabase not configured; canary graduation not persisted.');
      }
      audit.newStatus = 'PERMANENT';
      audit.actionTaken = 'GRADUATED_TO_PERMANENT';
      return audit;
    }

    audit.actionTaken = 'HEALTHY';
    return audit;
  }

  private static async auditSourcePrEntry(
    entry: OutcomesLedgerEntry,
    cache: GscWindowCache,
    now: number,
    simulatedMap?: SeoDegradationWatchdogInput['simulatedCurrentMetricsByQuery']
  ): Promise<PackageRegressionAudit> {
    const baseline = entry.baselineMissing ? null : this.validBaseline(entry.baseline);
    const audit = this.baseAudit(
      {
        packageId: entry.packageId,
        query: entry.query,
        targetCanonicalUrl: entry.targetUrl,
        actuation: 'SOURCE_PR',
        previousStatus: entry.status,
        daysSinceApplied: this.daysSince(entry.appliedAt, now),
      },
      baseline
    );

    if (!baseline) {
      audit.alertMessage = 'No real Day 0 baseline recorded for this auto-merged change; cannot evaluate.';
      return audit;
    }

    const measured = await this.measureCurrent(entry.query, entry.targetUrl, entry.appliedAt, cache, now, simulatedMap);
    audit.measurementWindow = measured.window;
    if (measured.kind !== 'measured') {
      audit.actionTaken = measured.kind === 'observing' ? 'OBSERVING' : 'DATA_MISSING';
      audit.alertMessage = measured.reason;
      return audit;
    }

    const cmp = this.compareMetrics(baseline, measured.current, measured.windowImpressions);
    Object.assign(audit, {
      currentPosition: measured.current.position,
      currentImpressions: measured.current.impressions,
      currentCtr: measured.current.ctr,
      positionDropPercent: cmp.positionDropPercent,
      impressionDropPercent: cmp.impressionDropPercent,
      ctrDropPercent: cmp.ctrDropPercent,
      windowImpressions: measured.windowImpressions,
    });

    if (cmp.isSevere) {
      audit.alertMessage = `CRITICAL REGRESSION after auto-merged commit ${entry.commitSha ? entry.commitSha.slice(0, 7) : '(unknown SHA)'} (${cmp.reasons.join(', ')}) over ${measured.window}. Revert PR recommended.`;
      await SeoOutcomesLedger.updateEntryStatus(entry.packageId, 'REVERT_RECOMMENDED', audit.alertMessage);
      audit.newStatus = 'REVERT_RECOMMENDED';
      audit.actionTaken = 'REVERT_RECOMMENDED';
      return audit;
    }
    if (cmp.isModerate) {
      audit.actionTaken = 'REGRESSION_ALERT';
      audit.alertMessage = `REGRESSION WARNING after auto-merged change (${cmp.reasons.join(', ')}) over ${measured.window}.`;
      return audit;
    }
    audit.actionTaken = 'HEALTHY';
    return audit;
  }
}

export const seoDegradationWatchdogWorker: AgenticWorker<
  SeoDegradationWatchdogInput | undefined,
  SeoDegradationWatchdogReport
> = {
  name: 'Autonomous SEO Degradation Watchdog Worker',
  description:
    'Measures applied SEO changes against a clean 7-day post-change GSC window (rank, impressions, CTR). Rolls back runtime overlays on severe regression, recommends revert PRs for auto-merged source changes, reports DATA_MISSING instead of assuming health, and graduates 14-day canaries.',
  permittedTools: [],
  execute: async (input?: SeoDegradationWatchdogInput): Promise<SeoDegradationWatchdogReport> => {
    return SeoDegradationWatchdog.evaluateActivePackages(input);
  },
};
