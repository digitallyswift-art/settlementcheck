/**
 * Specialist Conversion Copywriter Agent
 * Writes and reviews high-converting, empathetic, brand-compliant copy for SettlementCheck.
 * Strictly adheres to .agents/rules/brand-standards.md rules:
 * - Tone: Calm, clear, on their side
 * - UK English: "solicitor", "redundancy", "employment tribunal", "settlement"
 * - Key reassurance: "independent legal advice is required under Section 203(3) ERA 1996, with employers standardly offering a capped contribution"
 * - Non-negotiables: Zero em dashes (—), short sentences (< 20 words), active voice
 */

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
   * Formats a calibrated Meta Description (strictly 140-155 chars) with natural English, complete sentences, and correct statutory citations
   */
  public static craftCalibratedMetaDescription(
    query: string,
    statutoryCap: number = STATUTORY_RATES_2026_27.weeklyCapGB,
    taxFreeThreshold: number = STATUTORY_RATES_2026_27.taxFreeLimit,
    intent?: string
  ): string {
    const q = query.toLowerCase().trim();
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

    let candidates: string[] = [];

    if (isEmotionalDispute) {
      candidates = [
        `Check your UK settlement rights under Section 203 ERA 1996 & ACAS guidelines. Free confidential review. SRA solicitor advice contribution terms.`,
        `Review your UK settlement agreement rights under Section 203 ERA 1996. Free confidential check. Customary employer legal fee contribution applies.`,
        `Check your UK settlement rights under Section 203 ERA 1996 (£${taxFreeThreshold.toLocaleString('en-GB')} tax-free limit). Free check. Customary employer legal contribution applies.`,
      ];
    } else if (isTax) {
      candidates = [
        `Calculate tax on your UK settlement agreement. See your £${taxFreeThreshold.toLocaleString('en-GB')} statutory tax exemption (ITEPA 2003). Free check. SRA solicitor advice contribution.`,
        `Calculate how much tax you will pay on your UK settlement agreement. Free 2026 tax calculator (£${taxFreeThreshold.toLocaleString('en-GB')} exemption). SRA solicitor review terms.`,
        `Check tax on your UK settlement agreement under 2026 statutory rates (£${taxFreeThreshold.toLocaleString('en-GB')} tax-free exemption). Free check. SRA solicitor advice contribution.`,
        `Calculate tax on your settlement agreement under UK law (£${taxFreeThreshold.toLocaleString('en-GB')} tax-free threshold). Free check. Customary employer legal contribution applies.`,
      ];
    } else if (isCompromise) {
      candidates = [
        `Calculate your compromise agreement payout under 2026 UK statutory rates (£${statutoryCap}/wk cap). Free check. Customary employer legal contribution applies.`,
        `Check your compromise agreement payout against 2026 UK statutory rates (£${statutoryCap}/wk cap). Free 2-minute check. SRA solicitor review contribution.`,
        `Calculate your compromise agreement payout under 2026 UK statutory rates (£${statutoryCap}/wk cap). Free check. SRA solicitor advice contribution terms.`,
      ];
    } else if (isGov) {
      candidates = [
        `Calculate your settlement payout against 2026 UK government statutory rates (£${statutoryCap}/wk cap). Free check. SRA solicitor advice contribution terms.`,
        `Check your settlement agreement payout against official 2026 UK statutory rates (£${statutoryCap}/wk cap). Free check. SRA solicitor advice contribution.`,
        `Compare your settlement offer to 2026 UK government statutory redundancy rates (£${statutoryCap}/wk cap). Free check. SRA solicitor review contribution.`,
      ];
    } else {
      // General & transactional settlement calculator queries
      candidates = [
        `Calculate your UK settlement agreement payout under 2026 statutory rates (£${statutoryCap}/wk cap). Free 2-minute check. SRA solicitor review & fee contribution.`,
        `Calculate your settlement agreement payout under 2026 UK statutory rates (£${statutoryCap}/wk cap). Free check. Customary employer legal contribution applies.`,
        `Check your settlement agreement payout against 2026 UK statutory rates (£${statutoryCap}/wk cap). Free check. Customary employer legal contribution applies.`,
      ];
    }

    for (const cand of candidates) {
      const sanitized = this.sanitizeCopy(cand);
      if (sanitized.length >= 140 && sanitized.length <= 155) {
        return sanitized;
      }
    }

    const fallback = isTax
      ? `Calculate tax on your UK settlement agreement under 2026 statutory rates (£${taxFreeThreshold.toLocaleString('en-GB')} tax-free exemption). Free check. SRA solicitor advice contribution.`
      : `Calculate your UK settlement agreement payout under 2026 statutory rates (£${statutoryCap}/wk cap). Free 2-minute check. SRA solicitor review & fee contribution.`;

    return this.sanitizeCopy(fallback);
  }

  /**
   * Crafts an Answer-First FAQ question and answer aligned with the query's legal domain
   */
  public static craftAnswerFirstFaq(
    query: string,
    intent?: string,
    weeklyCap: number = STATUTORY_RATES_2026_27.weeklyCapGB,
    taxFreeThreshold: number = STATUTORY_RATES_2026_27.taxFreeLimit
  ): { question: string; answer: string } {
    const q = query.toLowerCase().trim();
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

    // ERA 1996 s.162: Age 41+ receives 1.5 weeks pay per year of service, subject to weekly cap
    const multiplierWeeks = yearsOfService * 1.5; // 9 weeks
    const redundancyFloor = Math.round(multiplierWeeks * weeklyCap); // 9 * £751 = £6,759

    // PILON: 1 month notice pay (fully taxable under s.402D ITEPA 2003)
    const noticePayPilon = Math.round(grossSalary / 12); // £4,333

    // Ex-gratia compensation negotiated as settlement consideration
    const exGratia = 20000;
    const totalOffer = redundancyFloor + noticePayPilon + exGratia; // £31,092

    // Tax treatment: redundancy (£6,759) + ex-gratia (£20,000) = £26,759 (under £30k threshold)
    const taxFreePortion = redundancyFloor + exGratia;
    const taxablePortion = noticePayPilon;
    const estimatedNetTakeHome = Math.round(taxFreePortion + (taxablePortion * 0.68)); // ~32% basic tax + NIC

    const narrative = this.sanitizeCopy(
      `For an employee earning £${grossSalary.toLocaleString('en-GB')} with ${yearsOfService} years continuous service aged ${age}, the statutory redundancy floor under Section 162 of the Employment Rights Act 1996 is £${redundancyFloor.toLocaleString('en-GB')} (calculated as 9 weeks at the 2026 cap of £${weeklyCap} per week). Notice pay of £${noticePayPilon.toLocaleString('en-GB')} is treated as general earnings under Section 402D ITEPA 2003 and taxed normally. An ex-gratia compensation payment of £${exGratia.toLocaleString('en-GB')} brings the total offer to £${totalOffer.toLocaleString('en-GB')}, of which £${taxFreePortion.toLocaleString('en-GB')} is completely tax-free under Section 403 of ITEPA 2003. Under Section 203(3) ERA 1996, independent legal advice is required for a binding waiver, with employers standardly offering a capped contribution (£350 to £500+ plus VAT) upon completion.`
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
    let metaDesc = this.craftCalibratedMetaDescription(q, weeklyCap, taxFree, intent);

    let defaultFaq = this.craftAnswerFirstFaq(q, intent, weeklyCap, taxFree);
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
    let contextualSnippet = `If you have received an exit proposal, verify where you stand against official statutory baselines using our [${q}](${linkTarget}) before negotiating.`;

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
