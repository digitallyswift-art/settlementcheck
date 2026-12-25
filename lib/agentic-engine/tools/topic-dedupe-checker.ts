/**
 * Graph 2 Deterministic Duplicate & Cannibalisation Checker
 *
 * Scans:
 * 1. All live Next.js App Router pages (`buildSiteTopicIndex()`)
 * 2. Pending markdown drafts in `docs/content-drafts/`
 * 3. Active/suppressed/published `seo_topic_queue` records
 *
 * Prevents Graph 2 from wasting LLM tokens or cannibalising existing pages.
 * When overlap >= 0.72 with a live page, recommends `REDIRECT_TO_G1_ADDITIVE`
 * (with a 60-day suppression lock so Graph 1 handles it as an additive FAQ).
 */

import fs from 'fs';
import path from 'path';
import { buildSiteTopicIndex } from './live-page-reader';
import type { SeoTopicQueueRecord, SiteTopicIndexEntry } from '../types';

export type DedupeRecommendation =
  | 'PROCEED_NEW_GUIDE'
  | 'REDIRECT_TO_G1_ADDITIVE'
  | 'SKIP_ALREADY_QUEUED';

export interface DuplicateCheckResult {
  slug: string;
  primaryQuery: string;
  isDuplicate: boolean;
  overlapScore: number;
  matchedRoute: string | null;
  matchedSource: 'live_page' | 'content_draft' | 'topic_queue' | null;
  recommendation: DedupeRecommendation;
  reason: string;
}

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'with', 'at', 'by', 'from',
  'is', 'are', 'was', 'be', 'do', 'does', 'can', 'should', 'what', 'when', 'how', 'why', 'if',
  'my', 'your', 'you', 'i', 'me', 'we', 'it', 'this', 'that', 'uk', '2025', '2026', '2027',
  'settlement', 'agreement', 'agreements', 'guide', 'rules', 'rights', 'employee', 'employer',
]);

export function tokenizeTopic(text: string): Set<string> {
  const cleaned = (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/-/g, ' ');
  const tokens = cleaned
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t))
    .map((t) => {
      // Lightweight English stemming for common plural/verb variants
      if (t.endsWith('ies') && t.length > 5) return `${t.slice(0, -3)}y`;
      if (t.endsWith('ing') && t.length > 6) return t.slice(0, -3);
      if (t.endsWith('s') && !t.endsWith('ss') && t.length > 4) return t.slice(0, -1);
      return t;
    });
  return new Set(tokens);
}

export function computeTokenOverlap(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  a.forEach((tok) => {
    if (b.has(tok)) intersection++;
  });
  const jaccard = intersection / (a.size + b.size - intersection);
  // Only apply containment boost when comparing against concise primary topic tokens.
  // Both sides need 2+ tokens: a one-token topic (e.g. {tax}) is contained in every broader
  // topic that mentions it, so it must match on Jaccard alone.
  const containment =
    Math.min(a.size, b.size) >= 2 && b.size <= 14 ? intersection / Math.min(a.size, b.size) : 0;
  return Number(Math.max(jaccard, containment * 0.78).toFixed(3));
}

function listContentDraftSlugs(draftsDir: string = path.resolve('docs/content-drafts')): string[] {
  if (!fs.existsSync(draftsDir)) return [];
  try {
    return fs
      .readdirSync(draftsDir)
      .filter((f) => f.endsWith('.md'))
      .map((f) => f.replace(/\.md$/i, '').toLowerCase());
  } catch {
    return [];
  }
}

export interface DedupeCheckOptions {
  siteIndex?: SiteTopicIndexEntry[];
  queueRecords?: SeoTopicQueueRecord[];
  draftSlugs?: string[];
  overlapThreshold?: number;
  now?: Date;
}

/**
 * Deterministically evaluates whether a proposed guide slug & query duplicates
 * an existing live route, pending draft, or queued/suppressed topic.
 */
