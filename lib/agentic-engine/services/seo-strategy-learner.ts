/**
 * SEO Strategy Learner & Bayesian Weight Optimiser
 * SettlementCheck Autonomous Agentic Engine
 *
 * Analyzes the longitudinal SEO outcomes ledger to compute statistical win rates,
 * rank improvement distributions, and click deltas per strategy type
 * (CONTENT_DEPTH_UPGRADE, STATUTORY_COMPARISON_TABLE, DIGITAL_PR_PITCH, etc.).
 * Returns a structured learning profile and actionable directives for the master orchestrator.
 */

import path from 'path';
import { SafeFs } from './safe-fs';
import {
  LearnedStrategyProfile,
  StrategyPerformanceStats,
  OutcomesLedgerEntry,
  SeoActionType,
} from '../types';
import { SeoOutcomesLedger } from './seo-outcomes-ledger';

export class SeoStrategyLearner {
  private static readonly WEIGHTS_PATH = path.resolve('data/serp-actions/learned-strategy-weights.json');
  private static inMemoryProfile: LearnedStrategyProfile | null = null;

  /** Cached profiles older than this are recomputed from the ledger. */
  public static readonly MAX_PROFILE_AGE_MS = 24 * 60 * 60 * 1000;
  /** A strategy's weight only moves away from neutral once it has outcomes on this many distinct pages. */
  public static readonly MIN_DISTINCT_PAGES_FOR_WEIGHT = 2;

  // Base fallback strategies recognized by the system
  public static readonly KNOWN_STRATEGIES: SeoActionType[] = [
    'CONTENT_DEPTH_UPGRADE',
    'STATUTORY_COMPARISON_TABLE',
    'DIGITAL_PR_PITCH',
    'INTERNAL_LINK_BOOST',
    'META_RECALIBRATION',
    'STATUTORY_CASE_STUDY',
    'IN_PROSE_INTERNAL_LINK',
    'CONTENT_GAP_BRIEF',
  ];

  /**
   * Retrieves current learned strategy profile, computing from outcomes ledger if not yet cached on disk.
   */
  public static async getLearnedProfile(): Promise<LearnedStrategyProfile> {
    if (this.inMemoryProfile && this.isFresh(this.inMemoryProfile)) {
      return this.inMemoryProfile;
    }

    const raw = SafeFs.readFileSyncSafe(this.WEIGHTS_PATH, 'utf-8');
    if (raw) {
      try {
        const parsed: LearnedStrategyProfile = JSON.parse(raw);
        // Profiles written before provenance tracking (no `learnableOutcomes`) were trained on
        // seed fixtures and must be recomputed, as must any profile older than 24h.
        if (
          parsed &&
          parsed.strategyWeights &&
          Object.keys(parsed.strategyWeights).length > 0 &&
          typeof parsed.learnableOutcomes === 'number' &&
          this.isFresh(parsed)
        ) {
          this.inMemoryProfile = parsed;
          return parsed;
        }
      } catch (err) {
        console.warn('[SeoStrategyLearner] Parsing error for learned weights:', err);
      }
    }

    return this.refreshFromLedger();
  }

  /** Recomputes the learned profile from the current ledger and persists it. */
  public static async refreshFromLedger(ledger?: OutcomesLedgerEntry[]): Promise<LearnedStrategyProfile> {
    const entries = ledger ?? (await SeoOutcomesLedger.getLedger());
    const computed = this.computeStrategyWeights(entries);
    this.saveLearnedProfileSafe(computed);
    return computed;
  }

  private static isFresh(profile: LearnedStrategyProfile): boolean {
    const generated = new Date(profile.generatedAt).getTime();
    return Number.isFinite(generated) && Date.now() - generated < this.MAX_PROFILE_AGE_MS;
  }

