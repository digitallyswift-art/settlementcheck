/**
 * Specialist Adversarial Head of Legal SEO Agent
 * Critically audits autonomous SEO recommendations against:
 * 1. Site Architecture & Cannibalization (Protecting /, /calculator/, and primary cluster anchors)
 * 2. Google SERP Title-Link Rewrite & Navboost Mechanics (Title-to-H1 intent parity)
 * 3. AEO / AI Overview Information Gain (Worked statutory examples over generic 2-sentence fluff)
 * 4. UK Employment & Tax Law Precision (ERA 1996 s.203, ITEPA 2003 s.403 vs s.402D PENP)
 */

import { callAI } from '@/lib/ai/gateway';
import { STATUTORY_RATES_2026_27, PROTECTIVE_AWARD_MAX_DAYS } from '@/lib/statutory-rates';
import {
  evaluateSeoBlastRadius,
  normalizeCanonicalPath,
} from '../guardrails/seo-blast-radius-guard';
import { auditRegulatoryAndAdversarialTraps } from '../guardrails/sra-boundary-guard';
import { SeoPolicyRegistry } from '../services/seo-policy-registry';
import {
  auditSerpPixelBudgets,
  calculateSerpPixelWidth,
  SERP_PIXEL_BUDGETS,
} from '../tools/serp-pixel-calculator';
import {
  AdversarialSeoReviewResult,
  SeoActuationScope,
  SeoDeploymentRiskTier,
  SeoGuardrailPolicyRule,
  SeoActionType,
  StatutoryWorkedCaseStudy,
  StatutoryComparisonTableData,
  InProseLinkPlacement,
  ContentGapBrief,
} from '../types';
import { ConversionCopywriterAgent } from './conversion-copywriter-agent';
import { SeoArchitectAgent } from './seo-architect-agent';

export interface AdversarialReviewInput {
  id?: string;
  query: string;
  targetCanonicalUrl: string;
  actionType?: SeoActionType | string;
  actuationScope?: SeoActuationScope;
  position?: number;
  impressions?: number;
  ctr?: number;
  primaryAnchorQuery?: string;
  targetPageExistingH1?: string;
  calibratedTitle: string;
  calibratedMetaDescription: string;
  faqQuestion?: string;
  faqAnswer?: string;
  contextualLinkSnippet?: string;
  workedExample?: StatutoryWorkedCaseStudy;
  comparisonTable?: StatutoryComparisonTableData;
  inProsePlacement?: InProseLinkPlacement;
  contentGapBrief?: ContentGapBrief;
}

export class AdversarialSeoHeadAgent {
  /**
   * Crafts a high-Information-Gain AEO answer block with concrete statutory mechanics
   * (ERA 1996 s.162 / s.203 & ITEPA 2003 s.403 / s.402D PENP) so Google AI Overviews cite it.
   */
  public static craftHighAuthorityAeoFaq(
    query: string,
    normPath: string
  ): { question: string; answer: string } {
    const q = query.toLowerCase();
    const capGB = STATUTORY_RATES_2026_27.weeklyCapGB; // £751
    const taxFree = STATUTORY_RATES_2026_27.taxFreeLimit; // £30,000

    if (q.includes('tax') || q.includes('30,000') || q.includes('30000') || q.includes('pilon')) {
      return {
        question: `How are UK settlement agreement payments taxed under ITEPA 2003?`,
        answer: `Under Section 403 of ITEPA 2003, up to £${taxFree.toLocaleString('en-GB')} of genuine ex-gratia compensation (including statutory redundancy pay) can be paid free of income tax and National Insurance. However, contractual notice pay (PILON), unworked notice under the Post-Employment Notice Pay (PENP s.402D) formula, and accrued holiday pay are taxed as normal earnings.`,
      };
    }

    if (q.includes('redundancy') || normPath.includes('redundancy')) {
      return {
        question: `How is statutory redundancy vs settlement agreement pay calculated in 2026?`,
        answer: `Under Section 162 of the Employment Rights Act 1996, statutory redundancy pay is calculated using your age, length of service (capped at 20 years), and weekly gross pay capped at £${capGB} in Great Britain (£${STATUTORY_RATES_2026_27.weeklyCapNI} in Northern Ireland). Combined statutory and ex-gratia termination payments up to £${taxFree.toLocaleString('en-GB')} are tax-free under s.403 ITEPA 2003, while notice pay (PILON) remains taxable.`,
      };
    }

    return {
      question: `How do you calculate a fair UK settlement agreement payout in 2026?`,
      answer: `A UK settlement agreement payout combines three parts: (1) contractual notice pay (PILON) and accrued holiday (taxable under ITEPA 2003 s.402D), (2) statutory redundancy pay based on age and up to 20 years' service (capped at £${capGB}/week under ERA 1996 s.162), and (3) a negotiated ex-gratia compensation sum. Genuine termination compensation up to £${taxFree.toLocaleString('en-GB')} is tax-free under s.403 ITEPA 2003.`,
    };
  }

