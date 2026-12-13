/**
 * Free Official GOV.UK Search API Grounding Tool (with HMRC EIM Scoping)
 *
 * Queries `https://www.gov.uk/api/search.json` (official UK government search API,
 * zero API key required) to ground Graph 2 research briefs in authoritative HMRC
 * Employment Income Manual (`EIM`) and UK employment law guidance.
 */

import { AIToolDefinition } from '@/lib/ai/types';

export type GovUkSearchScope = 'auto' | 'hmrc_eim' | 'employment' | 'all';

export interface GovUkSearchHit {
  title: string;
  url: string;
  description: string;
  publicTimestamp: string | null;
  organisations: string[];
  format: string | null;
}

export interface GovUkSearchResult {
  query: string;
  scopeApplied: Exclude<GovUkSearchScope, 'auto'>;
  fetchedAt: string;
  source: 'gov_uk_live' | 'fallback_empty';
  totalResults: number;
  hits: GovUkSearchHit[];
  error?: string;
}

const GOV_UK_BASE = 'https://www.gov.uk';
const HMRC_EIM_MANUAL_PATH = '/hmrc-internal-manuals/employment-income-manual';
const DEFAULT_TIMEOUT_MS = 8000;

const TAX_QUERY_REGEX =
  /\b(tax|pilon|penp|30,?000|30k|hmrc|nic|national insurance|termination payment|ex[- ]?gratia|class 1a|eim)\b/i;

const IRRELEVANT_WELFARE_SLUGS = [
  '/universal-credit',
  '/child-benefit',
  '/housing-benefit',
  '/state-pension',
  '/winter-fuel-payment',
  '/attendance-allowance',
  '/carers-allowance',
  '/personal-independence-payment',
];

function inferScope(query: string, requested?: GovUkSearchScope): Exclude<GovUkSearchScope, 'auto'> {
  if (requested && requested !== 'auto') return requested;
  if (TAX_QUERY_REGEX.test(query)) return 'hmrc_eim';
  return 'employment';
}

function isIrrelevantWelfareNoise(url: string, query: string): boolean {
  const lowerUrl = url.toLowerCase();
  const lowerQuery = query.toLowerCase();
  return IRRELEVANT_WELFARE_SLUGS.some(
    (slug) => lowerUrl.includes(slug) && !lowerQuery.includes(slug.replace('/', '').replace(/-/g, ' '))
  );
}

