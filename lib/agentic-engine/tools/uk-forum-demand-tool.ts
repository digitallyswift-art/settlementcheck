/**
 * Public UK Forum Demand Miner (`source: 'forum_demand'`)
 *
 * Mines qualitative UK employee settlement anxieties from public UK forums
 * (zero API keys required):
 * 1. Reddit `r/LegalAdviceUK` (public JSON search endpoint)
 * 2. Reddit `r/UKJobs` (public JSON search endpoint)
 * 3. MoneySavingExpert Employment Forum (public RSS feed)
 *
 * Governance Guardrail (from `forum-demand-researcher` skill):
 * - Forum extracts are strictly QUALITATIVE DEMAND SIGNALS (topic discovery &
 *   real employee objections). They are NEVER treated as legal authority.
 * - Every candidate is deduplicated against live pages & `seo_topic_queue` via
 *   `checkTopicDuplicate()` before being queued for Graph 2.
 */

import { BANNED_US_TERM_REGEX } from '../services/seo-opportunity-selector';
import { slugifyTopicQuery } from '../services/topic-gap-discovery';
import { buildSiteTopicIndex } from './live-page-reader';
import { checkTopicDuplicate } from './topic-dedupe-checker';
import type { SeoTopicQueueRecord, SiteTopicIndexEntry } from '../types';

export type ForumSourceName =
  | 'gemini_search_grounding'
  | 'reddit_legaladviceuk'
  | 'reddit_ukjobs'
  | 'moneysavingexpert';

export type AnxietyTaxonomyCategory =
  | 'OFFER_FAIRNESS'
  | 'OFFER_WITHDRAWAL_FEAR'
  | 'DEADLINE_PRESSURE'
  | 'TAX_PENP_SHOCK'
  | 'SOLICITOR_FEE_SHORTFALL'
  | 'COVENANTS_GAGGING'
  | 'AGREED_REFERENCE'
  | 'DISPUTE_OR_PROCESS';

export interface ForumDemandThread {
  source: ForumSourceName;
  title: string;
  url: string;
  publishedAt: string;
  score: number;
  commentCount: number;
  anxietyCategory: AnxietyTaxonomyCategory;
  derivedQuery: string;
  proposedSlug: string;
}

export interface ForumDemandMineResult {
  fetchedAt: string;
  sourceStatus: Record<ForumSourceName, { ok: boolean; count: number; error?: string }>;
  threadsScanned: number;
  matchedThreads: ForumDemandThread[];
  candidates: SeoTopicQueueRecord[];
  skippedDuplicates: number;
  skippedUsOrIrrelevant: number;
}

const DEFAULT_TIMEOUT_MS = 8000;
const SETTLEMENT_RELEVANCE_REGEX =
  /\b(settlement agreement|without prejudice|protected conversation|compromise agreement|pilon|penp|garden leave|enhanced redundancy|voluntary redundancy|ex[- ]?gratia|30,?000|30k tax|solicitor fee|constructive dismissal|restrictive covenant|non[- ]?compete|agreed reference|pip.*exit|exit package)\b/i;

function classifyAnxietyCategory(text: string): AnxietyTaxonomyCategory {
  const lower = text.toLowerCase();
  if (/tax|pilon|penp|30,?000|30k|hmrc|payslip|deduct/.test(lower)) return 'TAX_PENP_SHOCK';
  if (/solicitor|fee|contribution|£500|£350|legal cost/.test(lower)) return 'SOLICITOR_FEE_SHORTFALL';
  if (/withdraw|pull.*offer|counter[- ]?offer|backfire|retract/.test(lower)) return 'OFFER_WITHDRAWAL_FEAR';
  if (/deadline|48 hour|72 hour|days to sign|10 day|pressure|rush/.test(lower)) return 'DEADLINE_PRESSURE';
  if (/covenant|non[- ]?compete|nda|gagging|confidential|garden leave/.test(lower)) return 'COVENANTS_GAGGING';
  if (/reference|future employer|bad reference/.test(lower)) return 'AGREED_REFERENCE';
  if (/fair|enough|months pay|lowball|normal|worth|calculator/.test(lower)) return 'OFFER_FAIRNESS';
  return 'DISPUTE_OR_PROCESS';
}

