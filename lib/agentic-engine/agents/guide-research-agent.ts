/**
 * Graph 2 — AI Agent #1: Guide Research Agent
 *
 * Produces a grounded `GuideResearchBrief` for a net-new UK employment settlement topic.
 * Grounding sources (100% free & deterministic):
 * 1. Official GOV.UK Search API (`gov-uk-search-tool.ts`)
 * 2. April 2026 UK statutory rates (`lib/statutory-rates.ts`)
 * 3. Karpathy living `.md` memory (`Graph2MemoryService`)
 * 4. Existing live site topic index (`SiteTopicIndexEntry[]`) for valid internal links
 */

import { extractJsonFromAiContent } from '@/lib/ai/extract-json';
import { callAI } from '@/lib/ai/gateway';
import {
  formatVerifiedCitationsForPrompt,
  selectVerifiedCitationsForTopic,
  VERIFIED_UK_CITATIONS,
} from '@/lib/statutory-citations';
import { STATUTORY_RATES_2026_27, VENTO_BANDS_2026_27 } from '@/lib/statutory-rates';
import {
  Graph2MemoryService,
  type Graph2MemorySnapshot,
} from '../services/graph2-memory-service';
import {
  formatGovUkHitsForPrompt,
  searchGovUkGuidance,
  type GovUkSearchResult,
} from '../tools/gov-uk-search-tool';
import type {
  GuideArchetype,
  GuideResearchBrief,
  SeoTopicQueueRecord,
  SiteTopicIndexEntry,
} from '../types';

export interface GuideResearchInput {
  topic: SeoTopicQueueRecord;
  siteIndex: SiteTopicIndexEntry[];
  memory?: Graph2MemorySnapshot;
  skipLiveGovUkFetch?: boolean;
}

export interface GuideResearchOutput {
  brief: GuideResearchBrief;
  govUkResult: GovUkSearchResult;
  providerUsed: string;
}

function normalizeInternalHref(href: string): string {
  const trimmed = href.trim();
  if (!trimmed.startsWith('/')) return '/calculator/';
  if (trimmed === '/') return '/';
  return trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
}

function inferArchetype(query: string): GuideArchetype {
  const q = query.toLowerCase();
  if (/tax|pilon|penp|30,?000|30k|hmrc|nic/.test(q)) return 'TAX_AND_PAYOUT';
  if (/clause|covenant|reference|confidential|nda|garden leave|warranty/.test(q)) {
    return 'CLAUSE_DEEP_DIVE';
  }
  if (/how long|timeline|time limit|deadline|10 day|days/.test(q)) return 'PROCESS_TIMELINE';
  if (/grievance|pip|sick|dismiss|discriminat|whistleblow|maternity|pressure|withdraw/.test(q)) {
    return 'DISPUTE_SCENARIO';
  }
  return 'STATUTORY_EXPLAINER';
}

function inferEmbeddedTool(query: string): GuideResearchBrief['embeddedTool'] {
  const q = query.toLowerCase();
  if (/tax|pilon|penp|30,?000|30k|hmrc/.test(q)) return 'tax';
  if (/redundan/.test(q)) return 'redundancy';
  if (/unfair dismissal|constructive dismissal/.test(q)) return 'unfair_dismissal';
  return 'calculator';
}

