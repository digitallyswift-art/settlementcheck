/**
 * Legislative currency rules (Trap 6): Employment Rights Act 2025 measures that have
 * commenced, and superseded figures that must carry their transitional date.
 *
 * Single source shared by the site scanner (scripts/audit/scan-legal-disclaimers.ts)
 * and the runtime LegalComplianceAuditorAgent, so the two cannot drift apart.
 * Facts and sources: .agents/skills/legal-compliance-auditor/references/commencement-ledger.md
 *
 * `unlessLine` is tested against the same line (scanner) or the same text block (agent):
 * a match is skipped when the qualifier (date or jurisdiction) appears alongside it.
 */

export interface LegislativeCurrencyRule {
  phrase: string;
  regulator: 'LEGISLATIVE_CURRENCY';
  regex: RegExp;
  unlessLine?: RegExp;
  severity: 'P0' | 'P1';
  issue: string;
}

export const LEGISLATIVE_CURRENCY_RULES: LegislativeCurrencyRule[] = [
  {
    phrase: 'Employment Rights Bill 2024-25',
    regulator: 'LEGISLATIVE_CURRENCY',
    regex: /\bEmployment Rights Bill(?:\s+2024-25)?\b/i,
    unlessLine: /\b(formerly|became|bill stages|was the)\b/i,
    severity: 'P1',
    issue: 'Trap 6: the Bill received Royal Assent as the Employment Rights Act 2025 (18 Dec 2025). Cite the Act; mention the Bill only historically ("formerly the Employment Rights Bill").',
  },
  {
    phrase: 'protective award 90-day maximum without transitional date',
    regulator: 'LEGISLATIVE_CURRENCY',
    regex: /(maximum protective award (?:is|of)\s+90[ -]days?|protective award[^.]{0,80}\b(?:up to|maximum(?: of)?|max|capped at)\s+90[ -]days?|\b(?:up to|maximum(?: of)?|capped at)\s+90[ -]days?[^.]{0,30}(?:gross )?pay[^.]{0,60}(?:consult|protective)|protective award 90-day)/i,
    unlessLine: /(6 April 2026|Northern Ireland|\bNI\b)/i,
    severity: 'P0',
    issue: 'Trap 6: since 6 April 2026 the GB maximum is 180 days (TULRCA s.189(4); SI 2026/323). 90 days applies only to dismissals taking effect before 6 April 2026 or in NI, and must say so on the same line.',
  },
  {
    phrase: '90 days gross pay without transitional date',
    regulator: 'LEGISLATIVE_CURRENCY',
    regex: /\b(?:up to\s+)?90 days(?:'|&apos;)?\s+(?:of\s+)?gross\b/i,
    unlessLine: /(6 April 2026|Northern Ireland|\bNI\b)/i,
    severity: 'P0',
    issue: 'Trap 6: "90 days gross pay" is the pre-6 April 2026 protective award maximum. State 180 days, or qualify 90 days with its date or NI on the same line.',
  },
  {
    phrase: 'Fair Work Agency described as not yet launched',
    regulator: 'LEGISLATIVE_CURRENCY',
    regex: /(Fair Work Agency|\bFWA\b)[^.]{0,120}\b(not yet operational|will launch|once the FWA launches|planned (?:UK )?(?:enforcement )?body|no launch date)/i,
    severity: 'P0',
    issue: 'Trap 6: the Fair Work Agency launched on 7 April 2026.',
  },
  {
    phrase: '3-month tribunal time limit without transitional date',
    regulator: 'LEGISLATIVE_CURRENCY',
    regex: /\b(?:3|three)[ -]months?(?:[ -](?:less|minus)[ -](?:1|one)[ -]day|\s*-\s*1 day|[ -](?:tribunal|limitation|time[ -]limit|deadline|clock|window|rule))/i,
    unlessLine: /(1 Oct(?:ober)? 2026|before 1 Oct)/i,
    severity: 'P0',
    issue: 'Trap 6: since 1 October 2026 the primary tribunal time limit is 6 months less 1 day (ERA 2025 Sch 12; S.I. 2026/954). 3 months applies only where the relevant date was before 1 October 2026, and must say so on the same line.',
  },
];

/** Returns the rules the text breaks, honouring each rule's qualifier. */
export function findLegislativeCurrencyIssues(text: string): LegislativeCurrencyRule[] {
  return LEGISLATIVE_CURRENCY_RULES.filter(
    (rule) => rule.regex.test(text) && !(rule.unlessLine && rule.unlessLine.test(text)),
  );
}
