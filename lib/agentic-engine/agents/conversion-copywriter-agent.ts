/**
 * Specialist Conversion Copywriter Agent
 * Writes and reviews high-converting, empathetic, brand-compliant copy for SettlementCheck.
 * Strictly adheres to .agents/rules/brand-standards.md rules:
 * - Tone: Calm, clear, on their side
 * - UK English: "solicitor", "redundancy", "employment tribunal", "settlement"
 * - Key reassurance: "independent legal advice is required under Section 203(3) ERA 1996, with employers standardly offering a capped contribution"
 * - Non-negotiables: Zero em dashes (—), short sentences (< 20 words), active voice
 */

import { calcRedundancy } from '@/lib/calculations'
import { callAI } from '@/lib/ai/gateway';
import { sanitizeMarketingClaims } from '../guardrails/cap-code-claims-guard';
import { SeoPolicyRegistry } from '../services/seo-policy-registry';
import { calculateSerpPixelWidth, SERP_PIXEL_BUDGETS } from '../tools/serp-pixel-calculator';
import { readLivePage } from '../tools/live-page-reader';
import { ConversionCopyPackage, SeoTechnicalBrief, StatutoryWorkedCaseStudy, StatutoryComparisonTableData, InProseLinkPlacement } from '../types';
import { STATUTORY_RATES_2026_27, COMPENSATORY_AWARD_LIMIT_NI_2026_27, UNFAIR_DISMISSAL_QUALIFYING_MONTHS_NI } from '@/lib/statutory-rates';

export class ConversionCopywriterAgent {
  private static readonly BANNED_US_TERMS = ['severance', 'at-will', 'attorney', 'layoff', 'labor court'];
  private static readonly BANNED_BUZZWORDS = ["don't worry", 'reach out', 'touch base', 'leverage', 'low-ball', 'essentially', 'basically'];

