/**
 * Anti-AI Quality & E-E-A-T Evaluator Guardrail
 * Inspects generated copy to guarantee it is NEVER flagged as robotic, boilerplate, or low effort.
 * Enforces Google Helpful Content Guidelines & Search Quality Rater Guidelines:
 * - Eliminates AI cliché tropes ("delve", "furthermore", "navigating the complexities", "tapestry")
 * - Enforces human sentence rhythm variation (burstiness)
 * - Enforces Answer-First directness (immediate numeric/statutory answer in sentence 1)
 * - Strips corporate filler and passive constructions
 */

import {
  AntiAiQualityVerdict,
  ConversionCopyPackage,
  GuideDraftDocument,
  GuidePatchInstruction,
  LongFormGuideAuditResult,
} from '../types';
import { calculateSerpPixelWidth } from '../tools/serp-pixel-calculator';

export class AntiAiQualityGuard {
  private static readonly ROBOTIC_CLICHE_MARKERS = [
    /\bdelve\b/i,
    /\btapestry\b/i,
    /\btestament\b/i,
    /\bbeacon\b/i,
    /\bparamount\b/i,
    /\bfurthermore\b/i,
    /\bmoreover\b/i,
    /\bin summary\b/i,
    /\bin conclusion\b/i,
    /\bcrucially\b/i,
    /\bit is important to remember\b/i,
    /\bit is crucial to note\b/i,
    /\bit should be noted that\b/i,
    /\bnavigating the complexities\b/i,
    /\bnavigating the murky waters\b/i,
    /\bin the fast-paced modern\b/i,
    /\bgame-changer\b/i,
    /\btreasure trove\b/i,
    /\bseamlessly\b/i,
  ];

  private static readonly LOW_EFFORT_PASSIVE_OPENERS = [
    /^basically,/i,
    /^essentially,/i,
    /^simply put,/i,
    /^needless to say,/i,
    /^in general terms,/i,
  ];

  /**
   * Sanitizes copy by removing robotic markers and replacing with natural human phrasing
   */
  public static humanizeCopy(text: string): { humanizedText: string; improvements: string[] } {
    let clean = text;
    const improvements: string[] = [];

    // Replace robotic clichés
    for (const marker of this.ROBOTIC_CLICHE_MARKERS) {
      if (marker.test(clean)) {
        clean = clean.replace(marker, '');
        improvements.push(`Removed robotic AI cliché marker: ${marker.source}`);
      }
    }

    // Replace passive openers
    for (const opener of this.LOW_EFFORT_PASSIVE_OPENERS) {
      if (opener.test(clean)) {
        clean = clean.replace(opener, '');
        improvements.push(`Removed low-effort conversational opener: ${opener.source}`);
      }
    }

    clean = clean.replace(/\s{2,}/g, ' ').trim();
    return { humanizedText: clean, improvements };
  }

  /**
   * Evaluates burstiness (variance of sentence lengths)
   * Human writing features sharp contrast (short punchy sentences alternating with detailed ones).
   */
  public static calculateBurstiness(text: string): { score: number; sentenceLengths: number[] } {
    const sentences = text
      .split(/[.!?]+/)
      .map(s => s.trim().split(/\s+/).filter(Boolean).length)
      .filter(l => l > 0);

    if (sentences.length <= 1) {
      return { score: 75, sentenceLengths: sentences };
    }

    const mean = sentences.reduce((a, b) => a + b, 0) / sentences.length;
    const variance = sentences.reduce((acc, l) => acc + Math.pow(l - mean, 2), 0) / sentences.length;
    const stdDev = Math.sqrt(variance);

    // Higher stdDev means more human-like rhythmic variance
    const score = Math.min(100, Math.round(50 + stdDev * 10));
    return { score, sentenceLengths: sentences };
  }

  /**
   * Verifies Answer-First directness
   * Google rewards content where sentence 1 gives the direct statutory answer instead of introductory fluff.
   */
  public static verifyAnswerFirst(answerText: string): boolean {
    const firstSentence = answerText.split(/[.!?]+/)[0] || '';
    
    // Check if the first sentence contains hard numbers, caps, statutory references, or direct terms
    const hasNumericOrStatutory = 
      /£\d+|\d+ weeks?|Employment Rights Act|ITEPA|Section 203|capped at|statutory/i.test(firstSentence);

    const hasIntroFluff = 
      /when you receive|it depends on many factors|there are various things to consider/i.test(firstSentence);

    return hasNumericOrStatutory && !hasIntroFluff;
  }

