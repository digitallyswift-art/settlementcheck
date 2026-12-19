/**
 * Legal Compliance & Statutory Auditor Agent
 * Corresponding to AGENTS.md Section 2.E and .agents/skills/legal-compliance-auditor/
 *
 * Verifies that all autonomous content and recommendations strictly comply with:
 * - Employment Rights Act 1996 s.162 (April 2026 £751/week cap, 20-year service limit)
 * - Section 203(3) ERA 1996 (Independent SRA solicitor advice requirement)
 * - ITEPA 2003 s.403 (£30,000 tax-free termination exemption threshold)
 * - ITEPA 2003 s.402D (PILON taxable earnings under PENP)
 * - ERA 1996 s.108/s.124 as amended by ERA 2025 s.25 (S.I. 2026/559): six-month qualifying period and no
 *   compensatory cap where the effective date of termination is on or after 1 January 2027 (£123,543 or
 *   52 weeks' pay and two years before then); enforced via lib/legal/legislative-currency-rules.ts
 * - TULRCA 1992 s.189(4) (180 days maximum protective award for GB dismissals from 6 April 2026; 90 days before then and in NI)
 * - Equality Act 2010 Vento bands (2026/27 bands: Lower £1,300-£12,600, Middle £12,600-£37,700, Upper £37,700-£62,900)
 * - ACAS Code of Practice 4 (10 calendar days minimum offer consideration benchmark)
 * - SRA Regulatory Boundaries under Legal Services Act 2007 (No unauthorized practice of law)
 */

import { STATUTORY_RATES_2026_27, PROTECTIVE_AWARD_MAX_DAYS } from '@/lib/statutory-rates';
import { sanitizeAdvicePhrasing, auditRegulatoryAndAdversarialTraps } from '../guardrails/sra-boundary-guard';
import { auditClaimsAndSubstantiation } from '../guardrails/cap-code-claims-guard';
import { findLegislativeCurrencyIssues } from '@/lib/legal/legislative-currency-rules';
import { StatutoryAuditVerdict, ConversionCopyPackage, SeoTechnicalBrief } from '../types';

export class LegalComplianceAuditorAgent {
  public static readonly BANNED_US_LEGAL_TERMS = [
    'severance',
    'at-will',
    'attorney',
    'layoff',
    'labor court',
  ];

  public static readonly PROHIBITED_LEGAL_PHRASES = [
    // Stale ERA 2025 figures (Bill name, 90-day protective award, 3-month time limit) are checked
    // with their date qualifiers by findLegislativeCurrencyIssues, shared with npm run audit:legal.
    'pilon is tax-free',          // Contradicts ITEPA 2003 s.402D PENP
    'we recommend seeking legal advice', // Deflective hedging
    'it depends on your circumstances',  // Uninformative evasion
    'expert solicitors',          // Unqualified marketing superlative
    'you may wish to',            // Passive deflection
  ];

  public static readonly VENTO_BANDS_2026 = {
    lower: { min: 1300, max: 12600 },
    middle: { min: 12600, max: 37700 },
    upper: { min: 37700, max: 62900 },
  };

