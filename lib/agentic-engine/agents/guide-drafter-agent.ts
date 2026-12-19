/**
 * Graph 2 — AI Agent #2: Guide Drafter Agent
 *
 * Drafts a strict, schema-validated `GuideDraftDocument` JSON from a `GuideResearchBrief`
 * and supports **targeted field-level patching** (`patchGuideDraftFields`) so compliance
 * retries fix only failing fields without regenerating passing sections.
 */

import { callAI } from '@/lib/ai/gateway';
import type { AIProvider } from '@/lib/ai/types';
import { STATUTORY_RATES_2026_27, VENTO_BANDS_2026_27 } from '@/lib/statutory-rates';
import {
  Graph2MemoryService,
  type Graph2MemorySnapshot,
} from '../services/graph2-memory-service';
import type {
  GuideDraftDocument,
  GuidePatchInstruction,
  GuideResearchBrief,
} from '../types';

export interface GuideDraftOutput {
  draft: GuideDraftDocument;
  providerUsed: string;
}

function stripEmDashes(value: string): string {
  return value.replace(/\s*—\s*/g, ', ').replace(/—/g, '-').trim();
}

function ensureTrailingSlash(href: string): string {
  const clean = href.trim();
  if (!clean.startsWith('/')) return '/calculator/';
  if (clean === '/') return '/';
  return clean.endsWith('/') ? clean : `${clean}/`;
}

function slugifyId(text: string, idx: number): string {
  const clean = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 48);
  return clean || `section-${idx + 1}`;
}

function estimateReadTime(draft: Pick<GuideDraftDocument, 'answerFirstSummary' | 'sections' | 'faqs'>): string {
  const words = [
    draft.answerFirstSummary,
    ...draft.sections.flatMap((s) => [s.heading, ...s.paragraphs, ...(s.bullets || []), s.calloutBody || '']),
    ...draft.faqs.flatMap((f) => [f.q, f.a]),
  ]
    .join(' ')
    .split(/\s+/)
    .filter(Boolean).length;
  const mins = Math.max(4, Math.min(14, Math.ceil(words / 210)));
  return `${mins} min read`;
}

function sanitizeDraft(raw: GuideDraftDocument): GuideDraftDocument {
  return {
    ...raw,
    eyebrow: stripEmDashes(raw.eyebrow),
    breadcrumbLabel: stripEmDashes(raw.breadcrumbLabel),
    title: stripEmDashes(raw.title),
    metaDescription: stripEmDashes(raw.metaDescription),
    h1: stripEmDashes(raw.h1),
    answerFirstSummary: stripEmDashes(raw.answerFirstSummary),
    keyTakeaways: raw.keyTakeaways.map(stripEmDashes).filter(Boolean),
    sections: raw.sections.map((s, idx) => ({
      id: s.id ? slugifyId(s.id, idx) : slugifyId(s.heading, idx),
      heading: stripEmDashes(s.heading),
      paragraphs: (s.paragraphs || []).map(stripEmDashes).filter(Boolean),
      bullets: s.bullets ? s.bullets.map(stripEmDashes).filter(Boolean) : undefined,
      calloutTitle: s.calloutTitle ? stripEmDashes(s.calloutTitle) : undefined,
      calloutBody: s.calloutBody ? stripEmDashes(s.calloutBody) : undefined,
    })),
    faqs: raw.faqs.map((f) => ({
      q: stripEmDashes(f.q),
      a: stripEmDashes(f.a),
    })),
    internalLinks: raw.internalLinks.map((l) => ({
      href: ensureTrailingSlash(l.href),
      label: stripEmDashes(l.label),
      context: stripEmDashes(l.context),
    })),
    statutoryCitations: raw.statutoryCitations.map((c) => ({
      label: stripEmDashes(c.label),
      url: c.url.trim(),
    })),
    ...(raw.calculatorCopy
      ? {
          calculatorCopy: {
            ...(raw.calculatorCopy.badge ? { badge: stripEmDashes(raw.calculatorCopy.badge) } : {}),
            title: stripEmDashes(raw.calculatorCopy.title),
            subtitle: stripEmDashes(raw.calculatorCopy.subtitle),
            ctaText: stripEmDashes(raw.calculatorCopy.ctaText),
          },
        }
      : {}),
  };
}

