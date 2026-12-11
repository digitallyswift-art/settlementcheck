/**
 * SettlementCheck Adversarial CRO Agent
 *
 * Implements the dual-perspective debate:
 * - The Friction Prosecutor: Argues drop-offs stem from cognitive fatigue, jargon, or UI ambiguity.
 * - The Trust Defense: Argues drop-offs stem from fear of employer interception, data sharing, or fees.
 * - The Compliance Arbiter: Synthesizes the debate into a single SRA & CAP Code compliant hypothesis.
 *
 * Zero-Hallucination Invariant: Strictly refuses to generate proposals unless
 * the StatisticalValidator confirms p < 0.05 and N >= 250.
 */

import { callAI } from '@/lib/ai/gateway';
import { ConversionImprovementPackage, CipCategory } from '../types';
import { StatisticalValidator, StatisticalSignificanceResult } from '../tools/statistical-validator';
import { auditRegulatoryAndAdversarialTraps } from '../guardrails/sra-boundary-guard';
import { auditClaimsAndSubstantiation } from '../guardrails/cap-code-claims-guard';

export interface FunnelAuditTarget {
  targetRoute: string;
  targetComponent: string;
  stepName: string;
  category: CipCategory;
  controlSuccesses: number;
  controlTotal: number;
  variantSuccesses: number;
  variantTotal: number;
  currentCopySnippet: string;
}

