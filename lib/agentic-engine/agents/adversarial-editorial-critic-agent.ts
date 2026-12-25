/**
 * Graph 2 — AI Agent #3: Adversarial Editorial & Legal Critic Agent
 *
 * Reviews a `GuideDraftDocument` against:
 * 1. Deterministic `AntiAiQualityGuard.auditLongFormGuideDraft()` findings
 * 2. Karpathy living `.md` memory (`program.md`, `legal-and-compliance-lessons.md`, `editorial-playbook.md`)
 * 3. UK Employment Law & SRA/CMA compliance boundaries
 *
 * Returns `APPROVE`, `PATCH_FIELDS` (surgical field-level fix list), or `REJECT_TOPIC`.
 */

import { extractJsonFromAiContent } from '@/lib/ai/extract-json';
import { callAI } from '@/lib/ai/gateway';
import { AntiAiQualityGuard } from '../guardrails/anti-ai-quality-guard';
import {
  Graph2MemoryService,
  type Graph2MemorySnapshot,
} from '../services/graph2-memory-service';
import type {
  EditorialCriticVerdict,
  GuideDraftDocument,
  GuidePatchInstruction,
  LongFormGuideAuditResult,
} from '../types';

export interface EditorialCriticInput {
  draft: GuideDraftDocument;
  deterministicAudit?: LongFormGuideAuditResult;
  memory?: Graph2MemorySnapshot;
}

export class AdversarialEditorialCriticAgent {
  /**
   * Runs adversarial legal, factual, and editorial critique on a Graph 2 guide draft.
   * Deterministic CRITICAL violations always force at least `PATCH_FIELDS` even if the LLM approves.
   */
  public static async reviewDraft(input: EditorialCriticInput): Promise<EditorialCriticVerdict> {
    const audit = input.deterministicAudit ?? AntiAiQualityGuard.auditLongFormGuideDraft(input.draft);
    const memory = input.memory ?? Graph2MemoryService.loadMemory();
    const topicKeywords = (input.draft.primaryQuery || input.draft.slug)
      .split(/[\s-]+/)
      .filter((w) => w.length >= 3);
    const memoryPrompt = Graph2MemoryService.formatPromptContext(memory, 'critic', {
      mode: 'filtered',
      topicKeywords,
    });

    const criticalViolations = audit.violations.filter((v) => v.severity === 'CRITICAL');

    const staticSystemPrompt = `You are the Adversarial UK Employment Law & Editorial Critic for SettlementCheck.co.uk.
Your job is to catch subtle legal traps, SRA/CMA compliance issues, thin/generic writing, or statutory errors BEFORE a human PR review is opened.

CHECK THESE 5 ADVERSARIAL TRAPS:
1. Tax/PENP Trap: Never claim notice pay or PILON is tax-free under the £30,000 exemption (s.402D ITEPA 2003 taxes PENP).
2. Legal Fee Trap: Never claim employers are legally required to pay solicitor fees (s.203(3) ERA 1996 mandates advice, not employer funding).
3. Tribunal Deadline Trap: Never imply settlement negotiations pause the Employment Tribunal time limit (6 months less 1 day from a relevant date on or after 1 October 2026, 3 months less 1 day if earlier; only ACAS Early Conciliation pauses it). Flag any copy stating a flat 3-month limit without that date qualifier.
4. Section 111A Scope Trap: Never claim s.111A covers discrimination, whistleblowing, or automatically unfair dismissal.
5. Zero-Fabrication Trap (EBIAP): Reject any invented percentage, survey, or guaranteed payout claim.

CHECK THESE 4 EDITORIAL DEPTH & UX GATES:
6. Substance & Word Count: Flag thin or generic guides (< 900 words or < 4 sections) that lack concrete April 2026 UK worked £ examples and practical employee checks.
7. Inline Contextual Links: Require at least 3 natural Markdown links \`[anchor text](/route/)\` woven into body paragraphs (never raw bare paths).
8. No Filler Callouts: Flag lazy callout boxes that merely say "Refer to the Employment Rights Act 1996, Section X..." without a worked £ example or practical trap (the bottom Sources box already links to legislation.gov.uk).
9. Intent-Aligned Calculator Copy: Ensure \`calculatorCopy\` (if set) matches the page intent (e.g. statutory redundancy pay on a redundancy guide rather than generic settlement offer wording).

Return ONLY valid JSON:
{
  "decision": "APPROVE" | "PATCH_FIELDS" | "REJECT_TOPIC",
  "overallScore": 0-100,
  "rationale": "concise 1-2 sentence verdict",
  "patchInstructions": [{ "fieldPath": "e.g. sections[1].paragraphs[0]", "issue": "string", "fixInstruction": "string" }],
  "legalRiskNotes": ["optional short legal review notes for the human PR reviewer"]
}`;

    const userPrompt = `DETERMINISTIC_AUDIT_RESULT:
${JSON.stringify(audit, null, 2)}

GUIDE_DRAFT_JSON:
${JSON.stringify(input.draft, null, 2)}

Critique this draft. If deterministic CRITICAL violations exist, you MUST return PATCH_FIELDS or REJECT_TOPIC.`;

    const fallbackVerdict: EditorialCriticVerdict = {
      decision: audit.passed ? 'APPROVE' : 'PATCH_FIELDS',
      overallScore: audit.authenticityScore,
      rationale: audit.passed
        ? `Passed deterministic UK statutory & editorial audit (${audit.wordCount} words, authenticity ${audit.authenticityScore}/100).`
        : `Flagged ${criticalViolations.length} critical and ${audit.violations.length - criticalViolations.length} warning issue(s) for targeted field patching.`,
      patchInstructions: audit.patchInstructions,
      legalRiskNotes: [
        'Confirm statutory citations (ERA 1996 / ITEPA 2003) and April 2026 caps during human PR review.',
      ],
      providerUsed: 'deterministic_fallback',
    };

    try {
      const response = await callAI({
        tier: 'reasoning',
        staticSystemPrompt,
        dynamicSystemContext: memoryPrompt,
        messages: [{ role: 'user', content: userPrompt }],
        temperature: 0.1,
        jsonMode: true,
      });

      if (response.provider === 'mock' || !response.content) {
        return { ...fallbackVerdict, providerUsed: response.provider || 'mock' };
      }

      const parsed = extractJsonFromAiContent(response.content) as Partial<EditorialCriticVerdict>;
      const mergedPatches: GuidePatchInstruction[] = [
        ...audit.patchInstructions,
        ...(Array.isArray(parsed.patchInstructions) ? parsed.patchInstructions : []),
      ];

      // Deterministic safety floor: never allow APPROVE when CRITICAL deterministic violations remain
      let decision: EditorialCriticVerdict['decision'] = parsed.decision || fallbackVerdict.decision;
      if (criticalViolations.length > 0 && decision === 'APPROVE') {
        decision = 'PATCH_FIELDS';
      }

      return {
        decision,
        overallScore:
          typeof parsed.overallScore === 'number'
            ? Math.max(0, Math.min(100, parsed.overallScore))
            : fallbackVerdict.overallScore,
        rationale: parsed.rationale || fallbackVerdict.rationale,
        patchInstructions: mergedPatches,
        legalRiskNotes:
          Array.isArray(parsed.legalRiskNotes) && parsed.legalRiskNotes.length > 0
            ? parsed.legalRiskNotes
            : fallbackVerdict.legalRiskNotes,
        providerUsed: response.provider,
      };
    } catch (err) {
      console.warn('[AdversarialEditorialCriticAgent] Falling back to deterministic audit:', err);
      return fallbackVerdict;
    }
  }
}
