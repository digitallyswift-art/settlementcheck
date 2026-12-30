/**
 * Deterministic Stage 2 SEO Opportunity Portfolio Selector
 *
 * Replaces raw impression-sorted query picking with:
 * - Brand & banned US terminology exclusion
 * - 28-day per-canonical-page cooldown enforcement against SeoOutcomesLedger
 * - Live page inspection (noindex & metadata/body awareness)
 * - Canonical page rollup (max 1 pick per canonical URL per run)
 * - Own-data empirical CTR curve with Bayesian sample-size shrinkage
 * - Explicit page-level diagnosis (closing the pos 8.6-10.4 gap)
 * - Balanced slot portfolio (2 Snippet, 2 Edge/Striking, 1 Recovery/Other, 1 Exploration)
 *   with max 1 core money page ('/' or '/calculator/') and a strict quality floor.
 */

import { SeoArchitectAgent, SeoAuditContext } from '../agents/seo-architect-agent';
import { normalizeCanonicalPath } from '../guardrails/seo-blast-radius-guard';
import { readLivePage } from '../tools/live-page-reader';
import { LivePageSnapshot, OutcomesLedgerEntry, QueryClusterProfile } from '../types';
import { GscQueryRow } from './gsc-client';
import { SeoOutcomesLedger } from './seo-outcomes-ledger';
import { SeoStorageService } from './seo-storage-service';
import { SeoPolicyRegistry } from './seo-policy-registry';

export type OpportunityDiagnosis =
  | 'SNIPPET_UNDERPERFORMER'
  | 'EDGE_OF_PAGE_1'
  | 'STRIKING_DISTANCE'
  | 'ZERO_CLICK_SERP';

export type PortfolioSlotType =
  | 'SNIPPET'
  | 'EDGE_STRIKING'
  | 'RECOVERY_OTHER'
  | 'EXPLORATION';

export type ExclusionReason =
  | 'BRAND_QUERY'
  | 'BANNED_US_TERM'
  | 'COOLDOWN_28D'
  | 'NOINDEX_PAGE'
  | 'LOCKED_TITLE_CONFLICT'
  | 'BELOW_QUALITY_FLOOR'
  | 'HEALTHY_NO_ACTION_NEEDED'
  | 'CORE_MONEY_PAGE_CAP'
  | 'POSITION_OUT_OF_RANGE';

export interface CtrCurveBucket {
  label: string;
  minPos: number;
  maxPos: number;
  priorCtrPct: number;
  impressions: number;
  clicks: number;
  empiricalCtrPct: number;
  expectedCtrPct: number;
}

export interface OwnDataCtrCurve {
  buckets: CtrCurveBucket[];
  getExpectedCtrPct: (position: number) => number;
}

export interface PageOpportunityCandidate {
  canonicalRoute: string;
  canonicalUrl: string;
  isCoreMoneyPage: boolean;
  primaryQuery: string;
  totalImpressions: number;
  totalClicks: number;
  observedCtrPct: number;
  expectedCtrPct: number;
  weightedPosition: number;
  diagnosis: OpportunityDiagnosis;
  confidenceWeight: number;
  rawClickUpside: number;
  opportunityScore: number;
  queryClusterProfile: QueryClusterProfile;
  livePage?: LivePageSnapshot;
  supportingQueries: GscQueryRow[];
}

export interface SelectedPageOpportunity extends PageOpportunityCandidate {
  slotType: PortfolioSlotType;
  selectionRank: number;
}

export interface ExcludedOpportunityRecord {
  identifier: string;
  canonicalRoute?: string;
  reason: ExclusionReason;
  detail: string;
  impressions: number;
  position: number;
}

export interface OpportunitySelectionOptions {
  limit?: number;
  cooldownDays?: number;
  shrinkageK?: number;
  minPageImpressions?: number;
  minOpportunityScore?: number;
  maxCoreMoneyPages?: number;
  now?: Date;
  ledgerEntries?: Array<Pick<OutcomesLedgerEntry, 'targetUrl' | 'appliedAt'>>;
  readPage?: (route: string) => LivePageSnapshot;
  resolveRoute?: (query: string, page?: string) => string;
}