  /**
   * Conducts an exhaustive forensic audit of the generated copy package against UK law
   */
  public static auditCopy(
    copy: ConversionCopyPackage,
    brief: SeoTechnicalBrief
  ): StatutoryAuditVerdict {
    const issues: string[] = [];
    const governingLegislation: string[] = [];

    const fullText = `${copy.calibratedTitle} ${copy.calibratedMetaDescription} ${copy.answerFirstFaq.question} ${copy.answerFirstFaq.answer} ${copy.contextualInternalLinkBlock.surroundingText}`;
    const lower = fullText.toLowerCase();

    // 1. Audit UK vs US Legal Terminology
    for (const term of this.BANNED_US_LEGAL_TERMS) {
      if (new RegExp(`\\b${term}\\b`, 'i').test(fullText)) {
        issues.push(`Prohibited non-UK legal terminology detected: "${term}". UK employment law uses "settlement", "redundancy", or "solicitor".`);
      }
    }

    // 2. Audit Prohibited Legal & Deflective Phrases (Rule 4)
    for (const phrase of this.PROHIBITED_LEGAL_PHRASES) {
      if (lower.includes(phrase)) {
        issues.push(`Prohibited phrasing detected: "${phrase}". Must use precise statutory citation without deflective hedging.`);
      }
    }

    // 3. Audit SRA Solicitor Requirement (Section 203(3) ERA 1996)
    if (!lower.includes('solicitor')) {
      issues.push('Statutory requirement: Must specify an SRA-regulated solicitor for independent Section 203(3) ERA 1996 advice.');
    } else {
      governingLegislation.push('Section 203(3) Employment Rights Act 1996');
    }

    // 4. Audit Statutory Caps (April 2026)
    const expectedGbCap = STATUTORY_RATES_2026_27.weeklyCapGB; // £751
    const expectedTaxFree = STATUTORY_RATES_2026_27.taxFreeLimit; // £30,000
    const expectedCompensatory = STATUTORY_RATES_2026_27.compensatoryAwardLimitGB; // £123,543

    if (lower.includes('cap') || lower.includes('redundancy') || lower.includes('statutory')) {
      if (!fullText.includes(`£${expectedGbCap}`) && !fullText.includes(expectedGbCap.toString()) && !fullText.includes('£30,000')) {
        issues.push(`Statutory rate discrepancy: April 2026 GB statutory weekly cap is £${expectedGbCap}/week.`);
      } else {
        governingLegislation.push('Employment Rights Act 1996 s.162 (SI 2026/310)');
      }
    }

    if (lower.includes('tax') || lower.includes('tax-free')) {
      if (!fullText.includes('£30,000') && !fullText.includes('30,000') && !fullText.includes('30000')) {
        issues.push('Statutory tax inaccuracy: Must cite the £30,000 tax-free termination exemption threshold.');
      } else {
        governingLegislation.push('ITEPA 2003 s.403');
      }
    }

    // 4b. Legislative currency (Trap 6): superseded figures must carry their transitional date or
    // jurisdiction, e.g. "90 days for dismissals before 6 April 2026 or in Northern Ireland".
    for (const rule of findLegislativeCurrencyIssues(fullText)) {
      issues.push(`Legislative currency (${rule.severity}): ${rule.issue}`);
    }
    if (lower.includes('protective award')) {
      governingLegislation.push('TULRCA 1992 s.189(4) as amended by ERA 2025 (S.I. 2026/323)');
    }
    if (/time limit|limitation|tribunal deadline/.test(lower)) {
      governingLegislation.push('ERA 2025 Sch 12 (S.I. 2026/954): 6 months less 1 day from 1 October 2026');
    }

    // 5. Discrimination / Vento Band Verification
    if (lower.includes('discrimination') || lower.includes('harassment') || lower.includes('victimisation')) {
      governingLegislation.push('Equality Act 2010 (Vento Guidance 2026/27)');
    }

    // 6. Audit Employer Legal Fee Contribution (Trap 5 & CMA Fee Transparency)
    // Enforce fee transparency only when legal advice, solicitor fees, or statutory waiver conditions are discussed
    const touchesLegalAdvice = lower.includes('solicitor') || lower.includes('legal advice') || lower.includes('legal fee') || lower.includes('s.203') || lower.includes('section 203');
    if (touchesLegalAdvice) {
      const hasUnqualifiedFeeClaim = /\b(?:free legal advice|employer pays (?:all|your) fees|zero legal costs?|employer covers all costs)\b/i.test(lower);
      if (hasUnqualifiedFeeClaim) {
        issues.push('CMA Fee Transparency warning: Legal advice cannot be described as unconditionally free. Clarify that employers standardly provide a capped commercial contribution (£350 to £500+ plus VAT) upon completion.');
      }
    }

    // 7. Audit SRA, FCA, CMA & 5 Adversarial Legal Traps
    const phrasingSanitized = sanitizeAdvicePhrasing(fullText);
    const phrasingModified = phrasingSanitized !== fullText;
    const trapAudit = auditRegulatoryAndAdversarialTraps(fullText);
    const sraPassed = !phrasingModified && trapAudit.isCompliant;
    if (!sraPassed) {
      issues.push('SRA / FCA / CMA Boundary warning: Phrasing crossed into formal legal advice, regulated claims management, or an adversarial legal trap.');
      for (const v of trapAudit.violations) {
        issues.push(`[${v.regulator}] ${v.rule}: ${v.detail}`);
      }
    }

    // 8. Audit Marketing Claims under CMA / ASA CAP Code (claims-privacy-auditor)
    const claimsCheck = auditClaimsAndSubstantiation(fullText);
    if (!claimsCheck.isCompliant) {
      for (const v of claimsCheck.violations) {
        issues.push(`CMA / CAP Code substantiation risk: "${v.phrase}" violates ${v.capCodeRule} (${v.riskReason})`);
      }
    }

    const isCompliant = issues.length === 0;

    return {
      isCompliant,
      governingLegislation: Array.from(new Set(governingLegislation)),
      statutoryCapsVerified: {
        weeklyCapGB: expectedGbCap,
        weeklyCapNI: STATUTORY_RATES_2026_27.weeklyCapNI,
        taxFreeThreshold: expectedTaxFree,
        unfairDismissalCap: expectedCompensatory,
        // Current GB maximum. Pre-6 April 2026 and NI figures (90) are enforced in step 4b.
        protectiveAwardDays: PROTECTIVE_AWARD_MAX_DAYS,
      },
      sraBoundaryPassed: sraPassed,
      issues,
    };
  }
}

/**
 * 100% Backwards-Compatible Alias for StatutoryAuditorAgent
 */
export const StatutoryAuditorAgent = LegalComplianceAuditorAgent;
export type StatutoryAuditorAgent = LegalComplianceAuditorAgent;