  /**
   * Computes statistical win rates, rank improvement %, and learned weights from ledger entries.
   * Only learning-eligible entries (live provenance, real Day 0 baseline, >= 1 clean post-change
   * checkpoint, or a real rollback) are counted. Strategies without eligible outcomes on at least
   * `MIN_DISTINCT_PAGES_FOR_WEIGHT` pages keep a neutral 1.0 weight.
   */
  public static computeStrategyWeights(ledger: OutcomesLedgerEntry[]): LearnedStrategyProfile {
    const strategyBuckets = new Map<string, OutcomesLedgerEntry[]>();
    const excludedFromLearning: Record<string, number> = {};

    // Initialise buckets for all known strategies
    for (const strat of this.KNOWN_STRATEGIES) {
      strategyBuckets.set(strat, []);
    }

    // Group learning-eligible ledger entries by strategy
    let learnableOutcomes = 0;
    for (const entry of ledger) {
      const eligibility = SeoOutcomesLedger.learningEligibility(entry);
      if (!eligibility.eligible) {
        excludedFromLearning[eligibility.reason] = (excludedFromLearning[eligibility.reason] || 0) + 1;
        continue;
      }
      learnableOutcomes++;
      const s = entry.strategy || 'META_RECALIBRATION';
      const list = strategyBuckets.get(s) || [];
      list.push(entry);
      strategyBuckets.set(s, list);
    }

    const strategyStatsRecord: Record<string, StrategyPerformanceStats> = {};
    const strategyWeightsRecord: Record<string, number> = {};

    let bestStrategy: SeoActionType | string = 'CONTENT_DEPTH_UPGRADE';
    let highestWinRate = -1;
    let worstStrategy: SeoActionType | string = 'IN_PROSE_INTERNAL_LINK';
    let lowestWinRate = 999;

    strategyBuckets.forEach((entries, stratKey) => {
      const sampleCount = entries.length;
      let wins = 0;
      let steady = 0;
      let neutrals = 0;
      let regressions = 0;
      let rollbacks = 0;
      let totalRankImprovement = 0;
      let totalClickDelta = 0;

      for (const e of entries) {
        totalRankImprovement += e.rankImprovementPct || 0;
        totalClickDelta += e.clickDelta || 0;

        switch (e.overallOutcome) {
          case 'CONFIRMED_UPLIFT':
            wins++;
            break;
          case 'STEADY_TRACKING':
            steady++;
            break;
          case 'REGRESSION_ALERT':
            regressions++;
            break;
          case 'ROLLED_BACK':
            rollbacks++;
            break;
          case 'NEUTRAL':
          default:
            neutrals++;
            break;
        }
      }

      const completed = wins + steady + neutrals + regressions + rollbacks;
      // Effective win rate rewards full uplifts at 100% and steady tracking at 50%
      const rawWinRate = completed > 0 ? ((wins + 0.5 * steady) / completed) * 100 : 50.0;
      const winRatePct = Number(rawWinRate.toFixed(1));

      const avgRankImprovementPct = sampleCount > 0 ? Number((totalRankImprovement / sampleCount).toFixed(2)) : 0;
      const avgClickDelta = sampleCount > 0 ? Number((totalClickDelta / sampleCount).toFixed(1)) : 0;
      const distinctPages = new Set(entries.map(e => SeoOutcomesLedger.normaliseUrl(e.targetUrl))).size;

      // Business outcome: verified-lead delta (28-day equivalent) where lead telemetry exists.
      const leadDeltas: number[] = [];
      for (const e of entries) {
        const cp = SeoOutcomesLedger.latestCleanCheckpoint(e);
        if (
          cp &&
          typeof cp.verifiedLeads28dEq === 'number' &&
          typeof e.baselineVerifiedLeads === 'number'
        ) {
          leadDeltas.push(cp.verifiedLeads28dEq - e.baselineVerifiedLeads);
        }
      }
      const avgVerifiedLeadDelta =
        leadDeltas.length > 0
          ? Number((leadDeltas.reduce((a, b) => a + b, 0) / leadDeltas.length).toFixed(2))
          : null;

      // Statistical confidence level based on longitudinal sample volume and page diversity
      let confidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'EMERGING' = 'EMERGING';
      if (sampleCount >= 5 && distinctPages >= 3) confidence = 'HIGH';
      else if (sampleCount >= 3 && distinctPages >= this.MIN_DISTINCT_PAGES_FOR_WEIGHT) confidence = 'MEDIUM';
      else if (sampleCount >= 1) confidence = 'LOW';

      // Weight multiplier formula: Base 1.0, adjusted by win rate and average rank uplift.
      // Scales between 0.40 (deprioritised) and 2.40 (strongly favoured).
      // Neutral 1.0 until the strategy has real outcomes on enough distinct pages (no invented priors).
      let calculatedWeight = 1.0;
      if (sampleCount > 0 && distinctPages >= this.MIN_DISTINCT_PAGES_FOR_WEIGHT) {
        const winComponent = ((winRatePct - 50) / 50) * 0.7; // -0.7 to +0.7
        const rankComponent = Math.min(0.7, Math.max(-0.5, (avgRankImprovementPct / 100) * 0.8));
        // Leads outrank clicks and rank: each extra verified lead per 28 days is worth +0.25 (capped).
        const leadComponent =
          avgVerifiedLeadDelta === null ? 0 : Math.min(0.8, Math.max(-0.4, avgVerifiedLeadDelta * 0.25));
        calculatedWeight = Math.max(
          0.4,
          Math.min(2.4, Number((1.0 + winComponent + rankComponent + leadComponent).toFixed(2)))
        );
      }

      // Generate actionable UK English recommendation
      let recommendation = '';
      if (sampleCount === 0) {
        recommendation = 'No live outcomes yet. Neutral weight (1.0); selection falls back to rule-based defaults.';
      } else if (distinctPages < this.MIN_DISTINCT_PAGES_FOR_WEIGHT) {
        recommendation = `Only ${sampleCount} outcome(s) on ${distinctPages} page. Neutral weight held until outcomes exist on ${this.MIN_DISTINCT_PAGES_FOR_WEIGHT}+ distinct pages.`;
      } else if (winRatePct >= 80 && avgRankImprovementPct > 15) {
        recommendation = `High statistical win rate (${winRatePct}%) with +${avgRankImprovementPct}% average rank improvement. Prioritise as primary intervention for striking-distance commercial queries.`;
      } else if (winRatePct >= 60) {
        recommendation = `Consistent solid performer (${winRatePct}% win rate, +${avgRankImprovementPct}% rank improvement). Reliable secondary strategy.`;
      } else if (regressions > 0 || winRatePct < 40) {
        recommendation = `Underperforming or regression risk (${regressions} regression alerts, ${winRatePct}% win rate). Deprioritise in favour of deeper content upgrades.`;
      } else {
        recommendation = `Neutral tracking (${winRatePct}% win rate). Requires pairing with interactive tools or statutory comparison data to achieve breakout uplift.`;
      }

      strategyStatsRecord[stratKey] = {
        strategy: stratKey,
        sampleCount,
        wins,
        steady,
        neutrals,
        regressions,
        rollbacks,
        winRatePct,
        avgRankImprovementPct,
        avgClickDelta,
        avgVerifiedLeadDelta,
        weight: calculatedWeight,
        confidence,
        recommendation,
      };

      strategyWeightsRecord[stratKey] = calculatedWeight;

      if (sampleCount > 0 && winRatePct > highestWinRate) {
        highestWinRate = winRatePct;
        bestStrategy = stratKey;
      }
      if (sampleCount > 0 && winRatePct < lowestWinRate) {
        lowestWinRate = winRatePct;
        worstStrategy = stratKey;
      }
    });

    // Identify preferred and deprioritised strategies
    const sortedByWeight = Object.entries(strategyWeightsRecord).sort(([, a], [, b]) => b - a);
    const preferredStrategies = sortedByWeight.filter(([, w]) => w >= 1.15).map(([s]) => s);
    const deprioritizedStrategies = sortedByWeight.filter(([, w]) => w <= 0.85).map(([s]) => s);

    const hasEvidence = highestWinRate >= 0;
    const guidance: string[] = hasEvidence
      ? [
          `Best observed strategy: ${bestStrategy} (weight ${strategyWeightsRecord[bestStrategy] ?? 1.0}x, ${strategyStatsRecord[bestStrategy]?.sampleCount ?? 0} live outcome(s), confidence ${strategyStatsRecord[bestStrategy]?.confidence ?? 'EMERGING'}).`,
          `Weakest observed strategy: ${worstStrategy} (weight ${strategyWeightsRecord[worstStrategy] ?? 1.0}x).`,
          `Rule-based routing still applies: STATUTORY_COMPARISON_TABLE for tax/PILON queries (s.403 vs s.402D ITEPA 2003).`,
        ]
      : [
          `No learning-eligible live outcomes yet (${ledger.length} ledger entries, all excluded: ${JSON.stringify(excludedFromLearning)}). All weights neutral; strategy selection uses rule-based defaults only.`,
        ];

    const profile: LearnedStrategyProfile = {
      generatedAt: new Date().toISOString(),
      totalOutcomesAnalysed: ledger.length,
      learnableOutcomes,
      excludedFromLearning,
      topPerformingStrategy: bestStrategy,
      lowestPerformingStrategy: worstStrategy,
      strategyWeights: strategyWeightsRecord,
      strategies: strategyStatsRecord,
      orchestratorDirectives: {
        preferredStrategies,
        deprioritizedStrategies,
        guidance,
      },
    };

    return profile;
  }