export interface OpportunitySelectionResult {
  selected: SelectedPageOpportunity[];
  excluded: ExcludedOpportunityRecord[];
  ctrCurve: OwnDataCtrCurve;
  stats: {
    rawRows: number;
    cleanedRows: number;
    uniquePagesEvaluated: number;
    qualifiedCandidates: number;
    selectedCount: number;
    excludedCount: number;
  };
}

export const CORE_MONEY_ROUTES = new Set(['/', '/calculator/']);
export const BRAND_QUERY_REGEX = /\bsettlement\s*check\b|settlementcheck/i;
export const BANNED_US_TERM_REGEX = /\b(severance|at-will|attorney|layoff|labor court)\b/i;

const CTR_BUCKET_DEFS: Array<{ label: string; minPos: number; maxPos: number; priorCtrPct: number }> = [
  { label: '1.0-1.5', minPos: 1.0, maxPos: 1.5, priorCtrPct: 22.0 },
  { label: '1.5-2.5', minPos: 1.5, maxPos: 2.5, priorCtrPct: 14.0 },
  { label: '2.5-3.5', minPos: 2.5, maxPos: 3.5, priorCtrPct: 9.5 },
  { label: '3.5-5.5', minPos: 3.5, maxPos: 5.5, priorCtrPct: 6.5 },
  { label: '5.5-8.5', minPos: 5.5, maxPos: 8.5, priorCtrPct: 4.0 },
  { label: '8.5-10.5', minPos: 8.5, maxPos: 10.5, priorCtrPct: 2.5 },
  { label: '10.5-15.5', minPos: 10.5, maxPos: 15.5, priorCtrPct: 1.4 },
  { label: '15.5-20.5', minPos: 15.5, maxPos: 20.5, priorCtrPct: 0.8 },
  { label: '20.5+', minPos: 20.5, maxPos: Infinity, priorCtrPct: 0.4 },
];

const CTR_PRIOR_WEIGHT = 50;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Computes SettlementCheck's own empirical CTR curve by position bucket
 * with mild prior smoothing so sparse buckets remain stable while own GSC data dominates.
 */
export function buildOwnDataCtrCurve(rows: GscQueryRow[]): OwnDataCtrCurve {
  const accumulators = CTR_BUCKET_DEFS.map(def => ({
    ...def,
    impressions: 0,
    clicks: 0,
  }));

  for (const r of rows) {
    if (!r || r.impressions <= 0 || r.position <= 0) continue;
    const bucket =
      accumulators.find(b => r.position >= b.minPos && r.position < b.maxPos) ||
      accumulators[accumulators.length - 1];
    bucket.impressions += Math.max(0, r.impressions);
    bucket.clicks += Math.max(0, r.clicks);
  }

  const buckets: CtrCurveBucket[] = accumulators.map(b => {
    const empiricalCtrPct = b.impressions > 0 ? (b.clicks / b.impressions) * 100 : b.priorCtrPct;
    const expectedCtrPct =
      ((b.clicks + CTR_PRIOR_WEIGHT * (b.priorCtrPct / 100)) / (b.impressions + CTR_PRIOR_WEIGHT)) *
      100;

    return {
      label: b.label,
      minPos: b.minPos,
      maxPos: b.maxPos,
      priorCtrPct: b.priorCtrPct,
      impressions: b.impressions,
      clicks: b.clicks,
      empiricalCtrPct: Number(empiricalCtrPct.toFixed(2)),
      expectedCtrPct: Number(expectedCtrPct.toFixed(2)),
    };
  });

  const getExpectedCtrPct = (position: number): number => {
    if (!Number.isFinite(position) || position <= 0) {
      return buckets[0].expectedCtrPct;
    }
    const clampedPos = Math.max(1.0, position);
    const match =
      buckets.find(b => clampedPos >= b.minPos && clampedPos < b.maxPos) ||
      buckets[buckets.length - 1];
    return match.expectedCtrPct;
  };

  return {
    buckets,
    getExpectedCtrPct,
  };
}

/**
 * Sample-size confidence shrinkage weight: impressions / (impressions + K).
 * Prevents small-sample flukes (e.g. 40 impressions) from outranking high-confidence pages.
 */
export function computeConfidenceWeight(impressions: number, shrinkageK = 200): number {
  if (!Number.isFinite(impressions) || impressions <= 0) return 0;
  if (shrinkageK <= 0) return 1;
  return impressions / (impressions + shrinkageK);
}

/**
 * Checks whether a canonical route was already modified within the cooldown window (default 28 days).
 */