function buildDeterministicFallbackDraft(brief: GuideResearchBrief): GuideDraftDocument {
  const today = new Date().toISOString().slice(0, 10);
  const linkTargets =
    brief.internalLinkTargets.length >= 3
      ? brief.internalLinkTargets
      : [
          ...brief.internalLinkTargets,
          { href: '/calculator/', anchorText: 'UK settlement and redundancy calculator', reason: 'Estimate statutory caps and tax treatment.' },
          { href: '/guides/', anchorText: 'UK employment law guides', reason: 'Read related statutory guidance.' },
          { href: '/settlement-agreement-review/', anchorText: 'independent solicitor review', reason: 'Understand Section 203(3) advice requirements.' },
        ];
  const link0 = `[${linkTargets[0].anchorText}](${ensureTrailingSlash(linkTargets[0].href)})`;
  const link1 = `[${linkTargets[1].anchorText}](${ensureTrailingSlash(linkTargets[1].href)})`;
  const link2 = `[${linkTargets[2].anchorText}](${ensureTrailingSlash(linkTargets[2].href)})`;

  const baseOutline =
    brief.outline.length >= 4
      ? brief.outline
      : [
          ...brief.outline,
          {
            heading: 'How Tax and Notice Pay Affect Your Final Take-Home Figure',
            statutoryAnchor: 'ITEPA 2003 ss.402D and 403',
            keyPoints: [
              'Genuine ex-gratia termination payments up to £30,000 are tax-free under s.403 ITEPA 2003.',
              'Contractual notice pay and Post-Employment Notice Pay (PENP) are taxable as earnings under s.402D.',
              'Accrued untaken holiday pay is always subject to Income Tax and National Insurance.',
            ],
          },
          {
            heading: 'Independent Legal Advice, Time Limits, and Practical Next Steps',
            statutoryAnchor: 'Employment Rights Act 1996 s.203(3)',
            keyPoints: [
              'A settlement agreement is only binding once certified by an independent relevant adviser.',
              'The Acas Code of Practice on settlement agreements says that, as a general rule, at least 10 calendar days should be allowed to consider the written terms and get advice, unless both sides agree otherwise. It is guidance, not a legal right, and employers can set deadlines or withdraw an offer before it is accepted.',
              'Ordinary negotiations do not pause the tribunal time limit (6 months less 1 day since 1 October 2026).',
            ],
          },
        ].slice(0, 4);

  const sections = baseOutline.map((item, idx) => {
    const contextualLink = idx === 0 ? link0 : idx === 1 ? link1 : link2;
    return {
      id: slugifyId(item.heading, idx),
      heading: item.heading,
      paragraphs: [
        `Under UK employment law (${item.statutoryAnchor || 'Employment Rights Act 1996'}), employees researching ${brief.primaryQuery} need to separate contractual pay from genuine termination compensation. From 6 April 2026, the statutory weekly pay cap in Great Britain is £${STATUTORY_RATES_2026_27.weeklyCapGB} (£${STATUTORY_RATES_2026_27.weeklyCapNI} in Northern Ireland), and the maximum statutory basic award is £${STATUTORY_RATES_2026_27.maxBasicAwardGB.toLocaleString('en-GB')}.`,
        `Check every line item carefully. For example, an employee aged 45 with 6 complete years of service earning £900 a week has their statutory weekly pay capped at £${STATUTORY_RATES_2026_27.weeklyCapGB}, giving 9 capped weeks or £${(9 * STATUTORY_RATES_2026_27.weeklyCapGB).toLocaleString('en-GB')} tax-free under s.403 ITEPA 2003. Any contractual notice or Post-Employment Notice Pay (PENP) under s.402D ITEPA 2003 is taxed separately through PAYE.`,
        `Before signing any written exit terms, verify how your employer has handled contractual notice, accrued holiday, bonus clauses, and post-employment covenants. You can cross-check your statutory floor and tax breakdown using our ${contextualLink} before speaking with an SRA-regulated employment solicitor under Section 203(3) ERA 1996.`,
      ],
      bullets: item.keyPoints.length > 0 ? item.keyPoints : undefined,
      calloutTitle: idx === 1 ? 'April 2026 Statutory Benchmark' : undefined,
      calloutBody:
        idx === 1
          ? `Weekly cap (GB): £${STATUTORY_RATES_2026_27.weeklyCapGB}. Tax-free termination exemption under s.403 ITEPA 2003: £${STATUTORY_RATES_2026_27.taxFreeLimit.toLocaleString('en-GB')}. Compensatory award cap (GB): none where employment ends on or after 1 January 2027 (ERA 2025 s.25), £${STATUTORY_RATES_2026_27.compensatoryAwardLimitGB.toLocaleString('en-GB')} before 1 January 2027. Unfair dismissal qualifying period: six months from 1 January 2027, two years before.`
          : undefined,
    };
  });

  const faqs = [
    {
      q: `How does ${brief.primaryQuery} affect my UK settlement payout in 2026?`,
      a: `Genuine non-contractual termination payments are tax-free up to £${STATUTORY_RATES_2026_27.taxFreeLimit.toLocaleString('en-GB')} under Section 403 ITEPA 2003, while contractual notice and Post-Employment Notice Pay (PENP) under s.402D ITEPA 2003 remain taxable as earnings. Statutory calculations in Great Britain use the April 2026 weekly cap of £${STATUTORY_RATES_2026_27.weeklyCapGB}.`,
    },
    {
      q: 'Do I have to accept the first settlement agreement offer?',
      a: 'No. A settlement agreement is a voluntary contract under Section 203 ERA 1996. The Acas Code of Practice on settlement agreements says that, as a general rule, at least 10 calendar days should be allowed to consider the written terms and get advice, unless both sides agree otherwise. It is guidance, not a legal right, and employers can set deadlines or withdraw an offer before it is accepted.',
    },
    {
      q: 'Who pays my solicitor fees for reviewing a settlement agreement?',
      a: 'Employers routinely offer a capped contribution (typically £350 to £500+ plus VAT) paid directly to your solicitor upon completion. While Section 203(3) ERA 1996 mandates independent legal advice, there is no statutory obligation on an employer to fund it, so confirm the fee cap before instructing.',
    },
    {
      q: 'Do settlement negotiations pause my Employment Tribunal time limit?',
      a: 'No. Ordinary settlement discussions do not pause the Employment Tribunal time limit (6 months less 1 day from a relevant date on or after 1 October 2026, 3 months less 1 day if earlier). Only formal ACAS Early Conciliation stops the statutory clock.',
    },
  ];

  const draft: GuideDraftDocument = {
    slug: brief.slug,
    primaryQuery: brief.primaryQuery,
    archetype: brief.archetype,
    eyebrow: brief.eyebrow,
    breadcrumbLabel: brief.breadcrumbLabel,
    title: brief.recommendedTitle,
    metaDescription: brief.targetMetaDescription,
    h1: brief.recommendedH1,
    readTime: '7 min read',
    datePublished: today,
    answerFirstSummary: brief.answerFirstAngle,
    keyTakeaways: [
      `Benchmark any offer against the April 2026 statutory weekly cap of £${STATUTORY_RATES_2026_27.weeklyCapGB} (GB) and £${STATUTORY_RATES_2026_27.weeklyCapNI} (NI).`,
      `Genuine ex-gratia termination pay is tax-free up to £${STATUTORY_RATES_2026_27.taxFreeLimit.toLocaleString('en-GB')} under s.403 ITEPA 2003; contractual notice and PENP (s.402D) are taxable.`,
      'Section 203(3) ERA 1996 requires independent legal advice for the agreement to be legally binding.',
      'Settlement talks do not pause the tribunal time limit (6 months less 1 day since 1 October 2026) without ACAS Early Conciliation.',
    ],
    sections,
    faqs,
    internalLinks: brief.internalLinkTargets.map((l) => ({
      href: ensureTrailingSlash(l.href),
      label: l.anchorText,
      context: l.reason,
    })),
    statutoryCitations: brief.statutoryReferences.map((r) => ({
      label: r.statute,
      url: r.url,
    })),
    embeddedTool: brief.embeddedTool,
  };

  draft.readTime = estimateReadTime(draft);
  return sanitizeDraft(draft);
}