function buildDeterministicFallbackBrief(
  topic: SeoTopicQueueRecord,
  validRoutes: Set<string>,
  govUkResult: GovUkSearchResult
): GuideResearchBrief {
  const titleQuery = topic.primary_query
    .split(/\s+/)
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
  const archetype = inferArchetype(topic.primary_query);
  const embeddedTool = inferEmbeddedTool(topic.primary_query);

  const candidateLinks: Array<{ href: string; anchorText: string; reason: string }> = [
    {
      href: '/calculator/',
      anchorText: 'Free UK Settlement Agreement Calculator (2026)',
      reason: 'Primary conversion tool for checking offer fairness against April 2026 caps.',
    },
    {
      href: '/guides/tax-free-settlement-30000/',
      anchorText: 'Tax-Free Settlement Agreements (£30,000 Rule)',
      reason: 'Explains ITEPA 2003 s.403 tax-free limits and PENP rules.',
    },
    {
      href: '/guides/how-to-negotiate-a-settlement-agreement/',
      anchorText: 'How to Negotiate a Settlement Agreement in the UK',
      reason: 'Practical negotiation leverage and ACAS Code 1 tactics.',
    },
    {
      href: '/settlement-agreement-review/',
      anchorText: 'Independent Solicitor Settlement Agreement Review',
      reason: 'Connects employees with an SRA-regulated solicitor under s.203(3) ERA 1996.',
    },
  ].filter((l) => validRoutes.size === 0 || validRoutes.has(l.href));

  const govUkUrls = govUkResult.hits.slice(0, 3).map((h) => h.url);

  return {
    slug: topic.slug,
    primaryQuery: topic.primary_query,
    supportingQueries: topic.supporting_queries || [],
    archetype,
    eyebrow: 'UK Employment Law · 2026 Rules',
    breadcrumbLabel: titleQuery.slice(0, 42),
    recommendedTitle: `${titleQuery}: UK Rights & 2026 Rules`.slice(0, 60),
    recommendedH1: `${titleQuery}: UK Employee Rights & 2026 Rules`,
    targetMetaDescription: `Clear UK guide to ${topic.primary_query}. Check April 2026 statutory caps (£${STATUTORY_RATES_2026_27.weeklyCapGB}/wk), £30,000 tax rules, and Section 203 ERA 1996 rights.`.slice(
      0,
      155
    ),
    answerFirstAngle: `Under UK employment law (Employment Rights Act 1996 and ITEPA 2003), employees reviewing ${topic.primary_query} should benchmark contractual notice, accrued holiday, and non-contractual compensation against the April 2026 statutory weekly cap of £${STATUTORY_RATES_2026_27.weeklyCapGB} and the £30,000 tax-free threshold.`,
    embeddedTool,
    statutoryReferences: selectVerifiedCitationsForTopic(topic.primary_query, 5).map((c) => ({
      statute: c.statute,
      url: c.url,
      relevance: c.relevance,
    })),
    outline: [
      {
        heading: `How ${titleQuery} works under UK law`,
        keyPoints: [
          'Distinguish contractual entitlements from ex-gratia termination payments',
          'Explain why Section 203(3) ERA 1996 requires independent legal advice',
          'Clarify voluntary nature and ACAS 10-calendar-day consideration guideline',
        ],
        statutoryAnchor: 'Section 203 ERA 1996',
      },
      {
        heading: 'April 2026 statutory caps and tax treatment',
        keyPoints: [
          `Weekly pay cap (GB): £${STATUTORY_RATES_2026_27.weeklyCapGB}; NI: £${STATUTORY_RATES_2026_27.weeklyCapNI}`,
          `Maximum basic award / statutory redundancy: £${STATUTORY_RATES_2026_27.maxBasicAwardGB.toLocaleString('en-GB')}`,
          'PENP (s.402D ITEPA 2003) vs £30,000 exemption (s.403 ITEPA 2003)',
        ],
        statutoryAnchor: 'ITEPA 2003 s.402D & s.403',
      },
      {
        heading: 'Key clauses and negotiation checks before signing',
        keyPoints: [
          'Check notice pay, accrued holiday, bonus/commission, and agreed reference wording',
          'Verify employer legal fee contribution (typically £350 to £500+ plus VAT upon completion)',
          'Do not miss the Employment Tribunal time limit (6 months less 1 day since 1 October 2026; 3 months less 1 day for earlier dates)',
        ],
        statutoryAnchor: 'ACAS Code of Practice',
      },
    ],
    ukEmployeeObjections: [
      'Will signing waive my right to bring a tribunal claim later?',
      'Is my payout taxed under PENP or covered by the £30,000 exemption?',
      'Do I have to pay my own solicitor fees to review the agreement?',
    ],
    internalLinkTargets: candidateLinks,
    govUkSourcesUsed: govUkUrls,
  };
}