async function executeGovUkQuery(
  params: URLSearchParams,
  query: string,
  scopeApplied: Exclude<GovUkSearchScope, 'auto'>,
  count: number,
  timeoutMs: number
): Promise<GovUkSearchResult> {
  const fetchedAt = new Date().toISOString();
  const endpoint = `${GOV_UK_BASE}/api/search.json?${params.toString()}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'SettlementCheck-ResearchBot/1.0 (+https://settlementcheck.co.uk)',
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      return {
        query,
        scopeApplied,
        fetchedAt,
        source: 'fallback_empty',
        totalResults: 0,
        hits: [],
        error: `GOV.UK API HTTP ${res.status}`,
      };
    }

    const payload = (await res.json()) as {
      total?: number;
      results?: Array<{
        title?: string;
        link?: string;
        description?: string;
        public_timestamp?: string;
        format?: string;
        organisations?: Array<{ title?: string } | string>;
      }>;
    };

    const hits: GovUkSearchHit[] = (payload.results || [])
      .filter((r) => Boolean(r.title && r.link))
      .map((r) => {
        const rawLink = String(r.link || '').trim();
        const url = rawLink.startsWith('http')
          ? rawLink
          : `${GOV_UK_BASE}${rawLink.startsWith('/') ? rawLink : `/${rawLink}`}`;

        const orgs = (r.organisations || [])
          .map((o) => (typeof o === 'string' ? o : o?.title || ''))
          .filter(Boolean);

        return {
          title: String(r.title || '').trim(),
          url,
          description: String(r.description || '').replace(/\s+/g, ' ').trim(),
          publicTimestamp: r.public_timestamp || null,
          organisations: orgs,
          format: r.format || null,
        };
      })
      .filter((h) => !isIrrelevantWelfareNoise(h.url, query))
      .slice(0, count);

    return {
      query,
      scopeApplied,
      fetchedAt,
      source: 'gov_uk_live',
      totalResults: typeof payload.total === 'number' ? payload.total : hits.length,
      hits,
    };
  } catch (err: any) {
    return {
      query,
      scopeApplied,
      fetchedAt,
      source: 'fallback_empty',
      totalResults: 0,
      hits: [],
      error: err?.name === 'AbortError' ? `Timeout after ${timeoutMs}ms` : err?.message || 'Fetch error',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Queries official GOV.UK Search API with automatic HMRC Employment Income Manual
 * scoping for tax/PENP/PILON topics and noise filtering for employment topics.
 * Never throws on network or timeout errors — degrades cleanly with `source: 'fallback_empty'`.
 */
export async function searchGovUkGuidance(
  query: string,
  options?: { count?: number; timeoutMs?: number; scope?: GovUkSearchScope }
): Promise<GovUkSearchResult> {
  const cleanQuery = query.trim();
  const count = Math.max(1, Math.min(10, options?.count ?? 5));
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const scopeApplied = inferScope(cleanQuery, options?.scope);

  if (!cleanQuery) {
    return {
      query: cleanQuery,
      scopeApplied,
      fetchedAt: new Date().toISOString(),
      source: 'fallback_empty',
      totalResults: 0,
      hits: [],
      error: 'Empty query',
    };
  }

  // Over-fetch slightly so filtering out unrelated welfare pages still leaves `count` clean hits
  const fetchCount = Math.min(12, count + 4);

  if (scopeApplied === 'hmrc_eim') {
    const eimParams = new URLSearchParams({
      q: cleanQuery,
      count: String(fetchCount),
      filter_manual: HMRC_EIM_MANUAL_PATH,
    });
    const eimResult = await executeGovUkQuery(eimParams, cleanQuery, 'hmrc_eim', count, timeoutMs);
    if (eimResult.hits.length > 0) {
      return eimResult;
    }
    // Fallback to general employment search if EIM returns 0 hits for a niche phrasing
  }

  const generalParams = new URLSearchParams({
    q: scopeApplied === 'employment' && !/\b(employment|redundancy|dismissal|notice|pay|hmrc)\b/i.test(cleanQuery)
      ? `${cleanQuery} employment rights`
      : cleanQuery,
    count: String(fetchCount),
  });

  return executeGovUkQuery(
    generalParams,
    cleanQuery,
    scopeApplied === 'hmrc_eim' ? 'employment' : scopeApplied,
    count,
    timeoutMs
  );
}

/**
 * Formats GOV.UK / HMRC EIM search hits into a concise grounding block for Graph 2 prompts.
 */
export function formatGovUkHitsForPrompt(result: GovUkSearchResult): string {
  if (result.hits.length === 0) {
    return `GOV.UK Search ("${result.query}", scope=${result.scopeApplied}): No live hits returned (${result.error || '0 results'}). Rely on lib/statutory-rates.ts and lib/statutory-citations.ts.`;
  }
  const lines = result.hits.map((h, i) => {
    const datePart = h.publicTimestamp ? ` (updated ${h.publicTimestamp.slice(0, 10)})` : '';
    return `${i + 1}. ${h.title}${datePart}\n   URL: ${h.url}\n   Summary: ${h.description}`;
  });
  return `GOV.UK / HMRC Official Guidance Hits for "${result.query}" (scope: ${result.scopeApplied}):\n${lines.join('\n')}`;
}

/**
 * AI Gateway tool definition for optional tool-calling workflows.
 */
export const govUkSearchTool: AIToolDefinition = {
  name: 'search_gov_uk_guidance',
  description:
    'Search official GOV.UK and HMRC Employment Income Manual guidance for UK employment law, termination payments, PENP, redundancy, and tribunal rules. Free, zero API key.',
  parameters: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'UK employment law or HMRC tax search query (e.g. "termination payment PENP 30000")',
      },
      count: {
        type: 'number',
        description: 'Number of results to return (1-10, default 5)',
      },
      scope: {
        type: 'string',
        enum: ['auto', 'hmrc_eim', 'employment', 'all'],
        description: 'Optional search scope (auto scopes tax queries to HMRC Employment Income Manual)',
      },
    },
    required: ['query'],
  },
  execute: async (args) => {
    const result = await searchGovUkGuidance(String(args.query || ''), {
      count: typeof args.count === 'number' ? args.count : 5,
      scope: (args.scope as GovUkSearchScope) || 'auto',
    });
    return {
      source: result.source,
      scopeApplied: result.scopeApplied,
      totalResults: result.totalResults,
      hits: result.hits,
      error: result.error || null,
    };
  },
};