function cleanForumTitleToUkQuery(rawTitle: string): string {
  let cleaned = rawTitle
    .replace(/\[[^\]]*\]/g, ' ') // strip [England], [UK], etc.
    .replace(/\([^)]*\)/g, ' ')
    .replace(/^(help|advice|question|urgent|update|rant|throwaway)\s*[:\-!?]+\s*/i, '')
    .replace(/[^a-zA-Z0-9£\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Keep concise 5-9 word search-intent phrase
  const words = cleaned.split(' ').filter(Boolean).slice(0, 8);
  cleaned = words.join(' ').toLowerCase();

  if (!cleaned.includes('settlement') && !cleaned.includes('redundancy') && !cleaned.includes('pilon')) {
    cleaned = `${cleaned} settlement agreement`;
  }
  if (!/\buk\b/i.test(cleaned)) {
    cleaned = `${cleaned} uk`;
  }
  return cleaned.trim();
}

async function fetchGeminiGroundedForumDemand(
  timeoutMs: number
): Promise<{ ok: boolean; threads: ForumDemandThread[]; error?: string }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return { ok: false, threads: [], error: 'GEMINI_API_KEY not set' };
  }

  const candidateModels = Array.from(
    new Set(
      [
        process.env.GEMINI_SEARCH_MODEL,
        process.env.GEMINI_FAST_MODEL,
        'gemini-3.5-flash-lite',
        'gemini-2.5-flash',
        'gemini-2.5-pro',
      ].filter((m): m is string => Boolean(m && m.trim()))
    )
  );

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(timeoutMs, 20000));

  try {
    const prompt = `Use Google Search to find 8 real, recent UK employee discussions from:
- site:reddit.com/r/LegalAdviceUK "settlement agreement" OR "protected conversation" OR "PILON" OR "garden leave"
- site:reddit.com/r/UKJobs "settlement agreement" OR "enhanced redundancy" OR "PIP exit"
- site:forums.moneysavingexpert.com "settlement agreement" OR "30000 tax free" OR "notice pay"

Return ONLY a JSON array (no prose) of up to 8 objects representing distinct UK employee questions/anxieties found in search results:
[
  {
    "title": "concise question or thread topic in UK English",
    "url": "exact URL from search result",
    "forum": "r/LegalAdviceUK | r/UKJobs | MoneySavingExpert"
  }
]
Strictly UK employment law topics only. Exclude US terms (severance, at-will, attorney).`;

    let res: Response | null = null;
    let lastStatus = 0;
    for (const model of candidateModels) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const attempt = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          tools: [{ google_search: {} }],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 2048,
          },
        }),
        signal: controller.signal,
      });
      if (attempt.ok) {
        res = attempt;
        break;
      }
      lastStatus = attempt.status;
      if (attempt.status !== 404 && attempt.status !== 429) {
        break;
      }
    }

    if (!res || !res.ok) {
      return { ok: false, threads: [], error: `Gemini Search Grounding HTTP ${lastStatus}` };
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
        groundingMetadata?: {
          groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
        };
      }>;
    };

    const candidate = data?.candidates?.[0];
    const rawText = (candidate?.content?.parts || []).map((p) => p.text || '').join('\n');
    const groundingChunks = candidate?.groundingMetadata?.groundingChunks || [];
    const nowIso = new Date().toISOString();
    const threads: ForumDemandThread[] = [];

    // 1. Parse JSON array from model response if present
    const jsonMatch = rawText.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
      try {
        const items = JSON.parse(jsonMatch[0]) as Array<{
          title?: string;
          url?: string;
          forum?: string;
        }>;
        for (const item of items) {
          if (!item?.title) continue;
          const combined = `${item.title} ${item.forum || ''}`;
          if (!SETTLEMENT_RELEVANCE_REGEX.test(combined)) continue;
          const derivedQuery = cleanForumTitleToUkQuery(item.title);
          threads.push({
            source: 'gemini_search_grounding',
            title: item.title.trim(),
            url: (item.url || 'https://www.reddit.com/r/LegalAdviceUK/').trim(),
            publishedAt: nowIso,
            score: 12,
            commentCount: 6,
            anxietyCategory: classifyAnxietyCategory(combined),
            derivedQuery,
            proposedSlug: slugifyTopicQuery(derivedQuery),
          });
        }
      } catch {
        // Fall through to groundingChunks extraction
      }
    }

    // 2. Also harvest directly from Google Search groundingChunks if JSON was sparse
    if (threads.length < 3) {
      for (const chunk of groundingChunks) {
        const title = chunk.web?.title?.trim();
        const url = chunk.web?.uri?.trim();
        if (!title || !url) continue;
        if (!SETTLEMENT_RELEVANCE_REGEX.test(title)) continue;
        const derivedQuery = cleanForumTitleToUkQuery(title);
        threads.push({
          source: 'gemini_search_grounding',
          title,
          url,
          publishedAt: nowIso,
          score: 10,
          commentCount: 5,
          anxietyCategory: classifyAnxietyCategory(title),
          derivedQuery,
          proposedSlug: slugifyTopicQuery(derivedQuery),
        });
      }
    }

    return { ok: true, threads };
  } catch (err: any) {
    return {
      ok: false,
      threads: [],
      error:
        err?.name === 'AbortError'
          ? `Timeout after ${Math.max(timeoutMs, 15000)}ms`
          : err?.message || 'Gemini Search Grounding error',
    };
  } finally {
    clearTimeout(timer);
  }
}

