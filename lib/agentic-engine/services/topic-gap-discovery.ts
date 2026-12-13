/**
 * Graph 1 -> Graph 2 Missing Topic Discovery & Route-Fit Scorer
 *
 * Solves the "Always-Mapped" failure mode where Graph 1 tries to cram missing
 * UK topics onto generic fallback routes ('/', '/calculator/', '/guides/').
 *
 * Evaluates GSC query rows against the live site index (`buildSiteTopicIndex()`),
 * computes a deterministic Route Fit Confidence Score (0.0 - 1.0), filters out
 * brand & banned US terms, clusters related missing queries, and produces
 * deduplicated `SeoTopicQueueRecord` items ready for `seo_topic_queue`.
 */

import { SeoArchitectAgent } from '../agents/seo-architect-agent';
import { normalizeCanonicalPath } from '../guardrails/seo-blast-radius-guard';
import { buildSiteTopicIndex } from '../tools/live-page-reader';
import {
  checkTopicDuplicate,
  computeTokenOverlap,
  tokenizeTopic,
} from '../tools/topic-dedupe-checker';
import type { SeoTopicQueueRecord, SiteTopicIndexEntry } from '../types';
import type { GscQueryRow } from './gsc-client';
import { BANNED_US_TERM_REGEX, BRAND_QUERY_REGEX } from './seo-opportunity-selector';

const GENERIC_FALLBACK_ROUTES = new Set(['/', '/calculator/', '/calculators/', '/guides/']);

const HIGH_COMMERCIAL_INTENT_REGEX =
  /\b(tax|pilon|penp|garden leave|bonus|commission|share|equity|tupe|maternity|redundancy|pip|grievance|sick|disability|withdraw|counter|negotiate|solicitor|fee|tribunal|breach|covenant|reference|clawback|pension)\b/i;

export interface MissingTopicDiscoveryOptions {
  minImpressions?: number;
  maxRouteFitScore?: number;
  maxCandidates?: number;
  runId?: string;
  siteIndex?: SiteTopicIndexEntry[];
  existingQueue?: SeoTopicQueueRecord[];
}

export interface MissingTopicDiscoveryResult {
  candidates: SeoTopicQueueRecord[];
  evaluatedRows: number;
  skippedBrandOrUs: number;
  skippedWellMapped: number;
  skippedDuplicates: number;
}

/**
 * Generates a clean kebab-case guide slug from a UK search query.
 */
export function slugifyTopicQuery(query: string): string {
  const cleaned = query
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  const parts = cleaned.split('-').filter(Boolean).slice(0, 7);
  return parts.join('-') || 'uk-settlement-agreement-guide';
}

/**
 * Computes how well an existing canonical route actually matches a query's intent (0.0 - 1.0).
 * Generic fallback routes ('/', '/calculator/', '/guides/') are capped at 0.35 for specific
 * multi-word topics so missing topics are surfaced cleanly to Graph 2.
 */
export function computeRouteFitScore(
  query: string,
  resolvedRoute: string,
  siteIndexMap: Map<string, SiteTopicIndexEntry>
): number {
  const normRoute = normalizeCanonicalPath(resolvedRoute);
  const queryTokens = tokenizeTopic(query);

  // Broad generic queries (e.g. "settlement agreement") or explicit calculator queries
  // mapped to existing calculator routes are already well-served — never queue as new guides.
  if (queryTokens.size === 0) {
    return 1.0;
  }
  if (
    /\b(calculator|calculate|estimator)\b/i.test(query) &&
    (normRoute === '/calculator/' || normRoute.startsWith('/calculators/'))
  ) {
    return 1.0;
  }

  const page = siteIndexMap.get(normRoute);
  if (!page) {
    return 0.0;
  }

  const pageTokens = tokenizeTopic(
    `${page.slug} ${page.title || ''} ${page.h1 || ''} ${page.h2Headings.join(' ')}`
  );
  const overlap = computeTokenOverlap(queryTokens, pageTokens);

  if (GENERIC_FALLBACK_ROUTES.has(normRoute)) {
    return Number(Math.min(0.35, overlap).toFixed(3));
  }

  return overlap;
}

function estimateLeadValueScore(query: string): number {
  return HIGH_COMMERCIAL_INTENT_REGEX.test(query) ? 1.5 : 1.0;
}