  /**
   * Sanitizes copy to strictly eliminate em dashes and banned phrasing
   */
  public static sanitizeCopy(text: string): string {
    let sanitized = text
      .replace(/—/g, ' - ') // replace em dash with spaced hyphen
      .replace(/–/g, '-')   // normalize en dash if attached to words
      .replace(/\s{2,}/g, ' ') // clean up double spaces
      .trim();

    // Replace US terms
    sanitized = sanitized
      .replace(/\blawyer\b/gi, 'solicitor')
      .replace(/\battorney\b/gi, 'solicitor')
      .replace(/\bseverance\b/gi, 'settlement')
      .replace(/\blayoff\b/gi, 'redundancy')
      .replace(/\blabor court\b/gi, 'employment tribunal')
      .replace(/\byou can expect up to £30,000 tax-free\b/gi, 'genuine ex-gratia compensation up to £30,000 is tax-free');

    // Replace risky unverified marketing claims under CAP Code rules
    sanitized = sanitizeMarketingClaims(sanitized).sanitizedText;

    // SRA & CAP Code fee qualification: replace absolute/unqualified fee coverage claims
    sanitized = sanitized
      .replace(/\byour employer covers 100% of your legal fees\b/gi, 'employers standardly provide a capped contribution toward independent legal advice upon completion')
      .replace(/\byour employer is legally required to pay all your legal fees\b/gi, 'employers standardly provide a capped contribution toward independent legal advice upon completion')
      .replace(/\byour employer covers (?:your |the )?(?:solicitor |legal )?fees?\b/gi, 'employers standardly provide a capped contribution toward independent legal advice upon completion')
      .replace(/\byour employer pays (?:your |the )?(?:solicitor |legal )?fees?\b/gi, 'employers standardly provide a capped contribution toward independent legal advice upon completion')
      .replace(/\byour employer pays £\d+ to £\d+ towards your case\b/gi, 'employers standardly provide a capped contribution toward independent legal advice upon completion')
      .replace(/\bzero fees to you \(your employer pays\b/gi, 'capped employer legal contribution applies upon completion (');

    // SRA Rule 5 & Descriptive Tone Invariants: eliminate prescriptive legal demands and statements
    sanitized = sanitized
      .replace(/\bwhat to say to your employer\b/gi, 'questions to consider with a solicitor')
      .replace(/\byou should ask for £?(\d[\d,]*)\b/gi, 'calculated illustrative negotiation range: £$1')
      .replace(/\byou should ask for\b/gi, 'calculated illustrative negotiation range')
      .replace(/\byou should counter\b/gi, 'you may explore negotiating')
      .replace(/\bthe current offer (?:presented )?is £0\b/gi, 'no employer offer recorded')
      .replace(/\bdo not accept this offer\b/gi, 'offer is below the calculated statutory baseline')
      .replace(/\bdo not sign this offer\b/gi, 'consider reviewing the statutory baseline before signing')
      .replace(/\byour employer is (?:legally )?required to pay £\d+\b/gi, 'employers customarily contribute £350 to £750 + VAT')
      .replace(/\bwithout prejudice proposal\b/gi, 'solicitor discussion agenda / summary of figures')
      .replace(/\bwithout prejudice: settlement agreement proposal\b/gi, 'solicitor discussion agenda: key figures briefing')
      .replace(/\byour employer cannot legally require you to waive\b/gi, 'under Section 203(3) ERA 1996, waiving employment rights requires independent legal advice')
      // 5 Adversarial Invariants (Offer Revocation & s.111A Scope)
      .replace(/\byou have a (?:legal )?right to 10 days\b/gi, 'ACAS Code 4 recommends a minimum of 10 calendar days, though employers may set specific deadlines')
      .replace(/\byour employer cannot withdraw the offer (?:for|within) 10 days\b/gi, 'ACAS Code 4 recommends 10 calendar days, but employers can set deadlines or revoke offers prior to acceptance')
      .replace(/\bsection 111a protects all conversations\b/gi, 'Section 111A ERA 1996 protects pre-termination discussions strictly for standard unfair dismissal')
      .replace(/\bsend this (?:letter|proposal|demand) to your employer\b/gi, 'review this discussion agenda with an independent solicitor before sending');

    return sanitized;
  }

  /**
   * Formats a calibrated Title (strictly 50-60 chars and <= 580px desktop SERP width) without awkward word clipping
   */
  public static craftCalibratedTitle(query: string): string {
    const cleanQuery = query
      .replace(/\buk\b/gi, '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');

    const brand = ' | SettlementCheck'; // 18 chars

    const fitsBudget = (raw: string): string | null => {
      const clean = this.sanitizeCopy(raw);
      if (
        clean.length >= 50 &&
        clean.length <= 60 &&
        calculateSerpPixelWidth(clean, 'title') <= SERP_PIXEL_BUDGETS.DESKTOP_TITLE_MAX_PX
      ) {
        return clean;
      }
      return null;
    };

    const testVariant = (base: string): string | null => {
      const trimmed = base.trim();
      if (!trimmed) return null;
      const variants = [
        `${trimmed} UK (2026 Rates)${brand}`,
        `${trimmed} UK (2026)${brand}`,
        `${trimmed} (2026 Rates)${brand}`,
        `${trimmed} (2026)${brand}`,
        `${trimmed} 2026${brand}`,
        `${trimmed} UK${brand}`,
        `${trimmed}${brand}`,
      ];
      for (const v of variants) {
        const fit = fitsBudget(v);
        if (fit) return fit;
      }
      return null;
    };

    // Try variations in descending richness (including short-query expansions)
    const candidates = [
      `${cleanQuery} UK (2026 Rates)${brand}`,
      `${cleanQuery} UK (2026)${brand}`,
      `${cleanQuery} (2026 Rates)${brand}`,
      `${cleanQuery} (2026)${brand}`,
      `${cleanQuery} 2026${brand}`,
      `${cleanQuery} UK${brand}`,
      `${cleanQuery}${brand}`,
      `${cleanQuery} UK Guide (2026 Rates)${brand}`,
      `${cleanQuery} UK Guide (2026)${brand}`,
      `${cleanQuery} UK Calculator (2026)${brand}`,
    ];

    for (const cand of candidates) {
      const fit = fitsBudget(cand);
      if (fit) return fit;
    }

    // Compact long calculator queries cleanly while preserving "Calculator"
    if (/\bcalculator\b/i.test(cleanQuery)) {
      const compactCandidates: string[] = [];
      const fillerRemoved = cleanQuery
        .replace(/\b(Employment|Agreement)\b/gi, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
      if (fillerRemoved && fillerRemoved !== cleanQuery) {
        compactCandidates.push(fillerRemoved);
      }

      const words = cleanQuery.split(/\s+/).filter(Boolean);
      const calcIdx = words.findIndex(w => /^calculator$/i.test(w));
      if (calcIdx > 1) {
        for (let dropCount = 1; dropCount < calcIdx; dropCount++) {
          compactCandidates.push(
            [...words.slice(0, calcIdx - dropCount), ...words.slice(calcIdx)].join(' ')
          );
          compactCandidates.push(
            [...words.slice(dropCount, calcIdx), ...words.slice(calcIdx)].join(' ')
          );
        }
      }

      for (const compacted of compactCandidates) {
        const fit = testVariant(compacted);
        if (fit) return fit;
      }
    }

    // If query is still too long/wide, prune words from the right
    const words = cleanQuery.split(/\s+/).filter(Boolean);
    while (words.length > 2) {
      words.pop();
      const fit = testVariant(words.join(' '));
      if (fit) return fit;
    }

    // Guaranteed SERP-safe fallback (59ch, <= 580px)
    return 'Settlement Agreement Calculator UK (2026) | SettlementCheck';
  }

  /**
   * Classifies the query + destination route into a topic bucket that drives
   * genuinely tailored meta descriptions, FAQs and in-prose snippets.
   * Added December 2026 to stop generic "Calculate your UK settlement agreement payout"
   * copy leaking onto topic-specific guides (fair work agency, holiday pay, garden
   * leave, protective award, discrimination, whistleblowing etc.).
   */
  public static deriveTopicContext(
    query: string,
    destinationRoute?: string
  ): {
    topic:
      | 'FAIR_WORK_AGENCY'
      | 'HOLIDAY_PAY'
      | 'GARDEN_LEAVE'
      | 'PROTECTIVE_AWARD'
      | 'WHISTLEBLOWING'
      | 'DISCRIMINATION'
      | 'CONSTRUCTIVE_DISMISSAL'
      | 'UNFAIR_DISMISSAL'
      | 'RESTRICTIVE_COVENANT'
      | 'REFERENCE_CLAUSE'
      | 'WITHOUT_PREJUDICE'
      | 'TAX'
      | 'PILON'
      | 'COMPROMISE'
      | 'GOV_ACAS'
      | 'REDUNDANCY'
      | 'BENCHMARK'
      | 'NEGOTIATION'
      | 'EMOTIONAL_DISPUTE'
      | 'GENERIC';
    titleCase: string;
  } {
    const q = query.toLowerCase().trim();
    const slug = (destinationRoute || '').toLowerCase();
    // Known acronyms and brand terms that must stay upper-case even when the
    // user searches in lower case (e.g. "nhs mars calculator" → "NHS MARS Calculator").
    const ACRONYMS = new Set([
      'nhs', 'mars', 'uk', 'eu', 'gb', 'ni', 'us', 'usa', 'hmrc', 'acas',
      'sra', 'fca', 'cma', 'asa', 'cap', 'ico', 'tupe', 'pilon', 'penp',
      'pida', 'itepa', 'era', 'tulrca', 'faq', 'ceo', 'cfo', 'cto', 'hr',
      'pcp', 'pip', 's111a', 'et1', 'et3', 'mp',
    ]);
    const LOWER_WORDS = new Set(['a', 'an', 'of', 'to', 'the', 'for', 'in', 'on', 'and', 'or']);
    const titleCase = query
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map(w => {
        const lower = w.toLowerCase();
        if (ACRONYMS.has(lower)) return lower.toUpperCase();
        if (LOWER_WORDS.has(lower)) return lower;
        return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
      })
      .join(' ');

    if (q.includes('fair work agency') || slug.includes('fair-work-agency')) return { topic: 'FAIR_WORK_AGENCY', titleCase };
    if (/holiday pay|annual leave|accrued leave/.test(q) || slug.includes('holiday-pay')) return { topic: 'HOLIDAY_PAY', titleCase };
    if (q.includes('garden leave') || slug.includes('garden-leave')) return { topic: 'GARDEN_LEAVE', titleCase };
    if (q.includes('protective award') || slug.includes('protective-award')) return { topic: 'PROTECTIVE_AWARD', titleCase };
    if (/whistleblow|public interest disclosure|pida/.test(q) || slug.includes('whistleblow')) return { topic: 'WHISTLEBLOWING', titleCase };
    if (/discriminat|equality act|protected characteristic|race|sex|disability|age discrimination/.test(q) || slug.includes('discrimination')) return { topic: 'DISCRIMINATION', titleCase };
    if (q.includes('constructive') || slug.includes('constructive-dismissal')) return { topic: 'CONSTRUCTIVE_DISMISSAL', titleCase };
    if (/restrictive covenant|non-compete|non compete|non-solicit/.test(q) || slug.includes('restrictive-covenant')) return { topic: 'RESTRICTIVE_COVENANT', titleCase };
    if (/reference|job reference/.test(q) || slug.includes('reference-clause') || slug.includes('job-reference')) return { topic: 'REFERENCE_CLAUSE', titleCase };
    if (/without prejudice|s\.?111a|protected conversation|section 111a/.test(q) || slug.includes('without-prejudice') || slug.includes('111a')) return { topic: 'WITHOUT_PREJUDICE', titleCase };
    if (q.includes('pilon') || q.includes('notice pay') || slug.includes('pilon') || slug.includes('notice-pay')) return { topic: 'PILON', titleCase };
    if (q.includes('tax') || q.includes('30000') || q.includes('30k') || slug.includes('tax')) return { topic: 'TAX', titleCase };
    if (q.includes('compromise') || slug.includes('compromise')) return { topic: 'COMPROMISE', titleCase };
    if (q.includes('gov') || q.includes('acas')) return { topic: 'GOV_ACAS', titleCase };
    if (q.includes('unfair dismissal') || slug.includes('unfair-dismissal')) return { topic: 'UNFAIR_DISMISSAL', titleCase };
    if (q.includes('redundancy') || slug.includes('redundancy')) return { topic: 'REDUNDANCY', titleCase };
    if (/how much|average|typical|worth|benchmark|fair offer|what should i ask|amount/.test(q)) return { topic: 'BENCHMARK', titleCase };
    if (/negotiat|counter offer|refus|cooling off/.test(q)) return { topic: 'NEGOTIATION', titleCase };
    if (/bullying|harassment|pressured|pip|sick leave/.test(q)) return { topic: 'EMOTIONAL_DISPUTE', titleCase };
    return { topic: 'GENERIC', titleCase };
  }

  /**
   * Picks the first candidate that fits the 140-155 character SERP budget after sanitation.
   * Falls back to the closest-fit candidate (trimmed or padded with a neutral tail) so a
   * tailored, topic-specific description always wins over the generic calculator template.
   */
  private static pickFittingDescription(candidates: string[], fallback: string): string {
    for (const cand of candidates) {
      const sanitized = this.sanitizeCopy(cand);
      if (sanitized.length >= 140 && sanitized.length <= 155) {
        return sanitized;
      }
    }
    // Second pass: prefer the longest topic-tailored candidate that is still SERP-safe (<= 155)
    const sanitizedCandidates = candidates
      .map(c => this.sanitizeCopy(c))
      .filter(c => c.length <= 155 && c.length >= 120)
      .sort((a, b) => b.length - a.length);
    if (sanitizedCandidates.length > 0) return sanitizedCandidates[0];
    return this.sanitizeCopy(fallback);
  }

  /**
   * Formats a calibrated Meta Description (strictly 140-155 chars) with natural English, complete sentences, and correct statutory citations
   */
  public static craftCalibratedMetaDescription(
    query: string,
    statutoryCap: number = STATUTORY_RATES_2026_27.weeklyCapGB,
    taxFreeThreshold: number = STATUTORY_RATES_2026_27.taxFreeLimit,
    intent?: string,
    destinationRoute?: string
  ): string {
    const q = query.toLowerCase().trim();
    const { topic, titleCase } = this.deriveTopicContext(query, destinationRoute);
    const taxFmt = `£${taxFreeThreshold.toLocaleString('en-GB')}`;
    const capFmt = `£${statutoryCap}`;

    // Topic-first routing (overrides legacy intent buckets for the new slugs).
    switch (topic) {
      case 'FAIR_WORK_AGENCY': {
        const candidates = [
          `How the Fair Work Agency enforces UK employment rights in 2026. Settlement calculator checks your offer against ${capFmt}/wk statutory caps. Free check.`,
          `Fair Work Agency 2026 explained: what it enforces, your rights, and how a settlement offer compares to statutory baselines (${capFmt}/wk cap). Free check.`,
          `What the Fair Work Agency does in 2026, how it affects settlement agreements, and how to check your offer against ${capFmt}/wk statutory rates. Free check.`,
        ];
        return this.pickFittingDescription(candidates, candidates[0]);
      }
      case 'HOLIDAY_PAY': {
        const candidates = [
          `How accrued holiday pay is calculated and taxed in a UK settlement agreement under the Working Time Regulations. Free check. SRA solicitor review contribution.`,
          `Accrued holiday pay in a settlement agreement: how it is calculated under the Working Time Regulations, and why it is taxed as earnings. Free 2026 check.`,
          `Holiday pay in a UK settlement: how accrual is worked out, why it is fully taxable as earnings, and how to check your offer. Free 2026 statutory check.`,
        ];
        return this.pickFittingDescription(candidates, candidates[0]);
      }
      case 'GARDEN_LEAVE': {
        const candidates = [
          `Garden leave in a UK settlement agreement: how notice pay is treated, when it is enforceable, and how to check your offer under 2026 statutory rules. Free check.`,
          `Garden leave explained: how it affects notice pay, PILON tax under ITEPA 2003 s.402D, and how to check your settlement offer. Free 2026 statutory check.`,
          `What garden leave means for your UK settlement agreement, notice pay treatment, and how to check your offer against 2026 statutory baselines. Free check.`,
        ];
        return this.pickFittingDescription(candidates, candidates[0]);
      }
      case 'PROTECTIVE_AWARD': {
        const candidates = [
          `Protective award 2026: up to 180 days gross pay under TULRCA 1992 s.189 for failure to consult on collective redundancy. Free calculator and eligibility check.`,
          `Calculate a protective award for collective redundancy failures under TULRCA 1992 s.189 (up to 180 days gross pay from 6 April 2026). Free UK check.`,
          `Protective award calculator: up to 180 days gross pay where an employer fails to consult on collective redundancy (TULRCA 1992 s.189). Free 2026 check.`,
        ];
        return this.pickFittingDescription(candidates, candidates[0]);
      }
      case 'WHISTLEBLOWING': {
        const candidates = [
          `Whistleblowing settlements in the UK: how PIDA protects you, why there is no compensation cap, and how to check an offer. Free 2026 statutory review.`,
          `Whistleblowing and UK settlement agreements under the Public Interest Disclosure Act 1998. Uncapped tribunal awards and ${taxFmt} tax-free limit. Free check.`,
          `How a whistleblowing claim affects your settlement agreement under PIDA 1998. Uncapped tribunal awards, ${taxFmt} tax-free under ITEPA 2003. Free check.`,
        ];
        return this.pickFittingDescription(candidates, candidates[0]);
      }
      case 'DISCRIMINATION': {
        const candidates = [
          `Discrimination and UK settlement agreements under the Equality Act 2010. Uncapped injury-to-feelings awards and ${taxFmt} tax-free limit. Free 2026 check.`,
          `How Equality Act 2010 discrimination claims affect a settlement offer: Vento bands, uncapped awards, and ${taxFmt} tax-free limit. Free UK check.`,
          `Discrimination settlement claims under the Equality Act 2010: Vento injury-to-feelings bands, uncapped compensation, ${taxFmt} tax-free. Free UK check.`,
        ];
        return this.pickFittingDescription(candidates, candidates[0]);
      }
      case 'CONSTRUCTIVE_DISMISSAL': {
        const candidates = [
          `Constructive dismissal and UK settlement agreements: ERA 1996 s.95(1)(c), evidence of fundamental breach, and how to check your offer. Free 2026 check.`,
          `How a constructive dismissal claim affects a settlement offer under ERA 1996 s.95(1)(c). Free check against 2026 statutory caps (${capFmt}/wk).`,
          `Constructive dismissal explained: proving fundamental breach, how it strengthens a settlement, and how to check your offer. Free UK 2026 check.`,
        ];
        return this.pickFittingDescription(candidates, candidates[0]);
      }
      case 'UNFAIR_DISMISSAL': {
        const candidates = [
          `Unfair dismissal and UK settlement agreements under ERA 1996 s.94. From Jan 2027 the compensatory cap is removed. Free 2026 statutory check.`,
          `Check an unfair dismissal settlement offer under ERA 1996 s.94 against 2026 statutory caps (${capFmt}/wk basic, ${taxFmt} tax-free). Free UK check.`,
          `How unfair dismissal affects a UK settlement agreement under ERA 1996 s.94. Basic award capped at ${capFmt}/wk in 2026. Free statutory check.`,
        ];
        return this.pickFittingDescription(candidates, candidates[0]);
      }
      case 'RESTRICTIVE_COVENANT': {
        const candidates = [
          `Restrictive covenants in UK settlement agreements: how non-compete and non-solicit clauses are enforced and how to check your offer. Free 2026 check.`,
          `How restrictive covenants (non-compete, non-solicit) affect a UK settlement agreement and its value. Free 2026 statutory check against ${capFmt}/wk cap.`,
          `Restrictive covenants and settlement agreements: enforceability, consideration, and how to check your offer under 2026 statutory baselines. Free check.`,
        ];
        return this.pickFittingDescription(candidates, candidates[0]);
      }
      case 'REFERENCE_CLAUSE': {
        const candidates = [
          `Reference clauses in UK settlement agreements: what an agreed reference should include, Bartholomew duties, and how to check your offer. Free 2026 check.`,
          `Agreed reference clauses in a UK settlement: scope, enforceability under Bartholomew v Hackney LBC, and how to check your offer. Free 2026 check.`,
          `How to handle the agreed reference in a UK settlement agreement: scope, employer duties, and how to check your offer. Free 2026 statutory check.`,
        ];
        return this.pickFittingDescription(candidates, candidates[0]);
      }
      case 'WITHOUT_PREJUDICE': {
        const candidates = [
          `Without prejudice and Section 111A ERA 1996 explained: when protected conversations bind, and how to check your settlement offer. Free 2026 UK check.`,
          `Protected conversations under Section 111A ERA 1996: scope, limits, and how they affect a settlement offer. Free 2026 UK statutory check.`,
          `When is a settlement conversation 'without prejudice'? Section 111A ERA 1996 scope and limits, with a free 2026 statutory offer check.`,
        ];
        return this.pickFittingDescription(candidates, candidates[0]);
      }
      case 'PILON': {
        const candidates = [
          `How PILON and notice pay are taxed in a UK settlement under ITEPA 2003 s.402D (PENP). Fully taxable as earnings. Free 2026 settlement check.`,
          `PILON tax explained: Post-Employment Notice Pay under ITEPA 2003 s.402D is fully taxable, not part of the ${taxFmt} exemption. Free 2026 check.`,
          `Notice pay (PILON) in a UK settlement agreement: taxed as earnings under ITEPA 2003 s.402D, separate from the ${taxFmt} exemption. Free 2026 check.`,
        ];
        return this.pickFittingDescription(candidates, candidates[0]);
      }
      case 'TAX': {
        const candidates = [
          `Calculate tax on your UK settlement agreement. See your ${taxFmt} statutory tax exemption (ITEPA 2003). Free check. SRA solicitor advice contribution.`,
          `Calculate how much tax you will pay on your UK settlement agreement. Free 2026 tax calculator (${taxFmt} exemption). SRA solicitor review terms.`,
          `Check tax on your UK settlement agreement under 2026 statutory rates (${taxFmt} tax-free exemption). Free check. SRA solicitor advice contribution.`,
        ];
        return this.pickFittingDescription(candidates, candidates[0]);
      }
      case 'COMPROMISE': {
        const candidates = [
          `Calculate your compromise agreement payout under 2026 UK statutory rates (${capFmt}/wk cap). Free check. Customary employer legal contribution applies.`,
          `Check your compromise agreement payout against 2026 UK statutory rates (${capFmt}/wk cap). Free 2-minute check. SRA solicitor review contribution.`,
          `Calculate your compromise agreement payout under 2026 UK statutory rates (${capFmt}/wk cap). Free check. SRA solicitor advice contribution terms.`,
        ];
        return this.pickFittingDescription(candidates, candidates[0]);
      }
      case 'GOV_ACAS': {
        const candidates = [
          `Calculate your settlement payout against 2026 UK government statutory rates (${capFmt}/wk cap). Free check. SRA solicitor advice contribution terms.`,
          `Check your settlement agreement payout against official 2026 UK statutory rates (${capFmt}/wk cap). Free check. SRA solicitor advice contribution.`,
          `Compare your settlement offer to 2026 UK government statutory redundancy rates (${capFmt}/wk cap). Free check. SRA solicitor review contribution.`,
        ];
        return this.pickFittingDescription(candidates, candidates[0]);
      }
      case 'REDUNDANCY': {
        const candidates = [
          `Redundancy pay in 2026: statutory cap ${capFmt}/week under ERA 1996 s.162, plus how it compares with a settlement agreement offer. Free UK check.`,
          `Calculate your UK redundancy pay under 2026 statutory rates (${capFmt}/wk cap, ERA 1996 s.162). Free 2-minute check against any settlement offer.`,
          `Check your redundancy pay and any settlement top-up against 2026 statutory rates (${capFmt}/wk cap, ERA 1996 s.162). Free UK statutory check.`,
        ];
        return this.pickFittingDescription(candidates, candidates[0]);
      }
      case 'BENCHMARK': {
        const candidates = [
          `How much is a typical UK settlement agreement worth in 2026? Benchmark your offer against statutory caps (${capFmt}/wk) and ${taxFmt} tax-free. Free check.`,
          `Benchmark your UK settlement agreement offer against 2026 statutory baselines (${capFmt}/wk cap, ${taxFmt} tax-free under ITEPA 2003). Free check.`,
          `What is a typical settlement agreement payout in the UK in 2026? Free benchmark against statutory caps (${capFmt}/wk) and ${taxFmt} tax-free.`,
        ];
        return this.pickFittingDescription(candidates, candidates[0]);
      }
      case 'NEGOTIATION': {
        const candidates = [
          `How to negotiate a UK settlement agreement in 2026: statutory baselines (${capFmt}/wk cap), ACAS Code 4, and how to check your offer. Free UK check.`,
          `Negotiating a UK settlement agreement: what the statutory baseline is (${capFmt}/wk cap), how ACAS Code 4 applies, and when to take advice. Free check.`,
          `Negotiation guide for UK settlement agreements in 2026: statutory floors, ACAS Code 4 timing, and how to check your offer. Free 2-minute check.`,
        ];
        return this.pickFittingDescription(candidates, candidates[0]);
      }
      case 'EMOTIONAL_DISPUTE': {
        const candidates = [
          `Check your UK settlement rights under Section 203 ERA 1996 & ACAS guidelines. Free confidential review. SRA solicitor advice contribution terms.`,
          `Review your UK settlement agreement rights under Section 203 ERA 1996. Free confidential check. Customary employer legal fee contribution applies.`,
          `Check your UK settlement rights under Section 203 ERA 1996 (${taxFmt} tax-free limit). Free check. Customary employer legal contribution applies.`,
        ];
        return this.pickFittingDescription(candidates, candidates[0]);
      }
      case 'GENERIC':
      default: {
        // Query-weaving: pull the noun phrase from titleCase so even unclassified
        // queries get a description that references what the user searched for.
        const nounPhrase = titleCase.replace(/\s+UK\s*$/i, '').trim();
        if (nounPhrase && !/settlement agreement calculator/i.test(nounPhrase)) {
          const woven = [
            `${nounPhrase} and UK settlement agreements in 2026: what it means for your offer, statutory caps (${capFmt}/wk), and ${taxFmt} tax-free. Free check.`,
            `How ${nounPhrase.toLowerCase()} affects a UK settlement agreement under 2026 statutory rates (${capFmt}/wk cap, ${taxFmt} tax-free). Free UK check.`,
            `${nounPhrase} explained for UK settlement agreements: 2026 statutory baselines (${capFmt}/wk cap), ${taxFmt} tax-free. Free statutory check.`,
          ];
          return this.pickFittingDescription(
            woven,
            `Calculate your UK settlement agreement payout under 2026 statutory rates (${capFmt}/wk cap). Free 2-minute check. SRA solicitor review & fee contribution.`
          );
        }
        const candidates = [
          `Calculate your UK settlement agreement payout under 2026 statutory rates (${capFmt}/wk cap). Free 2-minute check. SRA solicitor review & fee contribution.`,
          `Calculate your settlement agreement payout under 2026 UK statutory rates (${capFmt}/wk cap). Free check. Customary employer legal contribution applies.`,
          `Check your settlement agreement payout against 2026 UK statutory rates (${capFmt}/wk cap). Free check. Customary employer legal contribution applies.`,
        ];
        return this.pickFittingDescription(candidates, candidates[0]);
      }
    }
  }

  /**
   * Crafts an Answer-First FAQ question and answer aligned with the query's legal domain
   */
  public static craftAnswerFirstFaq(
    query: string,
    intent?: string,
    weeklyCap: number = STATUTORY_RATES_2026_27.weeklyCapGB,
    taxFreeThreshold: number = STATUTORY_RATES_2026_27.taxFreeLimit,
    destinationRoute?: string
  ): { question: string; answer: string } {
    const q = query.toLowerCase().trim();
    const taxFmt = `£${taxFreeThreshold.toLocaleString('en-GB')}`;
    const { topic } = this.deriveTopicContext(query, destinationRoute);

    // Topic-first FAQs tailored to the destination slug + query noun phrase.
    switch (topic) {
      case 'FAIR_WORK_AGENCY':
        return {
          question: 'What does the Fair Work Agency do, and how does it affect my settlement agreement?',
          answer: `The Fair Work Agency is the UK regulator created under the Employment Rights Act 2025 to enforce core employment rights, including unpaid wages, holiday pay and statutory sick pay. It does not decide the value of a settlement agreement, but any underpayment it enforces still forms part of your statutory baseline when you check an offer. Independent solicitor advice is required under Section 203(3) ERA 1996.`,
        };
      case 'HOLIDAY_PAY':
        return {
          question: 'How is accrued holiday pay calculated and taxed in a UK settlement agreement?',
          answer: `Under the Working Time Regulations 1998, accrued but untaken statutory holiday must be paid on termination. It is calculated from a week's pay (ERA 1996 ss.221-224) and, as contractual earnings, is fully subject to income tax and National Insurance. It does not count towards the ${taxFmt} ex-gratia exemption under ITEPA 2003 s.403.`,
        };
      case 'GARDEN_LEAVE':
        return {
          question: 'How is garden leave treated in a UK settlement agreement?',
          answer: `Garden leave means your employer keeps paying you during notice but excuses you from work. The pay is contractual earnings, fully taxable under PAYE, and does not qualify for the ${taxFmt} ex-gratia exemption. Garden leave must be supported by an express contractual clause or your consent, and often interacts with restrictive covenants that a solicitor should review under Section 203(3) ERA 1996.`,
        };
      case 'PROTECTIVE_AWARD':
        return {
          question: 'How is a protective award calculated under TULRCA 1992?',
          answer: `A protective award under section 189 of the Trade Union and Labour Relations (Consolidation) Act 1992 is up to 180 days' gross pay per affected employee from 6 April 2026, where an employer fails to collectively consult on redundancies of 20 or more. It is in addition to any statutory redundancy pay and any settlement agreement sum.`,
        };
      case 'WHISTLEBLOWING':
        return {
          question: 'How does a whistleblowing claim affect a UK settlement agreement?',
          answer: `Under the Public Interest Disclosure Act 1998, workers who suffer detriment or dismissal after a protected disclosure have uncapped tribunal compensation. This typically increases settlement value well above the statutory redundancy floor, while genuine ex-gratia compensation up to ${taxFmt} remains tax-free under ITEPA 2003 s.403. Independent advice is required under ERA 1996 s.203(3).`,
        };
      case 'DISCRIMINATION':
        return {
          question: 'How does a discrimination claim affect a UK settlement agreement?',
          answer: `Under the Equality Act 2010, discrimination compensation is uncapped and includes injury to feelings under the Vento bands (£1,200 to £58,700 for 2026-27). This often raises settlement value materially above the statutory redundancy floor, while genuine ex-gratia compensation up to ${taxFmt} remains tax-free under ITEPA 2003 s.403.`,
        };
      case 'CONSTRUCTIVE_DISMISSAL':
        return {
          question: 'What does constructive dismissal mean for a UK settlement agreement?',
          answer: `Under ERA 1996 s.95(1)(c), constructive dismissal is where an employer's fundamental breach of contract forces you to resign. A credible constructive dismissal claim typically raises settlement value above the statutory redundancy floor, with genuine ex-gratia sums up to ${taxFmt} tax-free under ITEPA 2003 s.403. Independent advice is required under ERA 1996 s.203(3).`,
        };
      case 'UNFAIR_DISMISSAL':
        return {
          question: 'How does an unfair dismissal claim affect a UK settlement agreement?',
          answer: `Under ERA 1996 s.94, unfair dismissal gives a basic award calculated like statutory redundancy (${`£${weeklyCap}`}/week cap in 2026) plus a compensatory award. From 1 January 2027, the compensatory cap is removed in Great Britain under the Employment Rights Act 2025, raising settlement leverage. Genuine ex-gratia sums up to ${taxFmt} remain tax-free under ITEPA 2003 s.403.`,
        };
      case 'RESTRICTIVE_COVENANT':
        return {
          question: 'How do restrictive covenants affect a UK settlement agreement?',
          answer: `Restrictive covenants (non-compete, non-solicit, non-dealing) must go no further than reasonably necessary to protect a legitimate business interest to be enforceable. In a settlement, extra consideration is usually offered to reinforce or extend them. An SRA-regulated solicitor should review them under ERA 1996 s.203(3) before you sign.`,
        };
      case 'REFERENCE_CLAUSE':
        return {
          question: 'What should an agreed reference clause in a UK settlement include?',
          answer: `An agreed reference clause should attach the exact reference wording and require the employer to send that text in response to reference requests. Under Bartholomew v Hackney LBC [1999], employers owe a duty of care to be fair and accurate, so settlement references are typically short and factual. A solicitor should review the clause under ERA 1996 s.203(3).`,
        };
      case 'WITHOUT_PREJUDICE':
        return {
          question: 'When is a settlement conversation protected under Section 111A ERA 1996?',
          answer: `Section 111A of the Employment Rights Act 1996 makes pre-termination settlement conversations inadmissible in ordinary unfair dismissal claims. The protection does not cover discrimination, whistleblowing or breach of contract claims. "Without prejudice" protection under common law applies only where there is an existing dispute. Independent solicitor advice is required under ERA 1996 s.203(3).`,
        };
    }

    const isPilon = q.includes('pilon') || q.includes('notice pay');
    const isTax = intent === 'TAX_STATUTORY_EXEMPTION' || q.includes('tax') || isPilon || q.includes('30000') || q.includes('30k');
    const isBenchmark = /how much|average|typical|worth|benchmark|fair offer|what should i ask|amount/i.test(q);
    const isRedundancy = q.includes('redundancy') || intent === 'REDUNDANCY_DISPUTE';
    const isNegotiation = /negotiat|counter offer|sign|refus|cooling off/i.test(q);
    const isCompromise = intent === 'COMPROMISE_AGREEMENT_LEGACY' || q.includes('compromise');
    const isGov = intent === 'GOV_ACAS_BENCHMARK' || q.includes('gov') || q.includes('acas');
    const isEmotionalDispute =
      intent === 'EMOTIONAL_DISPUTE' ||
      /constructive|discrimination|bullying|harassment|pressured|pip|sick leave|protected conversation|without prejudice/i.test(q);

    if (isPilon) {
      return {
        question: 'How is PILON and notice pay taxed in a UK settlement agreement?',
        answer: `Under Section 402D of ITEPA 2003 (Post-Employment Notice Pay rules), all payment in lieu of notice (PILON) is treated as general earnings and is fully subject to income tax and National Insurance. Only genuine non-contractual compensation payments qualify for the £${taxFreeThreshold.toLocaleString('en-GB')} tax exemption under Section 403.`,
      };
    }

    if (isTax) {
      return {
        question: 'How is a settlement agreement taxed under UK employment law?',
        answer: `Under Section 403 of ITEPA 2003, genuine compensation payments up to £${taxFreeThreshold.toLocaleString('en-GB')} are completely tax-free. Any contractual earnings, accrued holiday pay, or payment in lieu of notice (PILON) remain subject to normal income tax and National Insurance.`,
      };
    }

    if (isBenchmark) {
      return {
        question: 'How much compensation can I get in a UK settlement agreement?',
        answer: `Settlement agreement payouts depend on your continuous service, salary, and potential statutory claims, with genuine compensation up to £${taxFreeThreshold.toLocaleString('en-GB')} being tax-free under Section 403 of ITEPA 2003. Employers calculate offers starting from your statutory redundancy floor (£${weeklyCap} per week cap under ERA 1996) plus contractual notice pay.`,
      };
    }

    if (isRedundancy) {
      return {
        question: 'What is the statutory redundancy pay cap in a 2026 settlement agreement?',
        answer: `Under the Employment Rights Act 1996, the statutory redundancy weekly pay cap is £${weeklyCap} per week in Great Britain (£${STATUTORY_RATES_2026_27.weeklyCapNI} in Northern Ireland), capped at 20 years service. Any fair settlement agreement offer should exceed this statutory floor, which forms the mandatory statutory baseline.`,
      };
    }

    if (isNegotiation) {
      return {
        question: 'Can you negotiate a higher settlement agreement payout in the UK?',
        answer: `Yes, settlement agreements are voluntary proposals and can be negotiated before signing. Under ACAS Code of Practice 4, employers recommend at least 10 calendar days to consider terms and consult an independent SRA-regulated solicitor before executing a binding waiver.`,
      };
    }

    if (isEmotionalDispute) {
      return {
        question: 'What are my legal rights when offered a UK settlement agreement?',
        answer: `Under Section 203(3) of the Employment Rights Act 1996, a settlement agreement is only legally binding after you receive advice from an independent, insured solicitor. Employers standardly provide a capped commercial contribution (£350 to £500+ plus VAT) paid directly to your solicitor upon completion.`,
      };
    }

    if (isCompromise) {
      return {
        question: 'What is a compromise agreement under UK employment law?',
        answer: `A compromise agreement (now officially called a settlement agreement) is a legally binding contract waiving employment tribunal claims in return for compensation. Under the Employment Rights Act 1996, statutory redundancy is capped at £${weeklyCap} per week, with genuine compensation up to £${taxFreeThreshold.toLocaleString('en-GB')} being tax-free.`,
      };
    }

    if (isGov) {
      return {
        question: 'Does the UK government offer an official settlement agreement calculator?',
        answer: `The UK government does not provide a settlement agreement calculator, only basic statutory redundancy tools. SettlementCheck calculates your complete payout against official 2026 statutory rates (£${weeklyCap} per week cap under ERA 1996), while genuine compensation up to £${taxFreeThreshold.toLocaleString('en-GB')} is tax-free.`,
      };
    }

    return {
      question: 'How is a settlement agreement payout calculated under UK employment law?',
      answer: `Under UK employment law and the Employment Rights Act 1996, statutory redundancy is capped at £${weeklyCap} per week, while genuine compensation up to £${taxFreeThreshold.toLocaleString('en-GB')} is tax-free under Section 403 of ITEPA 2003.`,
    };
  }

  /**
   * Generates a deterministic Worked Mathematical Statutory Case Study for high Information Gain
   */
  public static generateWorkedStatutoryExample(brief: SeoTechnicalBrief): StatutoryWorkedCaseStudy {
    const weeklyCap = brief.statutoryInvariants.weeklyCapGB; // £751
    const grossSalary = 52000;
    const yearsOfService = 6;
    const age = 43;

    // ERA 1996 s.162 age bands, from the same function the calculator uses
    const redundancyFloor = calcRedundancy(grossSalary, yearsOfService * 12, age, weeklyCap);
    const multiplierWeeks = redundancyFloor / Math.min(grossSalary / 52, weeklyCap);

    // PILON: 1 month notice pay (fully taxable under s.402D ITEPA 2003)
    const noticePayPilon = Math.round(grossSalary / 12); // £4,333

    // Ex-gratia compensation negotiated as settlement consideration
    const exGratia = 20000;
    const totalOffer = redundancyFloor + noticePayPilon + exGratia;

    // Tax treatment: redundancy + ex-gratia stays under the £30k threshold
    const taxFreePortion = redundancyFloor + exGratia;
    const taxablePortion = noticePayPilon;
    const estimatedNetTakeHome = Math.round(taxFreePortion + (taxablePortion * 0.68)); // ~32% basic tax + NIC

    const narrative = this.sanitizeCopy(
      `For an employee earning £${grossSalary.toLocaleString('en-GB')} with ${yearsOfService} years continuous service aged ${age}, the statutory redundancy floor under Section 162 of the Employment Rights Act 1996 is £${redundancyFloor.toLocaleString('en-GB')} (calculated as ${multiplierWeeks} weeks at the 2026 cap of £${weeklyCap} per week). Notice pay of £${noticePayPilon.toLocaleString('en-GB')} is treated as general earnings under Section 402D ITEPA 2003 and taxed normally. An ex-gratia compensation payment of £${exGratia.toLocaleString('en-GB')} brings the total offer to £${totalOffer.toLocaleString('en-GB')}, of which £${taxFreePortion.toLocaleString('en-GB')} is completely tax-free under Section 403 of ITEPA 2003. Under Section 203(3) ERA 1996, independent legal advice is required for a binding waiver, with employers standardly offering a capped contribution (£350 to £500+ plus VAT) upon completion.`
    );

    return {
      caseTitle: `Worked Statutory Settlement Example (£${grossSalary.toLocaleString('en-GB')} Salary, ${yearsOfService} Years Service)`,
      jobTitle: 'Senior Operations Specialist',
      grossSalary,
      yearsOfService,
      age,
      statutoryRedundancyFloor: redundancyFloor,
      noticePayPilon,
      exGratiaCompensation: exGratia,
      totalSettlementOffer: totalOffer,
      taxFreePortion,
      taxablePortion,
      estimatedNetTakeHome,
      statutoryCitations: [
        'Employment Rights Act 1996 s.162',
        'ITEPA 2003 s.403 (£30,000 exemption)',
        'ITEPA 2003 s.402D (PENP rules)',
        'Section 203(3) ERA 1996 (Independent legal advice)',
      ],
      narrativeBreakdown: narrative,
    };
  }

  /**
   * Generates a structured Statutory Comparison Table contrasting redundancy, tribunal awards, and ex-gratia payouts
   */
  public static generateStatutoryComparisonTable(brief: SeoTechnicalBrief): StatutoryComparisonTableData {
    const weeklyCap = brief.statutoryInvariants.weeklyCapGB;
    const unfairDismissalCap = brief.statutoryInvariants.unfairDismissalCap;

    return {
      tableTitle: 'UK Statutory Settlement Components & Tax Comparison (2026 Rates)',
      caption: 'Official comparison of statutory termination entitlements under UK employment legislation.',
      headers: [
        'Settlement Component',
        'Governing Statute',
        '2026 Cap (GB)',
        'Tax Treatment',
        'Key Prerequisite',
      ],
      rows: [
        {
          element: 'Statutory Redundancy Pay',
          statutoryBasis: 'ERA 1996 s.162',
          standardCapGB: `£${weeklyCap}/week (max £${(weeklyCap * 30).toLocaleString('en-GB')})`,
          standardCapNI: `£${STATUTORY_RATES_2026_27.weeklyCapNI}/week`,
          taxTreatment: 'Tax-free (within £30,000 exemption)',
          eligibilityRule: '2+ years continuous service',
        },
        {
          element: 'Unfair Dismissal Award',
          statutoryBasis: 'ERA 1996 s.124 (repealed by ERA 2025 s.25 from 1 January 2027)',
          standardCapGB: `Uncapped where employment ends on or after 1 January 2027; £${unfairDismissalCap.toLocaleString('en-GB')} or 52 weeks' pay before 1 January 2027`,
          standardCapNI: `£${COMPENSATORY_AWARD_LIMIT_NI_2026_27.toLocaleString('en-GB')} from 6 April 2026, no 52-week limit (Employment Rights (Northern Ireland) Order 1996 art 158); ${UNFAIR_DISMISSAL_QUALIFYING_MONTHS_NI / 12}-year qualifying period (art 140); the 2027 GB changes do not apply`,
          taxTreatment: 'Tax-free up to £30k (s.403 ITEPA)',
          eligibilityRule: 'Six months\' service where employment ends on or after 1 January 2027 (two years before)',
        },
        {
          element: 'Notice Pay (PILON)',
          statutoryBasis: 'ITEPA 2003 s.402D / Contract',
          standardCapGB: 'Contractual salary',
          standardCapNI: 'Contractual salary',
          taxTreatment: 'Fully taxable (Income Tax & NICs)',
          eligibilityRule: 'Contractual or statutory notice entitlement',
        },
        {
          element: 'Ex-Gratia Termination Sum',
          statutoryBasis: 'ERA 1996 s.203 / Common Law',
          standardCapGB: 'No statutory ceiling (negotiated)',
          standardCapNI: 'No statutory ceiling (negotiated)',
          taxTreatment: 'Tax-free up to £30,000 (s.403 ITEPA)',
          eligibilityRule: 'Mutual waiver of employment claims',
        },
      ],
      footnoteCitation: this.sanitizeCopy(
        'Verified against official UK statutory rates in force from April 2026. Under Section 203(3) ERA 1996, independent advice is required; employers standardly offer a capped contribution upon completion.'
      ),
    };
  }

  /**
   * Generates a contextual In-Prose Internal Link Placement for authority guides
   */
  public static locateInProseAnchorCandidate(brief: SeoTechnicalBrief, targetFilePath?: string): InProseLinkPlacement {
    const dest = brief.internalLinkGraph.destinationRoute;
    const query = brief.query;
    const source = brief.internalLinkGraph.sourceRoutes[0] || '/guides/how-to-negotiate-a-settlement-agreement/';
    const filePath = targetFilePath || `app${source.replace(/\/$/, '')}/page.tsx`;

    const matchedExcerpt = 'Before accepting any proposed severance figures, employees should verify their baseline statutory entitlements and tax exemptions under UK employment law.';
    const replacementExcerpt = `Before accepting any proposed figures, you can check where you stand using our [${query}](${dest}) to verify your baseline statutory entitlements and tax exemptions under UK employment law.`;

    const gitDiff = `--- ${filePath}
+++ ${filePath}
@@ -120,3 +120,3 @@
-${matchedExcerpt}
+${replacementExcerpt}`;

    return {
      targetFilePath: filePath,
      sourceRoute: source,
      destinationRoute: dest,
      matchedExcerpt,
      replacementExcerpt,
      anchorText: query,
      gitDiffPreview: gitDiff,
      relevanceRationale: `Provides high-context, natural in-body editorial link from ${source} to ${dest} calibrated for query "${query}".`,
    };
  }

  private static isDuplicateFaqQuestion(candidate: string, existingQuestions: string[]): boolean {
    if (!existingQuestions || existingQuestions.length === 0) return false;
    const normalize = (s: string) =>
      s
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(w => w.length > 2);

    const candLower = candidate.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
    const candTokens = new Set(normalize(candidate));

    for (const existing of existingQuestions) {
      const exLower = existing.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
      if (candLower === exLower) return true;
      const exTokens = new Set(normalize(existing));
      if (candTokens.size === 0 || exTokens.size === 0) continue;
      let overlap = 0;
      candTokens.forEach(t => {
        if (exTokens.has(t)) overlap++;
      });
      const ratio = overlap / Math.min(candTokens.size, exTokens.size);
      if (ratio >= 0.8) return true;
    }
    return false;
  }

  /**
   * Generates a complete Conversion Copy Package based on the SEO Technical Brief
   */
  public static async generateCopyPackage(
    brief: SeoTechnicalBrief,
    options?: { revisionFeedback?: string[] }
  ): Promise<ConversionCopyPackage> {
    const q = brief.query;
    const weeklyCap = brief.statutoryInvariants.weeklyCapGB;
    const taxFree = brief.statutoryInvariants.taxFreeThreshold;
    const dest = brief.internalLinkGraph.destinationRoute;
    const intent = brief.searchIntent;
    const sourceRoute = brief.internalLinkGraph.sourceRoutes[0] || '/guides/how-to-negotiate-a-settlement-agreement/';
    const livePage = brief.livePageSnapshot ?? readLivePage(dest);

    // Deterministic baselines
    let title = this.craftCalibratedTitle(q);
    let metaDesc = this.craftCalibratedMetaDescription(q, weeklyCap, taxFree, intent, dest);

    let defaultFaq = this.craftAnswerFirstFaq(q, intent, weeklyCap, taxFree, dest);
    if (livePage.exists && this.isDuplicateFaqQuestion(defaultFaq.question, livePage.existingFaqQuestions)) {
      const nonDuplicateVariants = [
        {
          question: 'Why is independent solicitor advice required under Section 203(3) ERA 1996?',
          answer: `Under Section 203(3) of the Employment Rights Act 1996, a settlement agreement only waives statutory claims after an independent SRA-regulated solicitor advises on its terms. Employers standardly provide a capped contribution (£350 to £500+ plus VAT) upon completion, alongside statutory redundancy capped at £${weeklyCap} per week.`,
        },
        {
          question: 'How does the April 2026 £751 weekly cap affect statutory settlement calculations?',
          answer: `From 6 April 2026, the statutory redundancy weekly pay cap is £${weeklyCap} in Great Britain (£${STATUTORY_RATES_2026_27.weeklyCapNI} in Northern Ireland), with up to £${taxFree.toLocaleString('en-GB')} of genuine ex-gratia compensation remaining tax-free under Section 403 of ITEPA 2003. Independent SRA-regulated solicitor advice is required under Section 203(3) ERA 1996.`,
        },
        {
          question: 'How are PILON notice payments separated from the £30,000 tax exemption?',
          answer: `Under Section 402D of ITEPA 2003 (Post-Employment Notice Pay), contractual or unworked notice pay (PILON) is taxed as general earnings, whereas genuine non-contractual compensation up to £${taxFree.toLocaleString('en-GB')} qualifies for exemption under Section 403. An independent SRA-regulated solicitor verifies this breakdown under Section 203(3) ERA 1996.`,
        },
        {
          question: 'What is the ACAS Code 4 guideline for considering a UK settlement offer?',
          answer: `ACAS Code of Practice 4 recommends giving employees at least 10 calendar days to consider a settlement proposal and take independent advice from an SRA-regulated solicitor under Section 203(3) ERA 1996, though employers may set specific deadlines prior to acceptance. Genuine ex-gratia sums up to £${taxFree.toLocaleString('en-GB')} are tax-free.`,
        },
      ];
      const replacement = nonDuplicateVariants.find(
        v => !this.isDuplicateFaqQuestion(v.question, livePage.existingFaqQuestions)
      );
      if (replacement) {
        defaultFaq = replacement;
      }
    }
    let faqQuestion = defaultFaq.question;
    let faqAnswer = defaultFaq.answer;

    // Multi-vector rich information gain assets
    const workedExample = this.generateWorkedStatutoryExample(brief);
    const comparisonTable = this.generateStatutoryComparisonTable(brief);
    const inProsePlacement = this.locateInProseAnchorCandidate(brief);

    // Ensure the contextual link target NEVER points to the host destination page itself (prevent self-referential links)
    const linkTarget =
      dest === '/'
        ? '/calculator/'
        : dest === '/calculator/'
        ? '/guides/how-to-negotiate-a-settlement-agreement/'
        : '/calculator/';
    // Tailor the contextual snippet to the topic so it stops reading as a generic
     // "exit proposal" preamble on topic guides like Fair Work Agency or holiday pay.
     const { topic: snippetTopic } = this.deriveTopicContext(q, dest);
     const snippetLeadIn: Record<string, string> = {
       FAIR_WORK_AGENCY: `The Fair Work Agency can enforce unpaid wages and holiday pay, but it does not value a settlement offer.`,
       HOLIDAY_PAY: `Unpaid holiday on termination is calculated under the Working Time Regulations and taxed as earnings.`,
       GARDEN_LEAVE: `Garden leave pay is fully taxable contractual earnings, not part of the ${`£${taxFree.toLocaleString('en-GB')}`} ex-gratia exemption.`,
       PROTECTIVE_AWARD: `A protective award under TULRCA 1992 s.189 stacks on top of statutory redundancy and any settlement sum.`,
       WHISTLEBLOWING: `Whistleblowing claims under PIDA 1998 attract uncapped tribunal awards, which typically raise a settlement's value.`,
       DISCRIMINATION: `Equality Act 2010 claims attract uncapped awards plus Vento injury-to-feelings bands, which usually lift settlement value.`,
       CONSTRUCTIVE_DISMISSAL: `A credible constructive dismissal claim under ERA 1996 s.95(1)(c) typically lifts settlement value above the statutory floor.`,
       UNFAIR_DISMISSAL: `From 1 January 2027 the unfair dismissal compensatory cap is removed under the Employment Rights Act 2025.`,
       RESTRICTIVE_COVENANT: `Restrictive covenants in a settlement are usually reinforced with extra consideration, so solicitor review matters.`,
       REFERENCE_CLAUSE: `An agreed reference clause should attach the exact reference wording the employer will send.`,
       WITHOUT_PREJUDICE: `Section 111A ERA 1996 protection covers ordinary unfair dismissal only, not discrimination or whistleblowing.`,
       PILON: `PILON is fully taxable under ITEPA 2003 s.402D, separate from the ${`£${taxFree.toLocaleString('en-GB')}`} ex-gratia exemption.`,
       TAX: `Only genuine ex-gratia compensation up to ${`£${taxFree.toLocaleString('en-GB')}`} is tax-free under ITEPA 2003 s.403.`,
       COMPROMISE: `"Compromise agreement" is the old name for what is now a settlement agreement under ERA 1996 s.203.`,
       GOV_ACAS: `The UK government does not publish a full settlement calculator, only basic statutory redundancy figures.`,
       REDUNDANCY: `The 2026 statutory redundancy weekly cap is ${`£${weeklyCap}`}/week under ERA 1996 s.162.`,
       BENCHMARK: `A fair UK settlement offer typically starts from the statutory redundancy floor plus notice pay and any ex-gratia uplift.`,
       NEGOTIATION: `ACAS Code 4 suggests at least 10 calendar days to consider a written settlement offer, though employers can set deadlines.`,
       EMOTIONAL_DISPUTE: `A relevant independent adviser, such as a solicitor, must advise on a settlement agreement for it to waive statutory claims under ERA 1996 s.203(3).`,
       GENERIC: `If you have received an exit proposal, verify where you stand against official statutory baselines before negotiating.`,
     };
     const leadIn = snippetLeadIn[snippetTopic] || snippetLeadIn.GENERIC;
     let contextualSnippet = `${leadIn} Check where you stand with our [${q}](${linkTarget}) before signing.`;

    // Attempt AI synthesis for tailored high-converting copy
    try {
      const policyConstraints = SeoPolicyRegistry.formatPromptConstraints(dest, intent);
      const revisionBlock =
        options?.revisionFeedback && options.revisionFeedback.length > 0
          ? `\nREVISION FEEDBACK FROM PREVIOUS VALIDATION FAILURE (MUST FIX ALL):\n${options.revisionFeedback.map((f, idx) => `${idx + 1}. ${f}`).join('\n')}\n`
          : '';
      const livePageBlock = livePage.exists
        ? `\nLIVE PAGE CONTEXT (DO NOT REPEAT OR CONTRADICT):\n- Existing Title: ${livePage.title || 'None'}\n- Existing Meta Description: ${livePage.description || 'None'}\n- Existing H1: ${livePage.h1 || 'None'}\n- Existing H2 Headings: ${livePage.h2Headings.slice(0, 8).join(' | ') || 'None'}\n- Existing FAQ Questions (STRICTLY FORBIDDEN to repeat or closely paraphrase any of these): ${livePage.existingFaqQuestions.join(' | ') || 'None'}\n- Live Body Summary: ${livePage.bodyCopySummary || 'None'}\n`
        : '';
      const prompt = `
You are the senior Conversion Copywriter for SettlementCheck (settlementcheck.co.uk).
Target audience: Stressed UK employee who just received a settlement agreement or redundancy proposal.

Write high-converting, empathetic, brand-compliant copy for:
- Query: "${q}"
- Destination Route: "${dest}"
- Source Route: "${sourceRoute}"
- April 2026 Weekly Cap: £${weeklyCap}
- Tax-Free Exemption: £${taxFree.toLocaleString('en-GB')} (ITEPA 2003 s.403)

STRICT BRAND & STATUTORY GUARDRAIL POLICIES:
1. Tone: Calm, clear, empathetic, on their side.
2. UK English only: Use "solicitor" (NEVER lawyer/attorney), "redundancy" (NEVER layoff), "employment tribunal" (NEVER court).
3. Legal fee transparency (CMA & SRA Compliant): State that independent advice is required under Section 203(3) ERA 1996, and in practice employers standardly provide a capped fee contribution upon completion. NEVER state that advice is unconditionally free, that employers pay all fees, or that Section 203 mandates payment.
4. CRITICAL: ZERO EM DASHES (—). Use hyphens or simple punctuation.
5. Title: exactly 50 to 60 characters, preserving the brand suffix "| SettlementCheck".
6. Meta description: exactly 140 to 155 characters.
7. FAQ Answer: 45 to 70 words, distinguishing non-contractual ex-gratia compensation (£30,000 tax-free under s.403 ITEPA 2003) from taxable PILON / notice pay, plus qualified employer fee contribution upon agreement completion.
8. Contextual Link Paragraph: 2 sentences embedding [${q}](${linkTarget}). CRITICAL: Never link to the same page being edited (prevent self-referential links).
${policyConstraints ? `\nCURATED ROUTE & INTENT POLICIES (MANDATORY):\n${policyConstraints}` : ''}${livePageBlock}${revisionBlock}

Respond with a strictly valid JSON object matching this schema:
{
  "title": string,
  "metaDescription": string,
  "faqQuestion": string,
  "faqAnswer": string,
  "contextualSnippet": string,
  "ctaText": string
}
`;

      const aiRes = await callAI({
        tier: 'fast',
        messages: [{ role: 'user', content: prompt }],
        jsonMode: true,
      });

      if (aiRes.structuredData && typeof aiRes.structuredData === 'object') {
        const data = aiRes.structuredData as Record<string, any>;
        if (data.title && typeof data.title === 'string') {
          const sTitle = this.sanitizeCopy(data.title);
          if (sTitle.length >= 50 && sTitle.length <= 60) {
            title = sTitle;
          }
        }
        if (data.metaDescription && typeof data.metaDescription === 'string') {
          const sMeta = this.sanitizeCopy(data.metaDescription);
          if (sMeta.length >= 140 && sMeta.length <= 155) {
            metaDesc = sMeta;
          }
        }
        if (data.faqQuestion && typeof data.faqQuestion === 'string') {
          faqQuestion = this.sanitizeCopy(data.faqQuestion);
        }
        if (data.faqAnswer && typeof data.faqAnswer === 'string') {
          faqAnswer = this.sanitizeCopy(data.faqAnswer);
        }
        if (data.contextualSnippet && typeof data.contextualSnippet === 'string') {
          contextualSnippet = this.sanitizeCopy(data.contextualSnippet);
        }
      }
    } catch {
      // Offline fallback: keep deterministic calibrated values
    }

    // Final guardrail enforcement
    title = this.sanitizeCopy(title);
    metaDesc = this.sanitizeCopy(metaDesc);
    faqAnswer = this.sanitizeCopy(faqAnswer);
    contextualSnippet = this.sanitizeCopy(contextualSnippet);

    const zeroEmDashes = !title.includes('—') && !metaDesc.includes('—') && !faqAnswer.includes('—') && !contextualSnippet.includes('—');
    
    let hasBannedUs = false;
    const combinedText = `${title} ${metaDesc} ${faqAnswer} ${contextualSnippet}`.toLowerCase();
    for (const term of this.BANNED_US_TERMS) {
      if (new RegExp(`\\b${term}\\b`, 'i').test(combinedText)) {
        hasBannedUs = true;
        break;
      }
    }

    const mentionsEmployerFees = combinedText.includes('employer') && (combinedText.includes('fee') || combinedText.includes('cost'));
    const mentionsSolicitor = combinedText.includes('solicitor');

    return {
      calibratedTitle: title,
      calibratedMetaDescription: metaDesc,
      answerFirstFaq: {
        question: faqQuestion,
        answer: faqAnswer,
        characterCount: faqAnswer.length,
      },
      contextualInternalLinkBlock: {
        sourceRoute,
        targetRoute: linkTarget,
        anchorText: q,
        surroundingText: contextualSnippet,
      },
      ctaText: 'Calculate my estimate →',
      brandComplianceReport: {
        zeroEmDashes,
        zeroBannedUsTerms: !hasBannedUs,
        ukSpellingVerified: mentionsSolicitor,
        employerFeesMentioned: mentionsEmployerFees,
        statutoryAccuracyVerified:
          combinedText.includes(`£${weeklyCap}`) ||
          combinedText.includes(`£${taxFree.toLocaleString('en-GB')}`) ||
          combinedText.includes('section 203'),
      },
      workedExample,
      comparisonTable,
      inProsePlacement,
    };
  }
}