export function checkTopicDuplicate(
  slug: string,
  primaryQuery: string,
  options: DedupeCheckOptions = {}
): DuplicateCheckResult {
  const threshold = options.overlapThreshold ?? 0.72;
  const nowMs = (options.now ?? new Date()).getTime();
  const normalizedSlug = slug.toLowerCase().replace(/^\/+|\/+$/g, '');
  const candidateTokens = tokenizeTopic(`${normalizedSlug} ${primaryQuery}`);

  const siteIndex = options.siteIndex ?? buildSiteTopicIndex();
  const queueRecords = options.queueRecords ?? [];
  const draftSlugs = options.draftSlugs ?? listContentDraftSlugs();

  // 1. Check live site pages (guides + calculators)
  let bestLiveOverlap = 0;
  let bestLiveRoute: string | null = null;

  for (const page of siteIndex) {
    if (page.canonicalRoute === '/' || page.canonicalRoute === '/guides/') continue;

    // Exact slug match on a live page
    if (page.slug.toLowerCase() === normalizedSlug) {
      return {
        slug: normalizedSlug,
        primaryQuery,
        isDuplicate: true,
        overlapScore: 1.0,
        matchedRoute: page.canonicalRoute,
        matchedSource: 'live_page',
        recommendation: 'REDIRECT_TO_G1_ADDITIVE',
        reason: `Exact slug match with live page ${page.canonicalRoute}. Handle via Graph 1 additive optimization.`,
      };
    }

    const pageTokens = tokenizeTopic(
      `${page.slug} ${page.title || ''} ${page.h1 || ''}`
    );
    const score = computeTokenOverlap(candidateTokens, pageTokens);
    if (score > bestLiveOverlap) {
      bestLiveOverlap = score;
      bestLiveRoute = page.canonicalRoute;
    }
  }

  if (bestLiveOverlap >= threshold && bestLiveRoute) {
    return {
      slug: normalizedSlug,
      primaryQuery,
      isDuplicate: true,
      overlapScore: bestLiveOverlap,
      matchedRoute: bestLiveRoute,
      matchedSource: 'live_page',
      recommendation: 'REDIRECT_TO_G1_ADDITIVE',
      reason: `High topic overlap (${bestLiveOverlap}) with live page ${bestLiveRoute} (threshold ${threshold}). Redirect to Graph 1 as ADDITIVE_FAQ with 60-day suppression.`,
    };
  }

  // 2. Check existing Supabase / local topic queue (in-flight, awaiting sign-off, published, or suppressed)
  for (const row of queueRecords) {
    const rowSlug = (row.slug || '').toLowerCase();
    const isSuppressed =
      Boolean(row.suppressed_until) && new Date(row.suppressed_until!).getTime() > nowMs;
    const isActiveOrDone =
      row.status === 'PUBLISHED' ||
      row.status === 'AWAITING_SIGN_OFF' ||
      row.status === 'IN_PROGRESS';

    if (!isSuppressed && !isActiveOrDone) continue;

    if (rowSlug === normalizedSlug) {
      return {
        slug: normalizedSlug,
        primaryQuery,
        isDuplicate: true,
        overlapScore: 1.0,
        matchedRoute: row.duplicate_of_route || `/guides/${rowSlug}/`,
        matchedSource: 'topic_queue',
        recommendation: 'SKIP_ALREADY_QUEUED',
        reason: `Slug "${normalizedSlug}" is already ${row.status}${isSuppressed ? ` (suppressed until ${row.suppressed_until})` : ''}.`,
      };
    }

    const rowTokens = tokenizeTopic(`${rowSlug} ${row.primary_query}`);
    const score = computeTokenOverlap(candidateTokens, rowTokens);
    if (score >= threshold) {
      return {
        slug: normalizedSlug,
        primaryQuery,
        isDuplicate: true,
        overlapScore: score,
        matchedRoute: row.duplicate_of_route || `/guides/${rowSlug}/`,
        matchedSource: 'topic_queue',
        recommendation: 'SKIP_ALREADY_QUEUED',
        reason: `Topic overlaps (${score}) with queued/active topic "${rowSlug}" (${row.status}).`,
      };
    }
  }

  // 3. Check pending local markdown drafts in docs/content-drafts/
  for (const draftSlug of draftSlugs) {
    if (draftSlug === normalizedSlug) {
      return {
        slug: normalizedSlug,
        primaryQuery,
        isDuplicate: true,
        overlapScore: 1.0,
        matchedRoute: `docs/content-drafts/${draftSlug}.md`,
        matchedSource: 'content_draft',
        recommendation: 'SKIP_ALREADY_QUEUED',
        reason: `Exact match with existing draft docs/content-drafts/${draftSlug}.md.`,
      };
    }
    const draftTokens = tokenizeTopic(draftSlug);
    const score = computeTokenOverlap(candidateTokens, draftTokens);
    if (score >= 0.8) {
      return {
        slug: normalizedSlug,
        primaryQuery,
        isDuplicate: true,
        overlapScore: score,
        matchedRoute: `docs/content-drafts/${draftSlug}.md`,
        matchedSource: 'content_draft',
        recommendation: 'SKIP_ALREADY_QUEUED',
        reason: `High overlap (${score}) with existing draft docs/content-drafts/${draftSlug}.md.`,
      };
    }
  }

  return {
    slug: normalizedSlug,
    primaryQuery,
    isDuplicate: false,
    overlapScore: bestLiveOverlap,
    matchedRoute: bestLiveRoute,
    matchedSource: null,
    recommendation: 'PROCEED_NEW_GUIDE',
    reason: bestLiveRoute
      ? `Net-new topic confirmed (highest live overlap ${bestLiveOverlap} vs ${bestLiveRoute}, below threshold ${threshold}).`
      : 'Net-new topic confirmed with zero significant overlap.',
  };
}