  /**
   * Performs the full Anti-AI and E-E-A-T evaluation
   */
  public static evaluateQuality(copy: ConversionCopyPackage): AntiAiQualityVerdict {
    const fullText = `${copy.calibratedTitle} ${copy.calibratedMetaDescription} ${copy.answerFirstFaq.answer} ${copy.contextualInternalLinkBlock.surroundingText}`;

    const roboticMarkersFound: string[] = [];
    for (const marker of this.ROBOTIC_CLICHE_MARKERS) {
      if (marker.test(fullText)) {
        roboticMarkersFound.push(marker.source);
      }
    }

    const burstiness = this.calculateBurstiness(copy.answerFirstFaq.answer);
    const answerFirst = this.verifyAnswerFirst(copy.answerFirstFaq.answer);

    const { improvements } = this.humanizeCopy(fullText);

    // Score computation
    let score = 95;
    if (roboticMarkersFound.length > 0) score -= roboticMarkersFound.length * 15;
    if (!answerFirst) score -= 20;
    if (burstiness.score < 60) score -= 15;
    if (fullText.includes('—')) score -= 10; // Em dash penalty

    score = Math.max(0, Math.min(100, score));
    const isLowEffort = score < 75;

    return {
      authenticityScore: score,
      isLowEffort,
      burstinessScore: burstiness.score,
      answerFirstVerified: answerFirst,
      roboticMarkersFound,
      humanTouchImprovements: improvements,
    };
  }

  private static readonly BANNED_US_TERMS: RegExp[] = [
    /\bseverance\b/i,
    /\battorney\b/i,
    /\blawsuit\b/i,
    /\b401\s*\(?k\)?\b/i,
    /\bat-will employment\b/i,
    /\blayoffs?\b/i,
  ];