async function getRedditOAuthToken(timeoutMs: number): Promise<string | null> {
  const clientId = process.env.REDDIT_CLIENT_ID?.trim();
  const clientSecret = process.env.REDDIT_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const res = await fetch('https://www.reddit.com/api/v1/access_token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'SettlementCheck-DemandResearch/1.0 (UK employment guidance; +https://settlementcheck.co.uk)',
      },
      body: 'grant_type=client_credentials',
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { access_token?: string };
    return data.access_token || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchRedditSearch(
  subreddit: 'LegalAdviceUK' | 'UKJobs',
  timeoutMs: number,
  oauthToken: string | null
): Promise<{ ok: boolean; threads: ForumDemandThread[]; error?: string }> {
  const source: ForumSourceName =
    subreddit === 'LegalAdviceUK' ? 'reddit_legaladviceuk' : 'reddit_ukjobs';
  const baseHost = oauthToken ? 'https://oauth.reddit.com' : 'https://www.reddit.com';
  const endpoint = `${baseHost}/r/${subreddit}/search.json?q=${encodeURIComponent(
    '"settlement agreement" OR "protected conversation" OR "PILON" OR "garden leave"'
  )}&restrict_sr=1&sort=new&t=month&limit=20`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': 'SettlementCheck-DemandResearch/1.0 (UK employment guidance; +https://settlementcheck.co.uk)',
    };
    if (oauthToken) {
      headers.Authorization = `Bearer ${oauthToken}`;
    }

    const res = await fetch(endpoint, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });

    if (!res.ok) {
      const hint =
        res.status === 403 && !oauthToken
          ? ' (set REDDIT_CLIENT_ID & REDDIT_CLIENT_SECRET for official Reddit OAuth)'
          : '';
      return { ok: false, threads: [], error: `Reddit HTTP ${res.status}${hint}` };
    }

    const json = (await res.json()) as {
      data?: {
        children?: Array<{
          data?: {
            title?: string;
            permalink?: string;
            created_utc?: number;
            score?: number;
            num_comments?: number;
            selftext?: string;
          };
        }>;
      };
    };

    const threads: ForumDemandThread[] = [];
    for (const child of json.data?.children || []) {
      const d = child.data;
      if (!d?.title || !d.permalink) continue;
      const combined = `${d.title} ${(d.selftext || '').slice(0, 300)}`;
      if (!SETTLEMENT_RELEVANCE_REGEX.test(combined)) continue;

      const derivedQuery = cleanForumTitleToUkQuery(d.title);
      threads.push({
        source,
        title: d.title.trim(),
        url: `https://www.reddit.com${d.permalink}`,
        publishedAt: d.created_utc
          ? new Date(d.created_utc * 1000).toISOString()
          : new Date().toISOString(),
        score: typeof d.score === 'number' ? d.score : 1,
        commentCount: typeof d.num_comments === 'number' ? d.num_comments : 0,
        anxietyCategory: classifyAnxietyCategory(combined),
        derivedQuery,
        proposedSlug: slugifyTopicQuery(derivedQuery),
      });
    }

    return { ok: true, threads };
  } catch (err: any) {
    return {
      ok: false,
      threads: [],
      error: err?.name === 'AbortError' ? `Timeout after ${timeoutMs}ms` : err?.message || 'Fetch error',
    };
  } finally {
    clearTimeout(timer);
  }
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();
}