function sanitizeCroCopy(text: string): string {
  return text
    .replace(/—/g, ' - ')
    .replace(/–/g, '-')
    .replace(/\blawyer\b/gi, 'solicitor')
    .replace(/\battorney\b/gi, 'solicitor')
    .replace(/\bseverance\b/gi, 'settlement')
    .replace(/\blayoff\b/gi, 'redundancy')
    .replace(/\blabor court\b/gi, 'employment tribunal')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export class AdversarialCroAgent {
  /**
   * Generates a validated Conversion Improvement Package (CIP)
   * Enforces mathematical gate and deterministic regulatory guards.
   */
  public static async evaluateAndSynthesize(
    target: FunnelAuditTarget
  ): Promise<ConversionImprovementPackage | null> {
    // 1. Deterministic Statistical Invariant Gate
    const statResult: StatisticalSignificanceResult = StatisticalValidator.evaluateSignificance(
      target.controlSuccesses,
      target.controlTotal,
      target.variantSuccesses,
      target.variantTotal
    );

    if (!statResult.canTriggerAgent) {
      console.log(`[AdversarialCroAgent] Silenced: ${statResult.silenceReason}`);
      return null;
    }

    // 2. Deterministic Compliant Baseline (Fallback when LLM is unconfigured or fails guards)
    let prosecutorArgument = sanitizeCroCopy(
      `Cognitive overload on ${target.stepName}. Users face statutory terminology without immediate plain-English context, causing hesitation at conversion.`
    );
    let defenseArgument = sanitizeCroCopy(
      `Confidentiality and fear of employer discovery. UK employees hesitate to enter salary or offer details without explicit Section 203(3) ERA 1996 and UK GDPR privacy reassurance.`
    );
    let synthesizedInsight = sanitizeCroCopy(
      `Synthesised consensus: Reinforce private handling under UK GDPR and ACAS Code 4 while keeping the next action clear and descriptive.`
    );

    let fallbackReplacement = target.currentCopySnippet;
    let placement = 'mid_container';

    if (target.category === 'FUNNEL_STEP_DECAY') {
      fallbackReplacement = `${target.currentCopySnippet} (Private check under UK GDPR. Your employer is never notified.)`;
      placement = 'inline_helper';
    } else if (target.category === 'LEAKY_BUCKET_CONVERSION') {
      fallbackReplacement = `Check your statutory notice and tax position under April 2026 UK rates ->`;
      placement = 'in_article_callout';
    } else if (target.category === 'PRIVACY_FRICTION_REDUCTION') {
      fallbackReplacement = `SRA-regulated employment solicitors | Employers standardly provide a capped contribution upon completion under Section 203(3) ERA 1996`;
      placement = 'cta_subtext';
    } else if (target.category === 'MOBILE_VIEWPORT_RECOVERY') {
      fallbackReplacement = `Private 2-minute statutory baseline check on mobile. Zero employer notification.`;
      placement = 'mobile_sticky_subtext';
    }
    fallbackReplacement = sanitizeCroCopy(fallbackReplacement);

    let proposedReplacement = fallbackReplacement;

    // 3. Live Cognitive LLM Adversarial Synthesis when an external provider key is configured
    const hasLiveLlm = Boolean(
      process.env.GEMINI_API_KEY || process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY
    );

    if (hasLiveLlm) {
      try {
        const prompt = `
You are SettlementCheck's Adversarial CRO Arbiter evaluating a statistically significant funnel signal (p=${statResult.pValue}, Z=${statResult.zScore}, control=${statResult.conversionRates.controlRate}%, variant=${statResult.conversionRates.variantRate}%).

Target Route: ${target.targetRoute}
Target Component: ${target.targetComponent}
Funnel Step: ${target.stepName}
Category: ${target.category}
Current Copy: "${target.currentCopySnippet}"

Synthesise three brief fields:
1. "frictionProsecutorPerspective": 1-2 sentences diagnosing UX friction or cognitive load.
2. "trustDefensePerspective": 1-2 sentences diagnosing privacy, employer-notification fear, or fee anxiety.
3. "synthesizedInsight": 1-2 sentences combining both perspectives into an actionable hypothesis.
4. "proposedReplacement": concise, plain UK English copy replacement (under 140 chars).

MANDATORY COMPLIANCE RULES:
- Use UK English ("solicitor", "redundancy", "employment tribunal").
- Zero em dashes (use hyphens or commas).
- Never promise "free legal advice" or claim employers must pay fees; state employers standardly provide a capped contribution upon completion under Section 203(3) ERA 1996.
- Never fabricate user counts, percentages, or outcomes.
- Stay descriptive, never prescriptive ("you should demand" is forbidden).

Respond strictly in JSON matching:
{
  "frictionProsecutorPerspective": string,
  "trustDefensePerspective": string,
  "synthesizedInsight": string,
  "proposedReplacement": string
}`;

        const aiRes = await callAI({
          tier: 'fast',
          messages: [{ role: 'user', content: prompt }],
          jsonMode: true,
        });

        if (aiRes.structuredData && typeof aiRes.structuredData === 'object') {
          const d = aiRes.structuredData as Record<string, unknown>;
          if (typeof d.frictionProsecutorPerspective === 'string' && d.frictionProsecutorPerspective.trim()) {
            prosecutorArgument = sanitizeCroCopy(d.frictionProsecutorPerspective);
          }
          if (typeof d.trustDefensePerspective === 'string' && d.trustDefensePerspective.trim()) {
            defenseArgument = sanitizeCroCopy(d.trustDefensePerspective);
          }
          if (typeof d.synthesizedInsight === 'string' && d.synthesizedInsight.trim()) {
            synthesizedInsight = sanitizeCroCopy(d.synthesizedInsight);
          }
          if (typeof d.proposedReplacement === 'string' && d.proposedReplacement.trim()) {
            proposedReplacement = sanitizeCroCopy(d.proposedReplacement);
          }
        }
      } catch (err) {
        console.warn('[AdversarialCroAgent] LLM synthesis fallback to deterministic template:', err);
      }
    }

    // 4. Deterministic Regulatory Guardrail Pipeline (re-checks LLM output and reverts to fallback if needed)
    let sraCheck = auditRegulatoryAndAdversarialTraps(proposedReplacement);
    let capCheck = auditClaimsAndSubstantiation(proposedReplacement);

    if (sraCheck.violations.length > 0 || capCheck.violations.length > 0) {
      console.warn('[AdversarialCroAgent] LLM output failed compliance guard, checking deterministic fallback:', {
        sraViolations: sraCheck.violations,
        capViolations: capCheck.violations,
      });
      proposedReplacement = fallbackReplacement;
      sraCheck = auditRegulatoryAndAdversarialTraps(proposedReplacement);
      capCheck = auditClaimsAndSubstantiation(proposedReplacement);
    }

    const sraCompliant = sraCheck.violations.length === 0;
    const capCodeCompliant = capCheck.violations.length === 0;

    if (!sraCompliant || !capCodeCompliant) {
      console.warn('[AdversarialCroAgent] Proposed copy intercepted by regulatory guards:', {
        sraViolations: sraCheck.violations,
        capViolations: capCheck.violations,
      });
      return null;
    }

    // 5. Construct Final Staged Package
    const cipId = `CIP-${new Date().getFullYear()}-${Date.now().toString(36).toUpperCase()}`;

    return {
      id: cipId,
      targetRoute: target.targetRoute,
      targetComponent: target.targetComponent,
      category: target.category,
      metrics: {
        baselineConversionRate: statResult.conversionRates.controlRate,
        observedDropOffPct: Math.abs(statResult.conversionRates.relativeUpliftPct),
        sampleSize: target.controlTotal + target.variantTotal,
        pValue: statResult.pValue,
        zScore: statResult.zScore,
        estimatedRecoverableLeads: Math.max(1, Math.round((target.controlTotal * Math.abs(statResult.conversionRates.absoluteDiff)) / 100)),
      },
      adversarialAnalysis: {
        frictionProsecutorPerspective: prosecutorArgument,
        trustDefensePerspective: defenseArgument,
        synthesizedInsight,
      },
      proposedDiff: {
        currentTextOrCta: target.currentCopySnippet,
        proposedReplacement,
        placement,
      },
      regulatorySignoff: {
        sraCompliant,
        capCodeCompliant,
        statutoryBasis: 'Section 203(3) Employment Rights Act 1996 & ACAS Code 4',
      },
      status: 'STAGED',
      stagedAt: new Date().toISOString(),
    };
  }
}