export class GuideResearchAgent {
  /**
   * Researches a queued UK topic using free GOV.UK Search API + April 2026 statutory rates +
   * Karpathy `.md` memory, returning a strict `GuideResearchBrief`.
   */
  public static async researchTopic(input: GuideResearchInput): Promise<GuideResearchOutput> {
    const memory = input.memory ?? Graph2MemoryService.loadMemory();
    const memoryPrompt = Graph2MemoryService.formatPromptContext(memory, 'researcher');

    const govUkResult: GovUkSearchResult = input.skipLiveGovUkFetch
      ? {
          query: input.topic.primary_query,
          scopeApplied: 'employment',
          fetchedAt: new Date().toISOString(),
          source: 'fallback_empty',
          totalResults: 0,
          hits: [],
        }
      : await searchGovUkGuidance(input.topic.primary_query, { count: 5, scope: 'auto' });

    const verifiedCitations = selectVerifiedCitationsForTopic(input.topic.primary_query, 6);
    const allowedCitationUrls = new Set<string>([
      ...VERIFIED_UK_CITATIONS.map((c) => c.url),
      ...govUkResult.hits.map((h) => h.url),
    ]);

    const validRoutes = new Set(input.siteIndex.map((e) => e.canonicalRoute));
    const availableLinkSummary = input.siteIndex
      .filter((e) => !e.isNoIndex && (e.category === 'calculator' || e.category === 'guide' || e.category === 'core'))
      .slice(0, 35)
      .map((e) => `- ${e.canonicalRoute} (${e.title || e.slug})`)
      .join('\n');

    const systemPrompt = `You are the Senior UK Employment Law SEO Researcher for SettlementCheck.co.uk.
Your job is to produce a rigorously grounded, UK-specific JSON research brief for a new employee guide.

MANDATORY STATUTORY CONSTANTS (Effective 6 April 2026 — NEVER alter these numbers):
- Weekly pay cap (GB): £${STATUTORY_RATES_2026_27.weeklyCapGB} | Northern Ireland: £${STATUTORY_RATES_2026_27.weeklyCapNI}
- Max statutory redundancy / basic award (GB): £${STATUTORY_RATES_2026_27.maxBasicAwardGB.toLocaleString('en-GB')}
- Compensatory award cap (GB): none where the effective date of termination is on or after 1 January 2027 (ERA 2025 s.25); £${STATUTORY_RATES_2026_27.compensatoryAwardLimitGB.toLocaleString('en-GB')} or 52 weeks' pay before 1 January 2027. Ordinary unfair dismissal qualifying period: six months from 1 January 2027, two years before.
- Tax-free termination exemption (s.403 ITEPA 2003): £${STATUTORY_RATES_2026_27.taxFreeLimit.toLocaleString('en-GB')}
- Employer Class 1A NIC on excess over £30,000: ${(STATUTORY_RATES_2026_27.employerClass1ANICRate * 100).toFixed(1)}%
- Ninth Addendum Vento bands (6 April 2026): Lower £${VENTO_BANDS_2026_27.lowerMin.toLocaleString('en-GB')}-£${VENTO_BANDS_2026_27.lowerMax.toLocaleString('en-GB')}, Middle £${VENTO_BANDS_2026_27.middleMin.toLocaleString('en-GB')}-£${VENTO_BANDS_2026_27.middleMax.toLocaleString('en-GB')}, Upper £${VENTO_BANDS_2026_27.upperMin.toLocaleString('en-GB')}-£${VENTO_BANDS_2026_27.upperMax.toLocaleString('en-GB')}.

STRICT RULES:
1. UK English only ("solicitor", "redundancy", "tribunal", "holiday pay"). Never use US terms ("severance", "attorney", "layoff", "401k").
2. Zero em dashes (—) anywhere. Use commas, colons, or full stops.
3. Zero fabricated statistics or vanity metrics. Ground trust claims in statute (ERA 1996, ITEPA 2003, Equality Act 2010, ACAS Code 1).
4. Every internal link href MUST be chosen verbatim from the AVAILABLE INTERNAL ROUTES list below and MUST end with a trailing slash.
5. Return ONLY valid JSON matching the exact schema requested.

${memoryPrompt}`;

    const userPrompt = `Produce a GuideResearchBrief JSON for:
- Slug: ${input.topic.slug}
- Primary Query: "${input.topic.primary_query}"
- Supporting Queries: ${JSON.stringify(input.topic.supporting_queries || [])}
- 28d GSC Impressions: ${input.topic.impressions_28d} | Clicks: ${input.topic.clicks_28d}

${formatGovUkHitsForPrompt(govUkResult)}

${formatVerifiedCitationsForPrompt(verifiedCitations)}

AVAILABLE INTERNAL ROUTES (choose 3 to 5 relevant links verbatim):
${availableLinkSummary}

Return JSON with keys:
{
  "archetype": "STATUTORY_EXPLAINER" | "DISPUTE_SCENARIO" | "TAX_AND_PAYOUT" | "CLAUSE_DEEP_DIVE" | "PROCESS_TIMELINE",
  "eyebrow": "short uppercase-ready label (3-6 words)",
  "breadcrumbLabel": "short breadcrumb label (2-4 words)",
  "recommendedTitle": "SEO title <= 60 chars",
  "recommendedH1": "clear UK H1 heading",
  "targetMetaDescription": "130-155 chars, zero em dashes",
  "answerFirstAngle": "direct 1-2 sentence statutory answer for top of page",
  "embeddedTool": "calculator" | "redundancy" | "tax" | "unfair_dismissal" | "none",
  "statutoryReferences": [{ "statute": "string", "url": "https://www.legislation.gov.uk/...", "relevance": "string" }],
  "outline": [{ "heading": "H2 heading", "keyPoints": ["point 1", "point 2", "point 3"], "statutoryAnchor": "optional statute" }],
  "ukEmployeeObjections": ["objection 1", "objection 2", "objection 3"],
  "internalLinkTargets": [{ "href": "/.../", "anchorText": "string", "reason": "string" }]
}`;

    const fallback = buildDeterministicFallbackBrief(input.topic, validRoutes, govUkResult);

    try {
      const response = await callAI({
        tier: 'reasoning',
        systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
        temperature: 0.2,
        jsonMode: true,
      });

      if (response.provider === 'mock' || !response.content) {
        return { brief: fallback, govUkResult, providerUsed: response.provider || 'mock' };
      }

      const parsed = extractJsonFromAiContent(response.content) as Partial<GuideResearchBrief>;
      const validInternalLinks = (parsed.internalLinkTargets || [])
        .map((l) => ({
          href: normalizeInternalHref(l.href || ''),
          anchorText: String(l.anchorText || '').trim(),
          reason: String(l.reason || '').trim(),
        }))
        .filter((l) => l.anchorText && (validRoutes.size === 0 || validRoutes.has(l.href)));

      const brief: GuideResearchBrief = {
        slug: input.topic.slug,
        primaryQuery: input.topic.primary_query,
        supportingQueries: input.topic.supporting_queries || [],
        archetype: parsed.archetype || fallback.archetype,
        eyebrow: (parsed.eyebrow || fallback.eyebrow).replace(/—/g, '-').trim(),
        breadcrumbLabel: (parsed.breadcrumbLabel || fallback.breadcrumbLabel).replace(/—/g, '-').trim(),
        recommendedTitle: (parsed.recommendedTitle || fallback.recommendedTitle).replace(/—/g, '-').trim(),
        recommendedH1: (parsed.recommendedH1 || fallback.recommendedH1).replace(/—/g, '-').trim(),
        targetMetaDescription: (parsed.targetMetaDescription || fallback.targetMetaDescription)
          .replace(/—/g, '-')
          .trim(),
        answerFirstAngle: (parsed.answerFirstAngle || fallback.answerFirstAngle).replace(/—/g, '-').trim(),
        embeddedTool: parsed.embeddedTool || fallback.embeddedTool,
        statutoryReferences:
          Array.isArray(parsed.statutoryReferences) && parsed.statutoryReferences.length > 0
            ? (() => {
                const verifiedOnly = parsed.statutoryReferences.filter(
                  (ref) => ref && typeof ref.url === 'string' && allowedCitationUrls.has(ref.url.trim())
                );
                return verifiedOnly.length >= 2 ? verifiedOnly : fallback.statutoryReferences;
              })()
            : fallback.statutoryReferences,
        outline:
          Array.isArray(parsed.outline) && parsed.outline.length >= 3
            ? parsed.outline
            : fallback.outline,
        ukEmployeeObjections:
          Array.isArray(parsed.ukEmployeeObjections) && parsed.ukEmployeeObjections.length > 0
            ? parsed.ukEmployeeObjections
            : fallback.ukEmployeeObjections,
        internalLinkTargets:
          validInternalLinks.length >= 2 ? validInternalLinks : fallback.internalLinkTargets,
        govUkSourcesUsed: govUkResult.hits.slice(0, 5).map((h) => h.url),
      };

      return { brief, govUkResult, providerUsed: response.provider };
    } catch (err) {
      console.warn('[GuideResearchAgent] Falling back to deterministic brief:', err);
      return { brief: fallback, govUkResult, providerUsed: 'fallback' };
    }
  }
}