  /**
   * Builds an anchor-safe, brand-compliant Title (50-60 chars, ≤580px) that never strips
   * the page's primary cluster anchor or commercial hook.
   */
  public static craftAnchorSafeTitle(
    query: string,
    normPath: string,
    primaryAnchor?: string
  ): string {
    if (normPath === '/') {
      return 'Settlement Agreement Calculator UK (2026) | SettlementCheck';
    }
    if (normPath === '/calculator/') {
      return 'Settlement Agreement Calculator UK (2026) | SettlementCheck';
    }

    const baseAnchor = primaryAnchor || query;
    let calibrated = ConversionCopywriterAgent.craftCalibratedTitle(baseAnchor);
    if (normPath.includes('calculator') && !/calculator/i.test(calibrated)) {
      calibrated = ConversionCopywriterAgent.craftCalibratedTitle(query);
      if (!/calculator/i.test(calibrated)) {
        return 'Settlement Agreement Calculator UK (2026) | SettlementCheck';
      }
    }
    return calibrated;
  }

  /**
   * Executes a comprehensive Adversarial Head of SEO audit on any staged or live package.
   */
  public static async evaluatePackage(
    input: AdversarialReviewInput
  ): Promise<AdversarialSeoReviewResult> {
    const normPath = normalizeCanonicalPath(input.targetCanonicalUrl);
    const pos = input.position ? Number(input.position) : 15.0;
    const baselineH1 =
      input.targetPageExistingH1 ||
      SeoArchitectAgent.CANONICAL_ROUTE_H1_MAP[normPath] ||
      'Settlement Agreement Calculator & Free Solicitor Check UK';

    const blast = evaluateSeoBlastRadius(input);
    const critiquePoints: string[] = [];

    const isCoreRoute = normPath === '/' || normPath === '/calculator/';
    const overwritesTitle = (input.actuationScope || 'FULL_META_AND_FAQ') === 'FULL_META_AND_FAQ';

    // 0A. Strict Route Contract for / (Root Domain Intent Protection & Anti-Decoupling Law)
    if (normPath === '/') {
      const proposedTitleLower = (input.calibratedTitle || '').toLowerCase();
      // Enforce Core Directive 5: Homepage holds >95% PageRank; stripping calculator intent collapses rankings
      if (
        proposedTitleLower.includes('triage') ||
        proposedTitleLower.includes('dossier') ||
        proposedTitleLower.includes('intake')
      ) {
        critiquePoints.push(
          `Corporate SERP Jargon Violation: Administrative jargon ("${input.calibratedTitle}") detected on homepage (/). Homepage must maintain clear transactional/calculator intent ('Settlement Agreement Calculator UK (2026) | SettlementCheck') and avoid corporate terminology.`
        );
      }
    }

    // 0B. Strict Route Contract for /calculator/ (Sole Commercial Transactional Tool)
    if (normPath === '/calculator/') {
      if (overwritesTitle && input.calibratedTitle && input.calibratedTitle.length > 60) {
        critiquePoints.push(
          `Character Budget Exceeded: /calculator/ title ("${input.calibratedTitle}", ${input.calibratedTitle.length} chars) exceeds the strict 50-60 character budget.`
        );
      }
    }

    // 0C. Anti-Churn Title Freeze (policy_anti_churn_title_freeze)
    // If an existing page title is already within 50-60 characters and CTR calibrated / satisfies SERP pixel budgets,
    // reject cosmetic title rewrites and downgrade actuationScope to ADDITIVE_CONTENT_AND_LINKS.
    if (overwritesTitle && !isCoreRoute) {
      const existingTitleCandidate = input.targetPageExistingH1
        ? (input.targetPageExistingH1.includes('SettlementCheck')
            ? input.targetPageExistingH1
            : `${input.targetPageExistingH1} | SettlementCheck`)
        : (SeoArchitectAgent.CANONICAL_ROUTE_H1_MAP[normPath]
            ? (SeoArchitectAgent.CANONICAL_ROUTE_H1_MAP[normPath].includes('SettlementCheck')
                ? SeoArchitectAgent.CANONICAL_ROUTE_H1_MAP[normPath]
                : `${SeoArchitectAgent.CANONICAL_ROUTE_H1_MAP[normPath]} | SettlementCheck`)
            : undefined);

      if (existingTitleCandidate) {
        const proposedTitle = (input.calibratedTitle || '').trim();
        const isDifferent = proposedTitle.toLowerCase() !== existingTitleCandidate.trim().toLowerCase();
        const existingLen = existingTitleCandidate.length;
        const pixelAudit = auditSerpPixelBudgets(existingTitleCandidate, '');

        const isCalibratedAndWithinBudget =
          (existingLen >= 50 && existingLen <= 60) || pixelAudit.isTitleWithinPixelBudget;

        if (isDifferent && isCalibratedAndWithinBudget) {
          critiquePoints.push(
            `Anti-Churn Title Freeze (policy_anti_churn_title_freeze): Existing page title ("${existingTitleCandidate}", ${existingLen} chars, ${pixelAudit.titlePixels}px) already satisfies SERP pixel budgets and CTR calibration. Rejecting cosmetic title rewrite ("${proposedTitle}"). Actuation scope must be downgraded to ADDITIVE_CONTENT_AND_LINKS.`
          );
        }
      }
    }

    // 1. Check Title Overwrite on Page 2 / Secondary Queries
    if (overwritesTitle && pos > 10.0) {
      critiquePoints.push(
        `Page 2 Title-Churn Trap: "${input.query}" is at Position ${pos.toFixed(1)} (Page 2). Overwriting the live <title> of ${normPath} for a Page 2 query will not lift rankings (Navboost CTR weight applies on Page 1) and destabilizes existing Page 1 rankings.`
      );
    }

    // 2. Check Core Money Page & Protected Cluster Anchor Loss
    if (blast.tradeOffSummary.droppedAnchorTokens.length > 0) {
      critiquePoints.push(
        `Anchor Cannibalization: Proposed title ("${input.calibratedTitle}") strips key token(s) [${blast.tradeOffSummary.droppedAnchorTokens.join(', ')}] from the page's primary anchor ("${input.primaryAnchorQuery || input.query}").`
      );
    }

    if (!/settlementcheck/i.test(input.calibratedTitle || '')) {
      critiquePoints.push(
        `Brand & E-E-A-T Stripping: Proposed title removes "| SettlementCheck", weakening brand recognition and commercial authority on the SERP.`
      );
    }

    if (isCoreRoute && /^how to\b/i.test((input.calibratedTitle || '').trim())) {
      critiquePoints.push(
        `Intent Downgrade (Transactional → Informational): Turning ${normPath} into a "How to..." headline conflicts with the server H1 ("${baselineH1}"), triggering Google's Title-Link Rewrite algorithm (~68% override rate) and reducing commercial calculator conversions.`
      );
    }

    // 3. Check YMYL Legal & Tax Precision in FAQ
    const combinedFaq = `${input.faqQuestion || ''} ${input.faqAnswer || ''}`;
    if (/\byou can expect\b/i.test(combinedFaq)) {
      critiquePoints.push(
        `YMYL / HMRC Tax Precision Flaw: FAQ states "You can expect up to £30,000 tax-free" without distinguishing taxable PILON / Post-Employment Notice Pay (ITEPA 2003 s.402D) from non-contractual ex-gratia compensation (s.403).`
      );
    } else if ((input.faqAnswer || '').length < 180) {
      critiquePoints.push(
        `Low Information Gain for Google AI Overviews: The 2-sentence FAQ repeats generic statutory caps without explaining the 3-part settlement structure (PILON vs Statutory Redundancy vs Ex-Gratia), reducing AEO citation probability.`
      );
    }

    // 4. Check Internal Link Snippet & PageRank Routing (Self-Referential & Misdirected Targets)
    if (input.contextualLinkSnippet) {
      const linkMatch = input.contextualLinkSnippet.match(/\[([^\]]+)\]\(([^)]+)\)/);
      if (linkMatch) {
        const linkAnchor = linkMatch[1];
        const linkHref = linkMatch[2];
        const normLink = normalizeCanonicalPath(linkHref);

        // Anti-pattern 4A: Self-referential internal link
        if (normLink === normPath) {
          critiquePoints.push(
            `Self-Referential Internal Link Antipattern: Contextual snippet attempts to link to "${normLink}" while host page is already "${normPath}". Internal links must pass PageRank forward to a downstream subpage or dedicated tool, never cycle back to the host.`
          );
        }

        // Anti-pattern 4B: Cannibalization trap on money pages
        if (isCoreRoute && normLink === '/calculator/' && normPath === '/calculator/') {
          critiquePoints.push(
            `Cannibalization Routing Trap: Injecting anchor "[${linkAnchor}]" targeting /calculator/ on /calculator/ does not consolidate ranking equity. GSC data shows / is already the primary ranking asset (Pos ~10.6 vs /calculator/ at Pos 78+). Link equity should flow to supporting guides or preserve non-cyclical routing.`
          );
        }
      } else {
        critiquePoints.push(
          `Malformed Contextual Link: Action requested an internal link snippet, but the snippet does not contain a valid Markdown link [anchor](/route/).`
        );
      }
    }

    // 5. Invariant & Regulatory Blast-Radius Integrity
    // Inherit any critical risk flags detected by deterministic blast-radius analysis
    if (blast.riskReasons && blast.riskReasons.length > 0) {
      for (const reason of blast.riskReasons) {
        if (
          !reason.startsWith('Safe additive update') &&
          !reason.includes('Updates the Google search headline') &&
          !critiquePoints.some(c => c.toLowerCase().includes(reason.slice(0, 30).toLowerCase()))
        ) {
          critiquePoints.push(`Blast-Radius Integrity Guard: ${reason}`);
        }
      }
    }

    // 6. SRA Regulatory Boundary & Unauthorized Practice of Law Guard (Legal Services Act 2007)
    const allPackageCopy = `${input.calibratedTitle || ''} ${input.calibratedMetaDescription || ''} ${input.faqQuestion || ''} ${input.faqAnswer || ''} ${input.contextualLinkSnippet || ''}`;
    const trapCheck = auditRegulatoryAndAdversarialTraps(allPackageCopy);
    if (!trapCheck.isCompliant) {
      for (const v of trapCheck.violations) {
        critiquePoints.push(`Regulatory Boundary (${v.regulator} - ${v.rule}): ${v.detail}`);
      }
    }

    // Explicit check for prescriptive legal advice imperatives
    if (/\b(?:we advise you to|our legal advice is|as your solicitor|we will advise you on whether)\b/i.test(allPackageCopy)) {
      critiquePoints.push(
        `SRA Legal Advice Crossing: Copy claims or implies SettlementCheck provides direct legal advice or representation. Under LSA 2007 s.12, formal statutory advice must be delivered exclusively by an independent SRA-regulated solicitor.`
      );
    }

    // 7. FCA Claims Management & CMA Fee Transparency Check
    if (/\b(?:we will recover what you are owed|guaranteed payout|maximize your claim|no win no fee)\b/i.test(allPackageCopy)) {
      critiquePoints.push(
        `FCA Regulated Claims Activity Breach: Copy uses aggressive CMC marketing promises ("recover what you are owed", "guaranteed payout"). SettlementCheck is an independent calculation and triage platform, not an FCA-regulated claims management company.`
      );
    }
    if (/\b(?:employer (?:is legally required to|must) pay|employer covers all costs|your employer pays (?:all |your )?fees|pays towards your case|zero fees to you)\b/i.test(allPackageCopy)) {
      critiquePoints.push(
        `CMA Fee Misstatement (DMCC Act 2024 / CPUTR 2008 & ERA 1996 s.203(3)): Stating that an employer pays your fees or pays for your case is misleading. Section 203 does not mandate employer payment; employers standardly provide a capped contribution (typically £350 to £500+ +VAT) upon agreement completion, and unapproved abortive fees remain subject to the solicitor retainer.`
      );
    }

    // 8. Calculation Intent & Above-The-Fold CRO Displacement Guard
    // When optimizing a calculation tool (/calculator/ or /*-calculator/), verify that copy does not displace the UI
    const isInteractiveCalculatorRoute = normPath.includes('calculator') || normPath === '/';
    if (isInteractiveCalculatorRoute) {
      // Check if proposed action attempts to inject massive informational copy above the tool
      if ((input.faqAnswer || '').length > 600) {
        critiquePoints.push(
          `Calculator Above-The-Fold Displacement: FAQ answer exceeds 600 characters (${input.faqAnswer?.length} chars). On mobile devices, large text blocks displace interactive calculator inputs below the fold, causing bounce rate spikes and Google Helpful Content demotions.`
        );
      }
    }

    // 9. AEO / Information Gain: Concrete Worked Statutory Calculation Standard
    // Payout and calculation intent queries require concrete 3-part statutory grounding
    const isPayoutOrCalcIntent = /calculate|calculator|payout|how much|amount|redundancy|severance/i.test(input.query);
    if (isPayoutOrCalcIntent && input.faqAnswer) {
      const mentionsRedundancyCap = input.faqAnswer.includes(String(STATUTORY_RATES_2026_27.weeklyCapGB)) || input.faqAnswer.includes('751');
      const mentionsTaxFreeCap = input.faqAnswer.includes('30,000') || input.faqAnswer.includes('30000');
      const mentionsPilonOrNotice = /pilon|notice|contractual/i.test(input.faqAnswer);

      if (!mentionsRedundancyCap || !mentionsTaxFreeCap) {
        critiquePoints.push(
          `AEO Statutory Grounding Gap: The proposed answer targets calculation intent ("${input.query}") but lacks concrete 2026 statutory figures (£${STATUTORY_RATES_2026_27.weeklyCapGB}/wk redundancy cap under ERA 1996 s.162 or £30,000 tax exemption under ITEPA 2003 s.403). Google AI Overviews cite worked statutory calculations over general statements.`
        );
      } else if (!mentionsPilonOrNotice) {
        critiquePoints.push(
          `AEO Information Gain Gap: Answer omits contractual notice pay (PILON) taxation under ITEPA 2003 s.402D. A high-ranking settlement calculation answer must clarify the 3-part structure (PILON + Statutory Redundancy + Ex-Gratia).`
        );
      }
    }

    // 10. Structured Schema Entity Parity
    // Ensure calculator pages are flagged if structured data is missing or restricted to deprecated FAQPage
    if (isInteractiveCalculatorRoute && input.actionType === 'SCHEMA_FAQ_SNIPPET') {
      critiquePoints.push(
        `Structured Data Entity Warning: Standalone commercial FAQPage schema is deprecated by Google (Aug 2023 update). On ${normPath}, structured data must declare the primary entity as WebApplication with applicationCategory: FinanceApplication.`
      );
    }

    // 11. FAQ Monoculture & Multi-Vector Information Gain Audit
    const isTaxOrPilonIntent = /tax|30000|30k|pilon|notice pay|deduction|gross to net/i.test(input.query);
    if (isPayoutOrCalcIntent && !input.workedExample) {
      critiquePoints.push(
        `FAQ Monoculture Detected: Adding another generic FAQ block for "${input.query}" provides minimal Information Gain. Google AI Overviews and Helpful Content systems favor worked statutory calculation models. Upgrading strategy to STATUTORY_CASE_STUDY.`
      );
    }
    if (isTaxOrPilonIntent && !input.comparisonTable) {
      critiquePoints.push(
        `FAQ Monoculture on Tax Query: A simple text accordion cannot adequately explain the multi-tier taxation rules (taxable notice pay vs £30k ex-gratia exemption). Upgrading strategy to STATUTORY_COMPARISON_TABLE.`
      );
    }

    // Determine Verdict & Counter-Proposal
    const hasCoreRouteOrFreezeViolation = critiquePoints.some(c =>
      c.includes('Route Contract Violation') ||
      c.includes('Core Route Contract Lock') ||
      c.includes('Anti-Churn Title Freeze')
    );

    const isCriticalRisk = blast.deploymentRisk === 'CRITICAL_RISK' || hasCoreRouteOrFreezeViolation;
    const hasFatalDefect =
      isCriticalRisk ||
      critiquePoints.some(c =>
        c.includes('Self-Referential') ||
        c.includes('Cannibalization') ||
        c.includes('Page 2 Title-Churn') ||
        c.includes('Route Contract Violation') ||
        c.includes('Core Route Contract Lock') ||
        c.includes('Anti-Churn Title Freeze')
      );

    const needsCounterPlan = critiquePoints.length > 0 || isCriticalRisk;
    const isDestructiveVeto = overwritesTitle && (isCoreRoute || hasFatalDefect);

    const recommendedScope: SeoActuationScope =
      hasCoreRouteOrFreezeViolation ||
      pos > 10.0 ||
      (isCoreRoute && (input.query || '').toLowerCase() !== (input.primaryAnchorQuery || '').toLowerCase())
        ? 'ADDITIVE_CONTENT_AND_LINKS'
        : 'FULL_META_AND_FAQ';

    const existingH1WithBrand = input.targetPageExistingH1
      ? (input.targetPageExistingH1.includes('SettlementCheck')
          ? input.targetPageExistingH1
          : `${input.targetPageExistingH1} | SettlementCheck`)
      : '';
    const existingH1FitsSerpBudget =
      existingH1WithBrand.length >= 50 &&
      existingH1WithBrand.length <= 60 &&
      calculateSerpPixelWidth(existingH1WithBrand, 'title') <= SERP_PIXEL_BUDGETS.DESKTOP_TITLE_MAX_PX;

    const safeTitle =
      normPath === '/'
        ? 'Settlement Agreement Calculator UK (2026) | SettlementCheck'
        : normPath === '/calculator/'
        ? 'Settlement Agreement Calculator UK (2026) | SettlementCheck'
        : recommendedScope === 'ADDITIVE_CONTENT_AND_LINKS' && existingH1FitsSerpBudget
        ? existingH1WithBrand
        : this.craftAnchorSafeTitle(input.query, normPath, input.primaryAnchorQuery);

    const safeMeta = ConversionCopywriterAgent.craftCalibratedMetaDescription(
      input.primaryAnchorQuery || input.query,
      STATUTORY_RATES_2026_27.weeklyCapGB,
      STATUTORY_RATES_2026_27.taxFreeLimit
    );

    const highAuthFaq = this.craftHighAuthorityAeoFaq(input.query, normPath);
    const sourceGuide =
      normPath === '/guides/how-to-negotiate-a-settlement-agreement/'
        ? '/guides/average-settlement-agreement-payout-uk/'
        : '/guides/how-to-negotiate-a-settlement-agreement/';

    // Calculate non-cyclical, authoritative link destination:
    // If the host is /calculator/, pass equity down to a relevant guide rather than self-linking.
    // If the host is a guide or homepage, link to /calculator/ or the appropriate sub-calculator.
    let counterLinkTarget = '/calculator/';
    if (normPath === '/calculator/') {
      const qLower = (input.query || '').toLowerCase();
      if (qLower.includes('tax') || qLower.includes('pilon')) {
        counterLinkTarget = '/settlement-agreement-tax-calculator/';
      } else if (qLower.includes('redundancy')) {
        counterLinkTarget = '/redundancy-calculator/';
      } else if (qLower.includes('compromise')) {
        counterLinkTarget = '/guides/compromise-agreement-calculator-uk/';
      } else {
        counterLinkTarget = '/guides/how-to-negotiate-a-settlement-agreement/';
      }
    } else if (normPath === '/') {
      counterLinkTarget = '/calculator/';
    }

    const counterContextualLink = `Before signing, use our [${input.primaryAnchorQuery || input.query}](${counterLinkTarget}) to check your statutory redundancy floor (£${STATUTORY_RATES_2026_27.weeklyCapGB}/week cap) and £30,000 tax-free threshold under Section 403 ITEPA 2003.`;

    let executiveSummary = needsCounterPlan
      ? isDestructiveVeto
        ? `Vetoed. This proposal contains high-risk structural defects for ${normPath} (${
            overwritesTitle ? `destabilises live title for Pos ${pos.toFixed(1)} query` : 'self-referential link / cannibalization detected'
          }). Review the non-destructive Counter-Plan below.`
        : `Hold on deploying this as-is. The original agent proposal has ${critiquePoints.length} strategic SEO/YMYL weakness(es) that reduce ranking impact. I have prepared a safer Counter-Plan below that locks your live headline, upgrades the AI Overview answer with full ITEPA 2003 s.403 / PILON precision, and builds non-cyclical internal link equity instead.`
      : `Approved. This package preserves your route architecture, keeps your primary keyword anchor intact, and complies with April 2026 statutory rates (£751/wk cap) and SERP pixel bounds.`;

    // Optionally enrich executive summary via fast LLM with active policy constraints
    try {
      const policyContext = SeoPolicyRegistry.formatPromptConstraints(normPath);
      const prompt = `
You are the Adversarial Head of Legal SEO for SettlementCheck (settlementcheck.co.uk).
Critically inspect this autonomous SEO proposal for query "${input.query}" (GSC Rank: Pos ${pos.toFixed(1)}, Target Route: ${normPath}).
Host Page Existing H1: "${baselineH1}"
Proposed Title: "${input.calibratedTitle}"
Proposed Meta: "${input.calibratedMetaDescription}"
Proposed Link Snippet: "${input.contextualLinkSnippet || 'None'}"
Proposed FAQ: Q: "${input.faqQuestion}" | A: "${input.faqAnswer}"
Identified Flaws:
${critiquePoints.map((c, i) => `${i + 1}. ${c}`).join('\n')}
Active Guardrail Policies:
${policyContext}

Explain in 2 crisp, plain-English sentences to the site owner why this proposal is risky or needs adjustment, and what the safer action is. Focus on protecting ranking equity, preventing self-referential linking, and statutory accuracy. Zero em dashes.
Return JSON: { "plainEnglishVerdict": string }
`;
      if (needsCounterPlan) {
        const aiRes = await callAI({
          tier: 'fast',
          messages: [{ role: 'user', content: prompt }],
          jsonMode: true,
        });
        if (
          aiRes.structuredData &&
          typeof aiRes.structuredData === 'object' &&
          (aiRes.structuredData as any).plainEnglishVerdict
        ) {
          executiveSummary = ConversionCopywriterAgent.sanitizeCopy(
            String((aiRes.structuredData as any).plainEnglishVerdict)
          );
        }
      }
    } catch {
      // Deterministic executiveSummary already populated
    }

    const candidatePolicyRule: SeoGuardrailPolicyRule | undefined = needsCounterPlan
      ? {
          id: `policy_${normPath.replace(/\//g, '_') || 'home'}_${Date.now()}`,
          scopeType: isCoreRoute ? 'ROUTE' : 'GLOBAL',
          scopeValue: isCoreRoute ? normPath : '*',
          ruleTitle: isCoreRoute
            ? (normPath === '/'
                ? 'Root Domain Intent Protection & Anti-Decoupling Law'
                : 'Protect Main Calculator Deep-Funnel Tool')
            : `Enforce Additive Scope & ITEPA s.403 Precision on Pos > 10 Queries`,
          constraintDescription: isCoreRoute
            ? (normPath === '/'
                ? "The Homepage (/) commands >95% of domain PageRank and is strictly protected under the Anti-Decoupling Law (Title: 'Settlement Agreement Calculator UK (2026) | SettlementCheck', H1: 'Settlement Agreement Calculator UK (2026)'). Strictly prohibit stripping 'Settlement Agreement Calculator' or replacing it with corporate administrative jargon like 'Triage Hub', 'Intake Platform', or 'Checker Hub'."
                : "Preserve /calculator/ as the Deep-Funnel Transactional Tool ('Settlement Agreement Calculator UK (2026) | SettlementCheck'). Title must strictly comply with the 50-60 character budget (never exceeding 60 characters). Never replace the <title> with informational phrasing.")
            : `For striking-distance queries (Pos > 10), use ADDITIVE_CONTENT_AND_LINKS scope and qualify £30,000 tax-free compensation (ITEPA 2003 s.403) vs taxable PILON (s.402D) from ${sourceGuide}.`,
          lockTitleOverwrite: isCoreRoute,
          requiredTokens: normPath === '/' ? ['settlement', 'agreement', 'calculator'] : isCoreRoute ? ['settlement', 'calculator', 'uk'] : [],
          prohibitedPhrases: normPath === '/' ? ['sra triage', 'triage hub', 'intake platform', 'how to calculate your settlement'] : ['you can expect up to', 'how to calculate your settlement'],
          source: 'ADVERSARIAL_HEAD_PROMOTED',
          createdAt: new Date().toISOString(),
        }
      : undefined;

    // Multi-Vector Strategy Synthesis for Counter-Proposal
    let recommendedActionType: SeoActionType = 'IN_PROSE_INTERNAL_LINK';
    let counterWorkedExample: StatutoryWorkedCaseStudy | undefined = input.workedExample;
    let counterComparisonTable: StatutoryComparisonTableData | undefined = input.comparisonTable;

    if (isPayoutOrCalcIntent) {
      recommendedActionType = 'STATUTORY_CASE_STUDY';
      if (!counterWorkedExample) {
        counterWorkedExample = ConversionCopywriterAgent.generateWorkedStatutoryExample({
          query: input.query,
          targetCanonicalUrl: input.targetCanonicalUrl,
          searchIntent: 'TRANSACTIONAL_CALCULATOR',
          currentMetrics: { impressions: input.impressions ?? 0, clicks: 0, position: pos, ctr: input.ctr ?? 0 },
          statutoryInvariants: {
            weeklyCapGB: STATUTORY_RATES_2026_27.weeklyCapGB,
            weeklyCapNI: STATUTORY_RATES_2026_27.weeklyCapNI,
            taxFreeThreshold: STATUTORY_RATES_2026_27.taxFreeLimit,
            unfairDismissalCap: STATUTORY_RATES_2026_27.compensatoryAwardLimitGB,
            protectiveAwardDays: PROTECTIVE_AWARD_MAX_DAYS,
          },
          characterBudgets: { titleMin: 50, titleMax: 60, metaMin: 140, metaMax: 155 },
          schemaSpecification: { type: 'WebApplication', primarySubject: input.query, targetFaqQuestion: highAuthFaq.question },
          internalLinkGraph: {
            sourceRoutes: [sourceGuide],
            destinationRoute: normPath,
            exactAnchorText: input.primaryAnchorQuery || input.query,
          },
        });
      }
    } else if (isTaxOrPilonIntent) {
      recommendedActionType = 'STATUTORY_COMPARISON_TABLE';
      if (!counterComparisonTable) {
        counterComparisonTable = ConversionCopywriterAgent.generateStatutoryComparisonTable({
          query: input.query,
          targetCanonicalUrl: input.targetCanonicalUrl,
          searchIntent: 'TAX_STATUTORY_EXEMPTION',
          currentMetrics: { impressions: input.impressions ?? 0, clicks: 0, position: pos, ctr: input.ctr ?? 0 },
          statutoryInvariants: {
            weeklyCapGB: STATUTORY_RATES_2026_27.weeklyCapGB,
            weeklyCapNI: STATUTORY_RATES_2026_27.weeklyCapNI,
            taxFreeThreshold: STATUTORY_RATES_2026_27.taxFreeLimit,
            unfairDismissalCap: STATUTORY_RATES_2026_27.compensatoryAwardLimitGB,
            protectiveAwardDays: PROTECTIVE_AWARD_MAX_DAYS,
          },
          characterBudgets: { titleMin: 50, titleMax: 60, metaMin: 140, metaMax: 155 },
          schemaSpecification: { type: 'HowTo', primarySubject: input.query, targetFaqQuestion: highAuthFaq.question },
          internalLinkGraph: {
            sourceRoutes: [sourceGuide],
            destinationRoute: normPath,
            exactAnchorText: input.primaryAnchorQuery || input.query,
          },
        });
      }
    } else if (pos <= 8.5) {
      recommendedActionType = 'META_RECALIBRATION';
    } else {
      recommendedActionType = 'IN_PROSE_INTERNAL_LINK';
    }

    return {
      verdict: isDestructiveVeto
        ? 'VETO_DESTRUCTIVE'
        : needsCounterPlan
        ? 'COUNTER_PLAN_RECOMMENDED'
        : 'APPROVED_AS_IS',
      deploymentRisk: blast.deploymentRisk,
      executiveSummary,
      critiquePoints,
      counterProposal: needsCounterPlan
        ? {
            calibratedTitle: safeTitle,
            calibratedMetaDescription: safeMeta,
            faqQuestion: highAuthFaq.question,
            faqAnswer: highAuthFaq.answer,
            contextualLinkSnippet: counterContextualLink,
            actuationScope: recommendedScope,
            targetCanonicalUrl: input.targetCanonicalUrl,
            actionType: recommendedActionType,
            workedExample: counterWorkedExample,
            comparisonTable: counterComparisonTable,
            inProsePlacement: input.inProsePlacement,
            contentGapBrief: input.contentGapBrief,
          }
        : undefined,
      candidatePolicyRule,
      evaluatedAt: new Date().toISOString(),
    };
  }
}