async function fetchMseEmploymentRss(
  timeoutMs: number
): Promise<{ ok: boolean; threads: ForumDemandThread[]; error?: string }> {
  const endpoint =
    'https://forums.moneysavingexpert.com/categories/employment-jobseeking-training/feed.rss';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: {
        Accept: 'application/rss+xml, application/xml, text/xml',
        'User-Agent': 'SettlementCheck-DemandResearch/1.0 (+https://settlementcheck.co.uk)',
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      return { ok: false, threads: [], error: `MSE RSS HTTP ${res.status}` };
    }

    const xml = await res.text();
    const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
    const threads: ForumDemandThread[] = [];

    for (const itemXml of itemMatches.slice(0, 40)) {
      const titleMatch = itemXml.match(/<title>([\s\S]*?)<\/title>/i);
      const linkMatch = itemXml.match(/<link>([\s\S]*?)<\/link>/i);
      const dateMatch = itemXml.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
      const descMatch = itemXml.match(/<description>([\s\S]*?)<\/description>/i);

      const title = titleMatch ? decodeXmlEntities(titleMatch[1]) : '';
      const url = linkMatch ? decodeXmlEntities(linkMatch[1]) : '';
      const desc = descMatch ? decodeXmlEntities(descMatch[1]).replace(/<[^>]+>/g, ' ') : '';
      if (!title || !url) continue;

      const combined = `${title} ${desc.slice(0, 300)}`;
      if (!SETTLEMENT_RELEVANCE_REGEX.test(combined)) continue;

      const derivedQuery = cleanForumTitleToUkQuery(title);
      const parsedDate = dateMatch ? new Date(decodeXmlEntities(dateMatch[1])) : new Date();
      threads.push({
        source: 'moneysavingexpert',
        title,
        url,
        publishedAt: Number.isNaN(parsedDate.getTime())
          ? new Date().toISOString()
          : parsedDate.toISOString(),
        score: 5,
        commentCount: 3,
        anxietyCategory: classifyAnxietyCategory(combined),
        derivedQuery,
        proposedSlug: slugifyTopicQuery(derivedQuery),
      });
    }

    return { ok: true, threads };
  } catch (err: any) {
    return {
      ok: false,
      threads: [],
      error: err?.name === 'AbortError' ? `Timeout after ${timeoutMs}ms` : err?.message || 'Fetch error',
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface ManualForumSeedInput {
  source: ForumSourceName;
  title: string;
  url: string;
  score?: number;
  commentCount?: number;
}

export interface MineUkForumDemandOptions {
  maxCandidates?: number;
  timeoutMs?: number;
  siteIndex?: SiteTopicIndexEntry[];
  existingQueue?: SeoTopicQueueRecord[];
  runId?: string;
  manualSeeds?: ManualForumSeedInput[];
  skipGeminiSearch?: boolean;
}

/**
 * Mines public UK forums (r/LegalAdviceUK, r/UKJobs, MoneySavingExpert) for
 * zero-impression emerging employee anxieties and converts net-new topics into
 * deduplicated `SeoTopicQueueRecord` items (`source: 'forum_demand'`).
 * Primary automated path: Gemini Google Search Grounding (`GEMINI_API_KEY`).
 * Also supports official Reddit OAuth (`REDDIT_CLIENT_ID`/`REDDIT_CLIENT_SECRET`)
 * and curated `manualSeeds` (`data/forum-demand/seeds.json`).
 */
export async function mineUkForumDemand(
  options: MineUkForumDemandOptions = {}
): Promise<ForumDemandMineResult> {
  const maxCandidates = options.maxCandidates ?? 5;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const siteIndex = options.siteIndex ?? buildSiteTopicIndex();
  const existingQueue = options.existingQueue ?? [];
  const fetchedAt = new Date().toISOString();

  const oauthToken = await getRedditOAuthToken(timeoutMs);

  const [geminiGrounded, laUk, ukJobs, mse] = await Promise.all([
    options.skipGeminiSearch
      ? Promise.resolve({ ok: false, threads: [] as ForumDemandThread[], error: 'Skipped' })
      : fetchGeminiGroundedForumDemand(timeoutMs),
    fetchRedditSearch('LegalAdviceUK', timeoutMs, oauthToken),
    fetchRedditSearch('UKJobs', timeoutMs, oauthToken),
    fetchMseEmploymentRss(timeoutMs),
  ]);

  const manualThreads: ForumDemandThread[] = (options.manualSeeds || []).map((seed) => {
    const derivedQuery = cleanForumTitleToUkQuery(seed.title);
    return {
      source: seed.source,
      title: seed.title.trim(),
      url: seed.url.trim(),
      publishedAt: fetchedAt,
      score: seed.score ?? 10,
      commentCount: seed.commentCount ?? 5,
      anxietyCategory: classifyAnxietyCategory(seed.title),
      derivedQuery,
      proposedSlug: slugifyTopicQuery(derivedQuery),
    };
  });

  const allThreads = [
    ...manualThreads,
    ...geminiGrounded.threads,
    ...laUk.threads,
    ...ukJobs.threads,
    ...mse.threads,
  ];

  let skippedDuplicates = 0;
  let skippedUsOrIrrelevant = 0;
  const seenSlugs = new Set<string>();
  const candidates: SeoTopicQueueRecord[] = [];

  // Sort by engagement (score + comments * 2) descending
  const ranked = [...allThreads].sort(
    (a, b) => b.score + b.commentCount * 2 - (a.score + a.commentCount * 2)
  );

  for (const thread of ranked) {
    if (BANNED_US_TERM_REGEX.test(thread.title) || BANNED_US_TERM_REGEX.test(thread.derivedQuery)) {
      skippedUsOrIrrelevant++;
      continue;
    }

    if (seenSlugs.has(thread.proposedSlug)) continue;
    seenSlugs.add(thread.proposedSlug);

    const dedupe = checkTopicDuplicate(thread.proposedSlug, thread.derivedQuery, {
      siteIndex,
      queueRecords: existingQueue,
    });

    if (dedupe.isDuplicate) {
      skippedDuplicates++;
      continue;
    }

    const engagementSignal = Math.min(200, Math.max(15, thread.score + thread.commentCount * 3));
    const priorityScore = Number((engagementSignal * 1.15).toFixed(2));

    candidates.push({
      slug: thread.proposedSlug,
      primary_query: thread.derivedQuery,
      supporting_queries: [thread.title.slice(0, 120)],
      source: 'forum_demand',
      fallback_route: null,
      route_fit_score: dedupe.overlapScore,
      impressions_28d: 0,
      clicks_28d: 0,
      lead_value_score: 1.3,
      priority_score: priorityScore,
      status: 'QUEUED',
      run_id: options.runId || null,
      decision_reason: `Qualitative forum demand [${thread.source} · ${thread.anxietyCategory}]: "${thread.title.slice(0, 90)}" (${thread.url})`,
    });

    if (candidates.length >= maxCandidates) break;
  }

  return {
    fetchedAt,
    sourceStatus: {
      gemini_search_grounding: {
        ok: geminiGrounded.ok,
        count: geminiGrounded.threads.length,
        error: geminiGrounded.error,
      },
      reddit_legaladviceuk: { ok: laUk.ok, count: laUk.threads.length, error: laUk.error },
      reddit_ukjobs: { ok: ukJobs.ok, count: ukJobs.threads.length, error: ukJobs.error },
      moneysavingexpert: { ok: mse.ok, count: mse.threads.length, error: mse.error },
    },
    threadsScanned: allThreads.length,
    matchedThreads: ranked.slice(0, 15),
    candidates,
    skippedDuplicates,
    skippedUsOrIrrelevant,
  };
}