export class TopicGapDiscoveryService {
  /**
   * Scans GSC rows and identifies genuine "Missing topic" candidates for Graph 2.
   */
  public static discoverMissingTopicsFromGsc(
    rows: GscQueryRow[],
    options: MissingTopicDiscoveryOptions = {}
  ): MissingTopicDiscoveryResult {
    const minImpressions = options.minImpressions ?? 30;
    const maxRouteFitScore = options.maxRouteFitScore ?? 0.45;
    const maxCandidates = options.maxCandidates ?? 5;
    const siteIndex = options.siteIndex ?? buildSiteTopicIndex();
    const existingQueue = options.existingQueue ?? [];

    const siteIndexMap = new Map<string, SiteTopicIndexEntry>(
      siteIndex.map((entry) => [normalizeCanonicalPath(entry.canonicalRoute), entry])
    );

    let skippedBrandOrUs = 0;
    let skippedWellMapped = 0;
    let skippedDuplicates = 0;

    // Group unmapped queries by proposed slug so variants roll up into one topic candidate
    const clusters = new Map<
      string,
      {
        primaryQuery: string;
        primaryImpressions: number;
        supportingQueries: Set<string>;
        impressions: number;
        clicks: number;
        fallbackRoute: string;
        bestFitScore: number;
      }
    >();

    for (const row of rows) {
      if (!row?.query) continue;
      const q = row.query.trim();
      if (!q || row.impressions < minImpressions) continue;

      if (BRAND_QUERY_REGEX.test(q) || BANNED_US_TERM_REGEX.test(q)) {
        skippedBrandOrUs++;
        continue;
      }

      const intent = SeoArchitectAgent.classifyIntent(q);
      const resolvedRoute = normalizeCanonicalPath(
        SeoArchitectAgent.resolveCanonicalRoute(q, intent, row.page)
      );
      const fitScore = computeRouteFitScore(q, resolvedRoute, siteIndexMap);

      if (fitScore >= maxRouteFitScore) {
        skippedWellMapped++;
        continue;
      }

      const slug = slugifyTopicQuery(q);
      const existing = clusters.get(slug);
      if (existing) {
        existing.supportingQueries.add(q);
        existing.impressions += Math.max(0, row.impressions);
        existing.clicks += Math.max(0, row.clicks);
        if (row.impressions > existing.primaryImpressions) {
          existing.primaryQuery = q;
          existing.primaryImpressions = row.impressions;
          existing.fallbackRoute = resolvedRoute;
        }
        existing.bestFitScore = Math.min(existing.bestFitScore, fitScore);
      } else {
        clusters.set(slug, {
          primaryQuery: q,
          primaryImpressions: row.impressions,
          supportingQueries: new Set([q]),
          impressions: Math.max(0, row.impressions),
          clicks: Math.max(0, row.clicks),
          fallbackRoute: resolvedRoute,
          bestFitScore: fitScore,
        });
      }
    }

    const candidates: SeoTopicQueueRecord[] = [];

    clusters.forEach((cluster, slug) => {
      const dedupe = checkTopicDuplicate(slug, cluster.primaryQuery, {
        siteIndex,
        queueRecords: existingQueue,
      });

      if (dedupe.isDuplicate) {
        skippedDuplicates++;
        return;
      }

      const leadValueScore = estimateLeadValueScore(cluster.primaryQuery);
      const priorityScore = Number(
        (cluster.impressions * leadValueScore * (1 - cluster.bestFitScore * 0.5)).toFixed(2)
      );

      candidates.push({
        slug,
        primary_query: cluster.primaryQuery,
        supporting_queries: Array.from(cluster.supportingQueries).slice(0, 10),
        source: 'graph1_gap',
        fallback_route: cluster.fallbackRoute,
        route_fit_score: cluster.bestFitScore,
        impressions_28d: cluster.impressions,
        clicks_28d: cluster.clicks,
        lead_value_score: leadValueScore,
        priority_score: priorityScore,
        status: 'QUEUED',
        run_id: options.runId || null,
        decision_reason: `Graph 1 handoff: route fit ${cluster.bestFitScore} on ${cluster.fallbackRoute} (${cluster.impressions} impr/28d).`,
      });
    });

    candidates.sort((a, b) => b.priority_score - a.priority_score);

    return {
      candidates: candidates.slice(0, maxCandidates),
      evaluatedRows: rows.length,
      skippedBrandOrUs,
      skippedWellMapped,
      skippedDuplicates,
    };
  }
}