  private static readonly UNVERIFIED_CLAIM_MARKERS: Array<{ pattern: RegExp; reason: string }> = [
    {
      pattern: /\bguaranteed\s+(payout|settlement|win|increase|uplift)\b/i,
      reason: 'Prohibited guaranteed outcome claim (SRA/CMA CAP Code violation).',
    },
    {
      pattern: /\bemployer\s+must\s+(pay|cover|fund)\s+(your|all)\s+legal\s+fees\b/i,
      reason: 'Inaccurate UK law: employers have no statutory duty to pay legal fees under s.203 ERA 1996 (contributions are a commercial standard, typically £350-£500+ plus VAT).',
    },
    {
      pattern: /\b100%\s+free\s+legal\s+advice\b/i,
      reason: 'Misleading fee claim: describe employer fee contribution accurately as capped upon completion.',
    },
    {
      pattern: /\b(9[0-9]|100)%\s+of\s+(employees|uk\s+workers|settlements)\b/i,
      reason: 'Unverified vanity percentage statistic (EBIAP zero-fabrication rule).',
    },
    {
      pattern: /\bleverage\b/i,
      reason: 'Banned corporate buzzword "leverage" (scan-copy-brand P2). Use "negotiating position", "advantage", or "strength".',
    },
    {
      pattern: /\b(don't\s+worry|reach\s+out|touch\s+base)\b/i,
      reason: 'Banned corporate/patronising buzzword (scan-copy-brand P2). Use plain UK phrasing.',
    },
    {
      pattern: /\b(modeling|optimizer|finalize|finalizing|formalize|formalizing|formalized|categorize|categorizing|categorized|organize|organizing|organized|prioritize|prioritizing|recognize|recognizing|recognized|summarize|summarizing|minimize|minimizing|maximize|maximizing|honor|honored)\b/i,
      reason: 'US English spelling detected (scan-copy-brand P1). Use British English ("modelling", "optimiser", "finalise", "formalising", "categorised", "recognised", "honour").',
    },
    {
      pattern: /\b(what to say to your employer|you should ask for|do not accept this offer|without prejudice proposal)\b/i,
      reason: 'Prescriptive legal phrasing violates SRA boundary standards (scan-copy-brand P1). Use descriptive phrasing.',
    },
    {
      pattern: /\b(legal right to 10 days|cannot withdraw the offer (?:for|within) 10 days)\b/i,
      reason: 'Unqualified 10-day right claim (scan-copy-brand P1): ACAS 10 calendar days is guidance, not a binding right.',
    },
  ];

  /**
   * Deterministic long-form guide compliance & editorial quality gate for Graph 2.
   * Produces field-scoped `patchInstructions` so Loop 1 retries patch ONLY failing fields.
   */
  public static auditLongFormGuideDraft(draft: GuideDraftDocument): LongFormGuideAuditResult {
    const violations: LongFormGuideAuditResult['violations'] = [];
    const patchInstructions: GuidePatchInstruction[] = [];

    const fieldsToScan: Array<{ path: string; text: string }> = [
      { path: 'title', text: draft.title },
      { path: 'metaDescription', text: draft.metaDescription },
      { path: 'h1', text: draft.h1 },
      { path: 'answerFirstSummary', text: draft.answerFirstSummary },
      ...draft.keyTakeaways.map((t, i) => ({ path: `keyTakeaways[${i}]`, text: t })),
      ...draft.sections.flatMap((s, si) => [
        { path: `sections[${si}].heading`, text: s.heading },
        ...s.paragraphs.map((p, pi) => ({ path: `sections[${si}].paragraphs[${pi}]`, text: p })),
        ...(s.bullets || []).map((b, bi) => ({ path: `sections[${si}].bullets[${bi}]`, text: b })),
        ...(s.calloutBody ? [{ path: `sections[${si}].calloutBody`, text: s.calloutBody }] : []),
      ]),
      ...draft.faqs.flatMap((f, fi) => [
        { path: `faqs[${fi}].q`, text: f.q },
        { path: `faqs[${fi}].a`, text: f.a },
      ]),
    ];

    for (const field of fieldsToScan) {
      if (field.text.includes('—')) {
        violations.push({
          severity: 'CRITICAL',
          code: 'EM_DASH_FORBIDDEN',
          fieldPath: field.path,
          message: `Em dash (—) detected in ${field.path}.`,
        });
        patchInstructions.push({
          fieldPath: field.path,
          issue: 'Contains forbidden em dash (—)',
          fixInstruction: 'Replace em dashes with commas, colons, or full stops.',
        });
      }

      for (const usPattern of this.BANNED_US_TERMS) {
        if (usPattern.test(field.text)) {
          violations.push({
            severity: 'CRITICAL',
            code: 'US_TERMINOLOGY',
            fieldPath: field.path,
            message: `US employment term (${usPattern.source}) detected in ${field.path}.`,
          });
          patchInstructions.push({
            fieldPath: field.path,
            issue: `Contains US term matching ${usPattern.source}`,
            fixInstruction: 'Replace with UK employment terminology (settlement agreement, solicitor, redundancy, tribunal).',
          });
        }
      }

      for (const claim of this.UNVERIFIED_CLAIM_MARKERS) {
        if (claim.pattern.test(field.text)) {
          violations.push({
            severity: 'CRITICAL',
            code: 'UNVERIFIED_OR_INACCURATE_CLAIM',
            fieldPath: field.path,
            message: `${claim.reason} (${field.path})`,
          });
          patchInstructions.push({
            fieldPath: field.path,
            issue: claim.reason,
            fixInstruction: 'Rewrite to ground strictly in UK statute (ERA 1996 / ITEPA 2003) without unverified stats or guarantees.',
          });
        }
      }

      for (const cliche of this.ROBOTIC_CLICHE_MARKERS) {
        if (cliche.test(field.text)) {
          violations.push({
            severity: 'WARNING',
            code: 'AI_CLICHE',
            fieldPath: field.path,
            message: `Robotic AI cliché (${cliche.source}) detected in ${field.path}.`,
          });
          patchInstructions.push({
            fieldPath: field.path,
            issue: `Contains robotic AI cliché ${cliche.source}`,
            fixInstruction: 'Replace with direct, plain-English UK prose.',
          });
        }
      }

      if (/\b£(700|719)\b/.test(field.text) && !/2024|2025|previous|prior|before\s+6\s+april\s+2026/i.test(field.text)) {
        violations.push({
          severity: 'CRITICAL',
          code: 'STALE_STATUTORY_CAP',
          fieldPath: field.path,
          message: `Pre-April 2026 weekly cap (£700/£719) referenced without historical context in ${field.path}. Use £751 (GB) / £783 (NI).`,
        });
        patchInstructions.push({
          fieldPath: field.path,
          issue: 'Outdated weekly pay cap without historical qualifier',
          fixInstruction: 'Update to the April 2026 GB weekly cap of £751 (£783 in Northern Ireland).',
        });
      }
    }

    // Rendered Title SSR Pixel Guard (matches scripts/audit/scan-rendered-titles.ts: "%s | SettlementCheck" <= 580px)
    const effectiveTitle = draft.title.includes('SettlementCheck')
      ? draft.title
      : `${draft.title} | SettlementCheck`;
    const titlePixelWidth = calculateSerpPixelWidth(effectiveTitle);
    if (titlePixelWidth > 570 || effectiveTitle.length > 60) {
      violations.push({
        severity: 'CRITICAL',
        code: 'TITLE_PIXEL_OVERFLOW',
        fieldPath: 'title',
        message: `Rendered title "${effectiveTitle}" is ${effectiveTitle.length} chars / ${titlePixelWidth}px (limit: 60 chars, 570px).`,
      });
      patchInstructions.push({
        fieldPath: 'title',
        issue: `Title renders at ${titlePixelWidth}px (${effectiveTitle.length} chars) with " | SettlementCheck" suffix, exceeding the 580px SERP guard.`,
        fixInstruction:
          'Shorten `title` (without "| SettlementCheck") to 34-39 characters max so the full rendered title fits comfortably under 570px.',
      });
    }

    // Internal link trailing slash verification
    draft.internalLinks.forEach((link, idx) => {
      if (link.href.startsWith('/') && link.href !== '/' && !link.href.endsWith('/')) {
        violations.push({
          severity: 'CRITICAL',
          code: 'MISSING_TRAILING_SLASH',
          fieldPath: `internalLinks[${idx}].href`,
          message: `Internal link "${link.href}" is missing a trailing slash.`,
        });
        patchInstructions.push({
          fieldPath: `internalLinks[${idx}].href`,
          issue: 'Missing trailing slash on internal link',
          fixInstruction: `Append trailing slash: "${link.href}/"`,
        });
      }
    });

    // Structure & Answer-First verification
    const answerFirstVerified = this.verifyAnswerFirst(draft.answerFirstSummary);
    if (!answerFirstVerified) {
      violations.push({
        severity: 'WARNING',
        code: 'ANSWER_FIRST_WEAK',
        fieldPath: 'answerFirstSummary',
        message: 'answerFirstSummary sentence 1 should state a direct UK statutory rule or April 2026 figure.',
      });
      patchInstructions.push({
        fieldPath: 'answerFirstSummary',
        issue: 'Weak Answer-First opening',
        fixInstruction: 'Open sentence 1 with the direct UK statutory rule and April 2026 figure (£751/wk cap or £30,000 s.403 exemption).',
      });
    }

    if (draft.sections.length < 4) {
      violations.push({
        severity: 'CRITICAL',
        code: 'INSUFFICIENT_SECTIONS',
        fieldPath: 'sections',
        message: `Draft has only ${draft.sections.length} section(s); minimum is 4 structured sections.`,
      });
      patchInstructions.push({
        fieldPath: 'sections',
        issue: `Only ${draft.sections.length} section(s) present (minimum 4).`,
        fixInstruction:
          'Expand the guide to at least 4 distinct, substantive sections with concrete UK statutory rules, worked £ examples, and practical employee guidance.',
      });
    }

    if (draft.faqs.length < 3) {
      violations.push({
        severity: 'CRITICAL',
        code: 'INSUFFICIENT_FAQS',
        fieldPath: 'faqs',
        message: `Draft has only ${draft.faqs.length} FAQs; minimum is 3.`,
      });
      patchInstructions.push({
        fieldPath: 'faqs',
        issue: `Only ${draft.faqs.length} FAQ(s) present (minimum 3).`,
        fixInstruction: 'Provide at least 4 concise, Answer-First UK statutory FAQs.',
      });
    }

    // Filler callout blocker: reject lazy "Refer to the Employment Rights Act 1996, Section X..." boxes with no substance
    draft.sections.forEach((section, si) => {
      const body = section.calloutBody?.trim();
      if (!body) return;
      const bodyWords = body.split(/\s+/).filter(Boolean).length;
      const isLazyPointer =
        /^\s*(refer to|see|consult|check|read)\s+(the\s+)?(employment rights act|itepa|equality act|acas|section\s+\d+|s\.\s*\d+)/i.test(
          body
        ) &&
        bodyWords < 28 &&
        !/£\d/.test(body);
      if (isLazyPointer) {
        violations.push({
          severity: 'CRITICAL',
          code: 'FILLER_CALLOUT',
          fieldPath: `sections[${si}].calloutBody`,
          message: `Lazy filler callout in sections[${si}] ("${body}") adds no value (the bottom Sources box already links to legislation.gov.uk).`,
        });
        patchInstructions.push({
          fieldPath: `sections[${si}].calloutBody`,
          issue: 'Lazy "Refer to Act/Section" filler callout with no worked example or actionable guidance.',
          fixInstruction:
            'Replace with a concrete UK worked £ example or practical statutory trap, OR omit calloutTitle and calloutBody on this section.',
        });
      }
    });

    // Inline contextual Markdown link density check (strip URLs before counting words)
    const inlineLinkRegex = /\[([^\]]+)\]\((\/[a-z0-9\-\/]+\/?)\)/gi;
    const inlineLinkTargets = new Set<string>();
    const proseFieldsForLinks = [
      draft.answerFirstSummary,
      ...draft.keyTakeaways,
      ...draft.sections.flatMap((s) => [...s.paragraphs, ...(s.bullets || []), s.calloutBody || '']),
      ...draft.faqs.map((f) => f.a),
    ];
    for (const chunk of proseFieldsForLinks) {
      let m: RegExpExecArray | null;
      inlineLinkRegex.lastIndex = 0;
      while ((m = inlineLinkRegex.exec(chunk)) !== null) {
        inlineLinkTargets.add(m[2].toLowerCase());
      }
    }
    const inlineBodyLinks = inlineLinkTargets.size;
    if (inlineBodyLinks < 3) {
      violations.push({
        severity: 'CRITICAL',
        code: 'INSUFFICIENT_INLINE_LINKS',
        fieldPath: 'sections',
        message: `Draft has only ${inlineBodyLinks} unique inline contextual internal link(s) in prose; minimum is 3 natural Markdown links [anchor text](/route/).`,
      });
      patchInstructions.push({
        fieldPath: 'sections',
        issue: `Only ${inlineBodyLinks} inline contextual internal link(s) found (minimum 3).`,
        fixInstruction:
          'Weave at least 3 natural contextual Markdown links [descriptive anchor text](/route/) into body paragraphs or key takeaways using verified routes from internalLinks (e.g. /calculator/ and relevant /guides/.../).',
      });
    }

    const fullProse = fieldsToScan
      .map((f) => f.text.replace(/\[([^\]]+)\]\(\/[a-z0-9\-\/]+\/?\)/gi, '$1'))
      .join(' ');
    const wordCount = fullProse.split(/\s+/).filter(Boolean).length;
    const burstiness = this.calculateBurstiness(fullProse);

    if (wordCount < 900) {
      violations.push({
        severity: 'CRITICAL',
        code: 'THIN_CONTENT',
        fieldPath: 'sections',
        message: `Draft is too thin (${wordCount} words; minimum is 900 words). Expand sections with UK worked £ examples, edge cases, and practical employee guidance.`,
      });
      patchInstructions.push({
        fieldPath: 'sections',
        issue: `Thin content (${wordCount} words; minimum 900 words).`,
        fixInstruction:
          'Expand the guide sections to 1,000-1,400 words total by adding concrete April 2026 worked £ examples, statutory edge cases, and clear practical steps for UK employees.',
      });
    }

    const criticalCount = violations.filter((v) => v.severity === 'CRITICAL').length;
    const warningCount = violations.filter((v) => v.severity === 'WARNING').length;

    let authenticityScore = 96 - criticalCount * 15 - warningCount * 5;
    if (burstiness.score < 55) authenticityScore -= 10;
    authenticityScore = Math.max(0, Math.min(100, authenticityScore));

    return {
      passed: criticalCount === 0 && authenticityScore >= 75,
      wordCount,
      authenticityScore,
      burstinessScore: burstiness.score,
      answerFirstVerified,
      violations,
      patchInstructions,
    };
  }
}