export class GuideDrafterAgent {
  /**
   * Drafts a full long-form UK guide in strict JSON from a `GuideResearchBrief`.
   */
  public static async draftGuide(
    brief: GuideResearchBrief,
    memory?: Graph2MemorySnapshot,
    options?: { provider?: AIProvider }
  ): Promise<GuideDraftOutput> {
    const snap = memory ?? Graph2MemoryService.loadMemory();
    const topicKeywords = brief.primaryQuery.split(/\s+/).filter((w) => w.length >= 3);
    const memoryPrompt = Graph2MemoryService.formatPromptContext(snap, 'drafter', {
      mode: 'filtered',
      topicKeywords,
    });

    const staticSystemPrompt = `You are the Senior UK Employment Law Editorial Writer for SettlementCheck.co.uk.
Write clear, empathetic, authoritative UK employee guidance grounded in statute (ERA 1996, ITEPA 2003, Equality Act 2010, ACAS Code 1).

NON-NEGOTIABLE RULES:
1. Strict British UK English only ("solicitor", "redundancy", "tribunal", "holiday pay", and UK "-ise/-ising/-ised" spellings such as "formalising", "categorised", "recognised", "organising"). Never use US terms ("severance", "attorney", "layoff", "401k") or US "-ize" spellings.
2. ZERO em dashes (—) anywhere in the JSON. Use commas, colons, or full stops.
3. ZERO AI clichés ("delve", "tapestry", "furthermore", "moreover", "crucially", "navigating the complexities", "game-changer", "paramount", "seamlessly") and ZERO banned corporate buzzwords ("leverage", "don't worry", "reach out", "touch base").
4. ZERO fabricated stats or unverified claims (no "98% of employees", no "guaranteed win", no "free legal advice" — state clearly that employers typically contribute £350 to £500+ plus VAT upon completion, and no statutory duty exists).
5. Answer-First opening: \`answerFirstSummary\` MUST give the direct UK statutory answer with hard 2026 numbers in sentence 1.
6. April 2026 statutory rates (exact): Weekly cap GB £${STATUTORY_RATES_2026_27.weeklyCapGB}, NI £${STATUTORY_RATES_2026_27.weeklyCapNI}, Max basic award £${STATUTORY_RATES_2026_27.maxBasicAwardGB.toLocaleString('en-GB')}, Compensatory cap none from 1 January 2027 (£${STATUTORY_RATES_2026_27.compensatoryAwardLimitGB.toLocaleString('en-GB')} before), Tax-free limit £${STATUTORY_RATES_2026_27.taxFreeLimit.toLocaleString('en-GB')}, Employer Class 1A NIC ${(STATUTORY_RATES_2026_27.employerClass1ANICRate * 100).toFixed(1)}%, Vento bands £${VENTO_BANDS_2026_27.lowerMin.toLocaleString('en-GB')} to £${VENTO_BANDS_2026_27.upperMax.toLocaleString('en-GB')}+.
7. Vary sentence length naturally (short punchy sentences mixed with detailed statutory explanations).
8. Inline internal links: Weave at least 3 to 5 natural Markdown links like \`[settlement agreement calculator](/calculator/)\` or \`[discrimination settlement agreements guide](/guides/discrimination-settlement-agreements/)\` directly into body paragraphs and takeaways. NEVER write bare raw paths like \`/calculator/\` or \`/guides/.../\` in prose. Every internal link href MUST come verbatim from the brief's \`internalLinkTargets\` and end with a trailing slash.
9. Callout boxes: NEVER write lazy filler callouts like "Refer to the Employment Rights Act 1996, Section 162..." (the bottom Sources box already links to legislation.gov.uk). Use callouts ONLY for concrete worked £ examples, statutory traps, or omit them.
10. Keep \`title\` to 32-38 characters max (do NOT include "| SettlementCheck", as the site layout appends it automatically).
11. Target 1,000 to 1,400 words across 4 to 6 structured sections with concrete April 2026 UK worked £ examples. Optionally set \`calculatorCopy: { badge, title, subtitle, ctaText }\` so the embedded calculator headline matches this guide's exact intent.
12. Return ONLY valid JSON matching the requested schema.`;

    const userPrompt = `Draft a complete UK employee guide from this Research Brief:
${JSON.stringify(brief, null, 2)}

Target length: 900 to 1,400 words across 4 to 6 structured sections plus 4 to 6 Answer-First FAQs.
Return JSON with keys:
{
  "title": "SEO title <= 60 chars",
  "metaDescription": "130-155 chars",
  "h1": "H1 heading",
  "eyebrow": "short eyebrow",
  "breadcrumbLabel": "short breadcrumb",
  "answerFirstSummary": "2-3 sentences starting with the direct statutory answer and April 2026 numbers",
  "keyTakeaways": ["4 concise bullet takeaways"],
  "sections": [
    {
      "id": "kebab-case-id",
      "heading": "H2 heading",
      "paragraphs": ["paragraph 1", "paragraph 2"],
      "bullets": ["optional concise bullets"],
      "calloutTitle": "optional short box title",
      "calloutBody": "optional short statutory callout"
    }
  ],
  "faqs": [{ "q": "question", "a": "direct statutory answer (2-4 sentences)" }],
  "internalLinks": [{ "href": "/.../", "label": "anchor text", "context": "1 sentence why it helps" }],
  "statutoryCitations": [{ "label": "Act & Section", "url": "https://www.legislation.gov.uk/..." }]
}`;

    const fallback = buildDeterministicFallbackDraft(brief);

    try {
      const response = await callAI({
        tier: 'reasoning',
        provider: options?.provider,
        staticSystemPrompt,
        dynamicSystemContext: memoryPrompt,
        messages: [{ role: 'user', content: userPrompt }],
        temperature: 0.3,
        maxTokens: 8192,
        jsonMode: true,
      });

      if (response.provider === 'mock' || !response.content) {
        return { draft: fallback, providerUsed: response.provider || 'mock' };
      }

      const parsed = JSON.parse(response.content) as Partial<GuideDraftDocument>;
      const merged: GuideDraftDocument = {
        ...fallback,
        title: parsed.title || fallback.title,
        metaDescription: parsed.metaDescription || fallback.metaDescription,
        h1: parsed.h1 || fallback.h1,
        eyebrow: parsed.eyebrow || fallback.eyebrow,
        breadcrumbLabel: parsed.breadcrumbLabel || fallback.breadcrumbLabel,
        answerFirstSummary: parsed.answerFirstSummary || fallback.answerFirstSummary,
        keyTakeaways:
          Array.isArray(parsed.keyTakeaways) && parsed.keyTakeaways.length >= 3
            ? parsed.keyTakeaways
            : fallback.keyTakeaways,
        sections:
          Array.isArray(parsed.sections) && parsed.sections.length >= 3
            ? parsed.sections
            : fallback.sections,
        faqs: Array.isArray(parsed.faqs) && parsed.faqs.length >= 3 ? parsed.faqs : fallback.faqs,
        internalLinks:
          Array.isArray(parsed.internalLinks) && parsed.internalLinks.length >= 2
            ? parsed.internalLinks
            : fallback.internalLinks,
        statutoryCitations:
          Array.isArray(parsed.statutoryCitations) && parsed.statutoryCitations.length >= 2
            ? parsed.statutoryCitations
            : fallback.statutoryCitations,
        ...(parsed.calculatorCopy ? { calculatorCopy: parsed.calculatorCopy } : {}),
      };

      merged.readTime = estimateReadTime(merged);
      return { draft: sanitizeDraft(merged), providerUsed: response.provider };
    } catch (err) {
      console.warn('[GuideDrafterAgent] Falling back to deterministic draft:', err);
      return { draft: fallback, providerUsed: 'fallback' };
    }
  }