  /**
   * Retrieves weight multiplier for a specific strategy
   */
  public static async getStrategyWeight(strategy: SeoActionType | string): Promise<number> {
    const profile = await this.getLearnedProfile();
    return profile.strategyWeights[strategy] || 1.0;
  }

  /**
   * Recommends the optimal strategy type for an opportunity, factoring in learned statistical win rates.
   */
  public static async recommendOptimalStrategy(input: {
    query: string;
    position: number;
    targetUrl: string;
    lockTitleByPolicy?: boolean;
  }): Promise<SeoActionType> {
    const profile = await this.getLearnedProfile();
    const qLower = input.query.toLowerCase();
    const pos = input.position;
    const isLockedTitle = Boolean(input.lockTitleByPolicy);

    // Rule 1: Tax, PILON, or statutory exemption queries
    if (qLower.includes('tax') || qLower.includes('30000') || qLower.includes('30,000') || qLower.includes('pilon')) {
      const tableWeight = profile.strategyWeights['STATUTORY_COMPARISON_TABLE'] || 1.0;
      if (tableWeight >= 1.0) {
        return 'STATUTORY_COMPARISON_TABLE';
      }
    }

    // Rule 2: Page 1 queries (Pos <= 8.5)
    if (pos <= 8.5) {
      if (isLockedTitle) {
        // When title is locked to preserve canonical equity, prefer high-weight additive depth
        return (profile.strategyWeights['CONTENT_DEPTH_UPGRADE'] || 1.0) >= 1.0
          ? 'CONTENT_DEPTH_UPGRADE'
          : 'STATUTORY_CASE_STUDY';
      }
      return 'META_RECALIBRATION';
    }

    // Rule 3: Striking distance queries (Pos 8.6 - 20.0)
    // Compare weights of top candidate strategies
    const depthWeight = profile.strategyWeights['CONTENT_DEPTH_UPGRADE'] || 1.3;
    const prWeight = profile.strategyWeights['DIGITAL_PR_PITCH'] || 1.0;

    const isDisputeOrMoJQuery =
      qLower.includes('tribunal') ||
      qLower.includes('backlog') ||
      qLower.includes('delay') ||
      qLower.includes('average payout') ||
      qLower.includes('index');

    if (isDisputeOrMoJQuery && prWeight >= depthWeight * 0.9) {
      return 'DIGITAL_PR_PITCH';
    }

    // Default to top performing strategy (CONTENT_DEPTH_UPGRADE)
    return 'CONTENT_DEPTH_UPGRADE';
  }

  /**
   * Saves learned profile safely to disk
   */
  private static saveLearnedProfileSafe(profile: LearnedStrategyProfile): void {
    this.inMemoryProfile = profile;
    SafeFs.writeFileSyncSafe(this.WEIGHTS_PATH, JSON.stringify(profile, null, 2), 'utf-8');
  }
}