export function isRouteInCooldown(
  canonicalRoute: string,
  ledger: Array<Pick<OutcomesLedgerEntry, 'targetUrl' | 'appliedAt'>>,
  now: Date = new Date(),
  cooldownDays = 28
): boolean {
  const normRoute = normalizeCanonicalPath(canonicalRoute);
  const cooldownMs = cooldownDays * DAY_MS;
  const nowMs = now.getTime();

  for (const entry of ledger) {
    if (!entry?.targetUrl || !entry?.appliedAt) continue;
    if (normalizeCanonicalPath(entry.targetUrl) !== normRoute) continue;
    const appliedMs = new Date(entry.appliedAt).getTime();
    if (Number.isNaN(appliedMs)) continue;
    const elapsedMs = nowMs - appliedMs;
    if (elapsedMs >= 0 && elapsedMs < cooldownMs) {
      return true;
    }
  }

  return false;
}

export class SeoOpportunitySelector {
  /**
   * Selects a balanced, deduplicated, quality-floored portfolio of page-level SEO opportunities.
   */
  public static async selectOpportunities(
    rows: GscQueryRow[],
    options: OpportunitySelectionOptions = {}
  ): Promise<OpportunitySelectionResult> {
    const limit = options.limit ?? 6;
    const cooldownDays = options.cooldownDays ?? 28;
    const shrinkageK = options.shrinkageK ?? 200;
    const minPageImpressions = options.minPageImpressions ?? 40;
    const minOpportunityScore = options.minOpportunityScore ?? 1.5;
    const maxCoreMoneyPages = options.maxCoreMoneyPages ?? 1;
    const now = options.now ?? new Date();
    const readPageFn = options.readPage ?? ((route: string) => readLivePage(route));
    const resolveRouteFn =
      options.resolveRoute ??
      ((query: string, page?: string) =>
        SeoArchitectAgent.resolveCanonicalRoute(
          query,
          SeoArchitectAgent.classifyIntent(query),
          page
        ));

    const excluded: ExcludedOpportunityRecord[] = [];
    const cleanedRows: GscQueryRow[] = [];

    // Step 1: Clean & exclude brand queries and banned US terminology
    for (const r of rows) {
      if (!r || !r.query || r.impressions <= 0) continue;
      const q = r.query.trim();
      if (!q) continue;

      if (BRAND_QUERY_REGEX.test(q)) {
        excluded.push({
          identifier: q,
          reason: 'BRAND_QUERY',
          detail: `Excluded brand query "${q}" from non-brand SEO opportunity selection.`,
          impressions: r.impressions,
          position: r.position,
        });
        continue;
      }

      if (BANNED_US_TERM_REGEX.test(q)) {
        excluded.push({
          identifier: q,
          reason: 'BANNED_US_TERM',
          detail: `Excluded query "${q}" containing banned US employment terminology.`,
          impressions: r.impressions,
          position: r.position,
        });
        continue;
      }

      cleanedRows.push({
        ...r,
        query: q,
      });
    }

    // Step 2: Build SettlementCheck's own empirical CTR curve
    const ctrCurve = buildOwnDataCtrCurve(cleanedRows);

    // Step 3: Roll up [query, page] rows to canonical page
    const byRoute = new Map<string, GscQueryRow[]>();
    for (const r of cleanedRows) {
      const resolved = resolveRouteFn(r.query, r.page);
      const canonicalRoute = normalizeCanonicalPath(resolved);
      const list = byRoute.get(canonicalRoute) || [];
      list.push(r);
      byRoute.set(canonicalRoute, list);
    }

    const cooldownStart = new Date(now.getTime() - cooldownDays * DAY_MS).toISOString();
    const ledger = options.ledgerEntries ?? [
      ...(await SeoOutcomesLedger.getLedger()),
      ...(await SeoStorageService.fetchCockpitAppliedRoutes(cooldownStart)),
    ];
    const qualifiedCandidates: PageOpportunityCandidate[] = [];

    // Step 4-7: Evaluate each unique canonical page
    const sortedRoutes = Array.from(byRoute.keys()).sort();
    for (const canonicalRoute of sortedRoutes) {
      const pageRows = byRoute.get(canonicalRoute) || [];
      const sortedQueries = [...pageRows].sort(
        (a, b) =>
          b.impressions - a.impressions ||
          b.clicks - a.clicks ||
          a.query.localeCompare(b.query)
      );

      const primaryRow = sortedQueries[0];
      const primaryQuery = primaryRow.query;
      const canonicalUrl = `${SeoArchitectAgent.DOMAIN}${canonicalRoute}`;

      const totalImpressions = pageRows.reduce((acc, r) => acc + Math.max(0, r.impressions), 0);
      const totalClicks = pageRows.reduce((acc, r) => acc + Math.max(0, r.clicks), 0);
      const observedCtrPct =
        totalImpressions > 0 ? Number(((totalClicks / totalImpressions) * 100).toFixed(2)) : 0;
      const weightedPosNumerator = pageRows.reduce(
        (acc, r) => acc + Math.max(1, r.position) * Math.max(0, r.impressions),
        0
      );
      const weightedPosition =
        totalImpressions > 0
          ? Number((weightedPosNumerator / totalImpressions).toFixed(2))
          : Number(primaryRow.position.toFixed(2));

      // Check 28-day cooldown
      if (isRouteInCooldown(canonicalRoute, ledger, now, cooldownDays)) {
        excluded.push({
          identifier: primaryQuery,
          canonicalRoute,
          reason: 'COOLDOWN_28D',
          detail: `Canonical route ${canonicalRoute} is within its ${cooldownDays}-day post-change cooldown window.`,
          impressions: totalImpressions,
          position: weightedPosition,
        });
        continue;
      }

      // Check live page noindex status
      const livePage = readPageFn(canonicalRoute);
      if (livePage.exists && livePage.isNoIndex) {
        excluded.push({
          identifier: primaryQuery,
          canonicalRoute,
          reason: 'NOINDEX_PAGE',
          detail: `Canonical route ${canonicalRoute} has robots noindex enabled on live page.`,
          impressions: totalImpressions,
          position: weightedPosition,
        });
        continue;
      }

      // Check position bounds
      if (weightedPosition < 1.0 || weightedPosition > 20.0) {
        excluded.push({
          identifier: primaryQuery,
          canonicalRoute,
          reason: 'POSITION_OUT_OF_RANGE',
          detail: `Weighted position ${weightedPosition.toFixed(1)} is outside actionable range (1.0-20.0).`,
          impressions: totalImpressions,
          position: weightedPosition,
        });
        continue;
      }

      const expectedCtrPct = ctrCurve.getExpectedCtrPct(weightedPosition);

      // Diagnose page
      const isInfoOrBenchmark =
        /how much|average|typical|worth|what is|how to|can an employer|what happens|tax free|pilon|protected conversation|without prejudice|acas|gov|cap/i.test(
          primaryQuery
        ) || canonicalRoute.startsWith('/guides/');

      let diagnosis: OpportunityDiagnosis | null = null;
      if (
        (weightedPosition <= 8.0 && totalClicks === 0 && totalImpressions >= 40 && isInfoOrBenchmark) ||
        (weightedPosition <= 5.0 && totalClicks === 0 && totalImpressions >= 50)
      ) {
        diagnosis = 'ZERO_CLICK_SERP';
      } else if (weightedPosition < 8.0 && observedCtrPct < expectedCtrPct * 0.8) {
        diagnosis = 'SNIPPET_UNDERPERFORMER';
      } else if (weightedPosition >= 8.0 && weightedPosition <= 12.0) {
        diagnosis = 'EDGE_OF_PAGE_1';
      } else if (weightedPosition > 12.0 && weightedPosition <= 20.0) {
        diagnosis = 'STRIKING_DISTANCE';
      }

      if (!diagnosis) {
        excluded.push({
          identifier: primaryQuery,
          canonicalRoute,
          reason: 'HEALTHY_NO_ACTION_NEEDED',
          detail: `Page at pos ${weightedPosition.toFixed(1)} has healthy CTR (${observedCtrPct}% vs ${expectedCtrPct}% expected).`,
          impressions: totalImpressions,
          position: weightedPosition,
        });
        continue;
      }

      // Locked-title conflict check for snippet rewrites
      const routePolicies = SeoPolicyRegistry.getPoliciesForContext(canonicalRoute);
      const lowerPrimary = primaryQuery.toLowerCase();
      const hitsProhibitedPhrase = routePolicies.some(p =>
        (p.prohibitedPhrases || []).some(ph => lowerPrimary.includes(ph.toLowerCase()))
      );
      if (
        diagnosis === 'SNIPPET_UNDERPERFORMER' &&
        (SeoPolicyRegistry.isRouteTitleLocked(canonicalRoute, primaryQuery, primaryQuery) ||
          hitsProhibitedPhrase)
      ) {
        excluded.push({
          identifier: primaryQuery,
          canonicalRoute,
          reason: 'LOCKED_TITLE_CONFLICT',
          detail: `Route ${canonicalRoute} has a locked title policy conflict for "${primaryQuery}".`,
          impressions: totalImpressions,
          position: weightedPosition,
        });
        continue;
      }

      // Confidence shrinkage & raw click upside
      const confidenceWeight = computeConfidenceWeight(totalImpressions, shrinkageK);
      let rawClickUpside = 0;

      if (diagnosis === 'SNIPPET_UNDERPERFORMER') {
        const ctrGapRate = Math.max(0.005, (expectedCtrPct - observedCtrPct) / 100);
        rawClickUpside = totalImpressions * ctrGapRate;
      } else if (diagnosis === 'EDGE_OF_PAGE_1') {
        const targetCtrPct = ctrCurve.getExpectedCtrPct(5.0);
        const gainRate = Math.max(0.015, (targetCtrPct - observedCtrPct) / 100);
        rawClickUpside = totalImpressions * gainRate;
      } else if (diagnosis === 'STRIKING_DISTANCE') {
        const targetCtrPct = ctrCurve.getExpectedCtrPct(7.5);
        const gainRate = Math.max(0.01, (targetCtrPct - observedCtrPct) / 100);
        rawClickUpside = totalImpressions * gainRate * 0.75;
      } else {
        // ZERO_CLICK_SERP
        rawClickUpside = totalImpressions * Math.max(0.012, expectedCtrPct / 100) * 0.65;
      }

      const opportunityScore = Number((rawClickUpside * confidenceWeight).toFixed(3));

      // Quality floor
      if (totalImpressions < minPageImpressions || opportunityScore < minOpportunityScore) {
        excluded.push({
          identifier: primaryQuery,
          canonicalRoute,
          reason: 'BELOW_QUALITY_FLOOR',
          detail: `Below quality floor (impressions=${totalImpressions}, score=${opportunityScore}, minImpr=${minPageImpressions}, minScore=${minOpportunityScore}).`,
          impressions: totalImpressions,
          position: weightedPosition,
        });
        continue;
      }

      const queryClusterProfile: QueryClusterProfile = {
        targetPage: canonicalUrl,
        primaryAnchorQuery: primaryQuery,
        primaryAnchorImpressions: primaryRow.impressions,
        strikingDistanceCandidates: sortedQueries
          .filter(r => r.position >= 8.0 && r.position <= 20.0)
          .map(r => r.query)
          .slice(0, 5),
        longTailVariants: sortedQueries
          .slice(1)
          .map(r => r.query)
          .slice(0, 8),
        totalClusterImpressions: totalImpressions,
        totalClusterClicks: totalClicks,
      };

      qualifiedCandidates.push({
        canonicalRoute,
        canonicalUrl,
        isCoreMoneyPage: CORE_MONEY_ROUTES.has(canonicalRoute),
        primaryQuery,
        totalImpressions,
        totalClicks,
        observedCtrPct,
        expectedCtrPct,
        weightedPosition,
        diagnosis,
        confidenceWeight: Number(confidenceWeight.toFixed(4)),
        rawClickUpside: Number(rawClickUpside.toFixed(3)),
        opportunityScore,
        queryClusterProfile,
        livePage,
        supportingQueries: sortedQueries,
      });
    }

    // Sort qualified candidates deterministically by shrunk opportunityScore desc
    qualifiedCandidates.sort(
      (a, b) =>
        b.opportunityScore - a.opportunityScore ||
        b.totalImpressions - a.totalImpressions ||
        a.canonicalRoute.localeCompare(b.canonicalRoute)
    );

    // Step 8: Balanced slot-based portfolio selection (max 1 pick per route, max 1 core money page)
    const selected: SelectedPageOpportunity[] = [];
    const selectedRoutes = new Set<string>();
    let coreMoneySelected = 0;

    const canSelect = (cand: PageOpportunityCandidate): boolean => {
      if (selected.length >= limit) return false;
      if (selectedRoutes.has(cand.canonicalRoute)) return false;
      if (cand.isCoreMoneyPage && coreMoneySelected >= maxCoreMoneyPages) return false;
      return true;
    };

    const pickCandidate = (cand: PageOpportunityCandidate, slotType: PortfolioSlotType): void => {
      selectedRoutes.add(cand.canonicalRoute);
      if (cand.isCoreMoneyPage) coreMoneySelected++;
      selected.push({
        ...cand,
        slotType,
        selectionRank: selected.length + 1,
      });
    };

    const fillSlot = (
      slotType: PortfolioSlotType,
      maxSlots: number,
      predicate: (c: PageOpportunityCandidate) => boolean
    ): void => {
      let filled = 0;
      for (const cand of qualifiedCandidates) {
        if (filled >= maxSlots || selected.length >= limit) break;
        if (canSelect(cand) && predicate(cand)) {
          pickCandidate(cand, slotType);
          filled++;
        }
      }
    };

    // 1) 2 Snippet Underperformer slots
    fillSlot('SNIPPET', 2, c => c.diagnosis === 'SNIPPET_UNDERPERFORMER');

    // 2) 2 Edge-of-Page-1 / Striking Distance slots
    fillSlot(
      'EDGE_STRIKING',
      2,
      c => c.diagnosis === 'EDGE_OF_PAGE_1' || c.diagnosis === 'STRIKING_DISTANCE'
    );

    // 3) 1 Recovery / Other slot (ZERO_CLICK_SERP first, then any remaining qualified candidate)
    fillSlot('RECOVERY_OTHER', 1, c => c.diagnosis === 'ZERO_CLICK_SERP');
    if (selected.filter(s => s.slotType === 'RECOVERY_OTHER').length === 0) {
      fillSlot('RECOVERY_OTHER', 1, () => true);
    }

    // 4) 1 Exploration slot (prefer an underrepresented diagnosis if available, else highest score)
    const representedDiagnoses = new Set(selected.map(s => s.diagnosis));
    fillSlot('EXPLORATION', 1, c => !representedDiagnoses.has(c.diagnosis));
    if (selected.filter(s => s.slotType === 'EXPLORATION').length === 0) {
      fillSlot('EXPLORATION', 1, () => true);
    }

    // 5) Backfill up to limit only if qualified candidates remain (still obeying quality floor & core money cap)
    if (selected.length < limit) {
      fillSlot('EXPLORATION', limit - selected.length, () => true);
    }

    // Record core money candidates blocked solely by CORE_MONEY_PAGE_CAP
    for (const cand of qualifiedCandidates) {
      if (!selectedRoutes.has(cand.canonicalRoute) && cand.isCoreMoneyPage && coreMoneySelected >= maxCoreMoneyPages) {
        excluded.push({
          identifier: cand.primaryQuery,
          canonicalRoute: cand.canonicalRoute,
          reason: 'CORE_MONEY_PAGE_CAP',
          detail: `Core money route ${cand.canonicalRoute} capped (max ${maxCoreMoneyPages} core money page per run).`,
          impressions: cand.totalImpressions,
          position: cand.weightedPosition,
        });
      }
    }

    return {
      selected,
      excluded,
      ctrCurve,
      stats: {
        rawRows: rows.length,
        cleanedRows: cleanedRows.length,
        uniquePagesEvaluated: byRoute.size,
        qualifiedCandidates: qualifiedCandidates.length,
        selectedCount: selected.length,
        excludedCount: excluded.length,
      },
    };
  }

  /**
   * Converts a selected page-level portfolio opportunity into the downstream SeoAuditContext
   * consumed by SeoArchitectAgent and ConversionCopywriterAgent.
   */
  public static toSeoAuditContext(pick: SelectedPageOpportunity): SeoAuditContext {
    return {
      query: pick.primaryQuery,
      impressions: pick.totalImpressions,
      clicks: pick.totalClicks,
      position: pick.weightedPosition,
      ctr: pick.observedCtrPct,
      targetUrl: pick.canonicalUrl,
      queryClusterProfile: pick.queryClusterProfile,
      targetPageExistingH1: pick.livePage?.h1 || undefined,
      livePageSnapshot: pick.livePage?.exists ? pick.livePage : undefined,
    };
  }
}