  /**
   * Targeted field-level patcher (Loop 1 compliance retry).
   * Patches ONLY the fields flagged by the Deterministic Guard or Adversarial Critic
   * so passing sections are never rewritten or destabilised.
   */
  public static async patchGuideDraftFields(
    draft: GuideDraftDocument,
    instructions: GuidePatchInstruction[],
    memory?: Graph2MemorySnapshot,
    options?: { strict?: boolean; provider?: AIProvider }
  ): Promise<GuideDraftOutput> {
    if (instructions.length === 0) {
      return { draft: sanitizeDraft(draft), providerUsed: 'noop' };
    }

    const snap = memory ?? Graph2MemoryService.loadMemory();
    const topicKeywords = (draft.primaryQuery || draft.slug).split(/[\s-]+/).filter((w) => w.length >= 3);
    const memoryPrompt = Graph2MemoryService.formatPromptContext(snap, 'drafter', {
      mode: 'filtered',
      topicKeywords,
    });

    const systemPrompt = `You are performing a SURGICAL JSON PATCH on an existing UK employment law guide draft for SettlementCheck.co.uk.
DO NOT rewrite unaffected sections. Fix ONLY the specific fields listed in PATCH_INSTRUCTIONS.
Enforce: UK English only, zero em dashes (—), zero AI clichés, zero fabricated statistics, exact April 2026 statutory rates (£${STATUTORY_RATES_2026_27.weeklyCapGB}/wk GB cap, £30,000 s.403 ITEPA exemption).
Return ONLY the complete patched GuideDraftDocument JSON.

${memoryPrompt}`;

    const userPrompt = `PATCH_INSTRUCTIONS:
${JSON.stringify(instructions, null, 2)}

CURRENT_DRAFT_JSON:
${JSON.stringify(draft, null, 2)}

Return the complete patched GuideDraftDocument JSON with ONLY the targeted issues fixed.`;

    try {
      const response = await callAI({
        tier: 'reasoning',
        provider: options?.provider,
        allowMockFallback: options?.strict ? false : undefined,
        systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
        temperature: 0.15,
        maxTokens: 8192,
        jsonMode: true,
      });

      if (response.provider === 'mock' || !response.content) {
        if (options?.strict) {
          throw new Error('AI revision failed: provider returned mock or empty content.');
        }
        return { draft: sanitizeDraft(draft), providerUsed: response.provider || 'mock' };
      }

      const parsed = JSON.parse(response.content) as Partial<GuideDraftDocument>;
      const patched: GuideDraftDocument = {
        ...draft,
        ...parsed,
        slug: draft.slug,
        primaryQuery: draft.primaryQuery,
        datePublished: draft.datePublished,
      };
      patched.readTime = estimateReadTime(patched);
      return { draft: sanitizeDraft(patched), providerUsed: response.provider };
    } catch (err) {
      if (options?.strict) {
        throw err instanceof Error ? err : new Error(String(err));
      }
      console.warn('[GuideDrafterAgent] Patch fallback (keeping sanitized draft):', err);
      return { draft: sanitizeDraft(draft), providerUsed: 'fallback' };
    }
  }

  /**
   * Substantive Editorial Co-Editor revision for human feedback from the Cockpit.
   * Unlike `patchGuideDraftFields()` (tiny compliance fixes), this mode is empowered to
   * expand thin sections, add worked £ examples, weave in verified inline internal links,
   * remove filler callouts, and align `calculatorCopy` to the page's exact search intent.
   */
  public static async reviseGuideDraft(
    draft: GuideDraftDocument,
    feedback: string,
    memory?: Graph2MemorySnapshot,
    options?: {
      strict?: boolean;
      provider?: AIProvider;
      availableInternalRoutes?: Array<{ href: string; title: string; category: string }>;
    }
  ): Promise<GuideDraftOutput> {
    const snap = memory ?? Graph2MemoryService.loadMemory();
    const topicKeywords = (draft.primaryQuery || draft.slug).split(/[\s-]+/).filter((w) => w.length >= 3);
    const memoryPrompt = Graph2MemoryService.formatPromptContext(snap, 'drafter', {
      mode: 'filtered',
      topicKeywords,
    });

    const routeListText =
      options?.availableInternalRoutes && options.availableInternalRoutes.length > 0
        ? options.availableInternalRoutes
            .map((r) => `- ${r.href} — ${r.title} (${r.category})`)
            .join('\n')
        : '- /calculator/ — Settlement & Redundancy Calculator (calculator)\n- /guides/ — UK Employment Guides (core)';

    const staticSystemPrompt = `You are the Senior UK Employment Law SEO Copywriter & Editorial Co-Editor for SettlementCheck.co.uk.
You are revising an existing guide draft based on direct founder editorial feedback.

YOU ARE EMPOWERED TO MAKE SUBSTANTIVE, HIGH-IMPACT EDITORIAL IMPROVEMENTS:
1. If the founder flags thin content or shallow coverage, expand the article substantially (target 1,000 to 1,500 words across 4 to 6 rich sections with concrete UK worked £ examples, edge cases, and practical employee guidance).
2. Inline Internal Links: Weave natural contextual Markdown links \`[descriptive anchor text](/path/)\` directly into body paragraphs and key takeaways (at least 3 to 5 relevant inline links across the article). ONLY use routes from VERIFIED_LIVE_ROUTES below (never invent URLs, and always include trailing slashes). Also update \`internalLinks\` (the bottom Related Guides cards) to feature the most intent-relevant live resources.
3. Callout Boxes (\`calloutTitle\` / \`calloutBody\`): NEVER leave lazy filler callouts like "Refer to the Employment Rights Act 1996, Section 162..." (the bottom Sources box already links to legislation.gov.uk). Either turn callouts into genuinely useful worked £ examples, critical traps, or practical checklists — OR omit \`calloutTitle\` and \`calloutBody\` completely.
4. Calculator Alignment (\`calculatorCopy\`): You MAY set \`calculatorCopy: { badge, title, subtitle, ctaText }\` so the embedded calculator headline and CTA match the exact intent of this page (for example, redundancy pay calculation on a redundancy page rather than generic settlement offer wording).
5. NON-NEGOTIABLE UK COMPLIANCE & BRAND RULES:
   - Strict British UK English only ("solicitor", "redundancy", "tribunal", "-ise/-ising/-ised"). Never US terms ("severance", "attorney", "layoff").
   - ZERO em dashes (—) anywhere in the JSON.
   - ZERO AI clichés ("delve", "tapestry", "furthermore", "moreover", "crucially", "navigating the complexities", "game-changer", "paramount", "seamlessly") and ZERO banned buzzwords ("leverage", "don't worry", "reach out", "touch base").
   - Exact April 2026 statutory rates: Weekly cap GB £${STATUTORY_RATES_2026_27.weeklyCapGB}, NI £${STATUTORY_RATES_2026_27.weeklyCapNI}, Max basic award £${STATUTORY_RATES_2026_27.maxBasicAwardGB.toLocaleString('en-GB')}, Tax-free limit £${STATUTORY_RATES_2026_27.taxFreeLimit.toLocaleString('en-GB')} (s.403 ITEPA 2003), PILON / PENP fully taxable (s.402D ITEPA 2003), Employer Class 1A NIC ${(STATUTORY_RATES_2026_27.employerClass1ANICRate * 100).toFixed(1)}%.
   - Keep \`title\` to 32-38 characters max (do NOT include "| SettlementCheck").
   - Preserve \`slug\`, \`primaryQuery\`, and \`datePublished\`.
   - Return ONLY valid JSON matching the full \`GuideDraftDocument\` schema.`;

    const userPrompt = `FOUNDER_EDITORIAL_FEEDBACK:
${feedback.trim()}

VERIFIED_LIVE_ROUTES (ONLY link to routes from this exact list, using Markdown [anchor text](/route/)):
${routeListText}

CURRENT_DRAFT_JSON:
${JSON.stringify(draft, null, 2)}

Address EVERY point in FOUNDER_EDITORIAL_FEEDBACK thoroughly and return the complete revised GuideDraftDocument JSON.`;

    try {
      const response = await callAI({
        tier: 'reasoning',
        provider: options?.provider,
        allowMockFallback: options?.strict ? false : undefined,
        staticSystemPrompt,
        dynamicSystemContext: memoryPrompt,
        messages: [{ role: 'user', content: userPrompt }],
        temperature: 0.35,
        maxTokens: 8192,
        jsonMode: true,
      });

      if (response.provider === 'mock' || !response.content) {
        if (options?.strict) {
          throw new Error('AI editorial revision failed: provider returned mock or empty content.');
        }
        return { draft: sanitizeDraft(draft), providerUsed: response.provider || 'mock' };
      }

      const parsed = JSON.parse(response.content) as Partial<GuideDraftDocument>;
      const revised: GuideDraftDocument = {
        ...draft,
        ...parsed,
        slug: draft.slug,
        primaryQuery: draft.primaryQuery,
        datePublished: draft.datePublished,
      };
      revised.readTime = estimateReadTime(revised);
      return { draft: sanitizeDraft(revised), providerUsed: response.provider };
    } catch (err) {
      if (options?.strict) {
        throw err instanceof Error ? err : new Error(String(err));
      }
      console.warn('[GuideDrafterAgent] Editorial revision fallback (keeping sanitized draft):', err);
      return { draft: sanitizeDraft(draft), providerUsed: 'fallback' };
    }
  }
}
