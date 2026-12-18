/**
 * Deterministic Verified UK Statute, HMRC EIM & ACAS Citation Registry
 *
 * Eliminates LLM URL hallucination for Graph 2 research briefs and drafts.
 * Every URL here is a canonical, stable UK official source:
 * - legislation.gov.uk (Acts & Statutory Instruments)
 * - gov.uk/hmrc-internal-manuals/employment-income-manual (HMRC EIM)
 * - acas.org.uk (ACAS Code of Practice & official guidance)
 */

export type CitationAuthority = 'LEGISLATION' | 'HMRC_EIM' | 'ACAS';

export interface VerifiedStatutoryCitation {
  id: string;
  authority: CitationAuthority;
  statute: string;
  url: string;
  relevance: string;
  topicKeywords: string[];
  alwaysRelevant?: boolean;
}

export const VERIFIED_UK_CITATIONS: VerifiedStatutoryCitation[] = [
  // ── Core Employment Rights Act 1996 ────────────────────────────────────────
  {
    id: 'era-1996-s203',
    authority: 'LEGISLATION',
    statute: 'Employment Rights Act 1996, Section 203',
    url: 'https://www.legislation.gov.uk/ukpga/1996/18/section/203',
    relevance: 'Statutory conditions for a binding UK settlement agreement, including mandatory independent legal advice under s.203(3).',
    topicKeywords: ['settlement', 'solicitor', 'adviser', 'independent', 'fee', 'binding', 'valid'],
    alwaysRelevant: true,
  },
  {
    id: 'era-1996-s111a',
    authority: 'LEGISLATION',
    statute: 'Employment Rights Act 1996, Section 111A',
    url: 'https://www.legislation.gov.uk/ukpga/1996/18/section/111A',
    relevance: 'Confidentiality of pre-termination negotiations (protected conversations) for ordinary unfair dismissal only; excludes discrimination, whistleblowing, and improper behaviour.',
    topicKeywords: ['protected', 'without prejudice', 'negotiate', 'pip', 'performance', 'pressure', 'withdraw', 'confidential'],
    alwaysRelevant: true,
  },
  {
    id: 'era-1996-s86',
    authority: 'LEGISLATION',
    statute: 'Employment Rights Act 1996, Section 86',
    url: 'https://www.legislation.gov.uk/ukpga/1996/18/section/86',
    relevance: 'Statutory minimum notice periods (1 week per complete year of service up to 12 weeks).',
    topicKeywords: ['notice', 'pilon', 'garden leave', 'penp', 'dismissal', 'resign'],
  },
  {
    id: 'era-1996-s98',
    authority: 'LEGISLATION',
    statute: 'Employment Rights Act 1996, Section 98',
    url: 'https://www.legislation.gov.uk/ukpga/1996/18/section/98',
    relevance: 'Fair reasons for dismissal (capability, conduct, redundancy, statutory restriction, SOSR) and reasonableness test.',
    topicKeywords: ['unfair', 'dismissal', 'pip', 'performance', 'capability', 'grievance', 'disciplinary', 'misconduct', 'sick'],
  },
  {
    id: 'era-1996-s162',
    authority: 'LEGISLATION',
    statute: 'Employment Rights Act 1996, Section 162',
    url: 'https://www.legislation.gov.uk/ukpga/1996/18/section/162',
    relevance: 'Statutory redundancy pay calculation (age multipliers 0.5 / 1.0 / 1.5, 20-year cap, and April 2026 weekly pay cap).',
    topicKeywords: ['redundancy', 'statutory', 'years', 'service', 'basic award', 'cap'],
  },

  // ── Tax: ITEPA 2003 & HMRC Employment Income Manual ───────────────────────
  {
    id: 'itepa-2003-s403',
    authority: 'LEGISLATION',
    statute: 'Income Tax (Earnings and Pensions) Act 2003, Section 403',
    url: 'https://www.legislation.gov.uk/ukpga/2003/1/section/403',
    relevance: 'First £30,000 tax-free exemption for genuine non-contractual termination payments.',
    topicKeywords: ['tax', '30000', '30k', 'ex gratia', 'compensation', 'payout', 'redundancy', 'nic'],
    alwaysRelevant: true,
  },
  {
    id: 'itepa-2003-s402d',
    authority: 'LEGISLATION',
    statute: 'Income Tax (Earnings and Pensions) Act 2003, Section 402D',
    url: 'https://www.legislation.gov.uk/ukpga/2003/1/section/402D',
    relevance: 'Post-Employment Notice Pay (PENP) formula taxing unworked notice as regular earnings under PAYE and NICs.',
    topicKeywords: ['tax', 'penp', 'pilon', 'notice', 'garden leave', 'hmrc', '30000', '30k'],
  },
  {
    id: 'itepa-2003-s406',
    authority: 'LEGISLATION',
    statute: 'Income Tax (Earnings and Pensions) Act 2003, Section 406',
    url: 'https://www.legislation.gov.uk/ukpga/2003/1/section/406',
    relevance: 'Exception for termination payments made on account of injury to, or disability of, an employee.',
    topicKeywords: ['disability', 'sick', 'ill health', 'injury', 'medical', 'tax'],
  },
  {
    id: 'hmrc-eim12800',
    authority: 'HMRC_EIM',
    statute: 'HMRC Employment Income Manual (EIM12800 — Termination Payments)',
    url: 'https://www.gov.uk/hmrc-internal-manuals/employment-income-manual/eim12800',
    relevance: 'Official HMRC guidance on how termination payments and settlement packages are taxed under Chapter 3 Part 6 ITEPA 2003.',
    topicKeywords: ['tax', 'hmrc', '30000', '30k', 'termination', 'payout', 'nic', 'bonus', 'commission'],
  },
  {
    id: 'hmrc-eim13874',
    authority: 'HMRC_EIM',
    statute: 'HMRC Employment Income Manual (EIM13874 — Post-Employment Notice Pay)',
    url: 'https://www.gov.uk/hmrc-internal-manuals/employment-income-manual/eim13874',
    relevance: 'HMRC technical rules and formula for calculating taxable PENP when notice is not worked in full.',
    topicKeywords: ['penp', 'pilon', 'notice', 'garden leave', 'tax', 'hmrc'],
  },

  // ── Equality, Whistleblowing, TUPE ─────────────────────────────────────────
  {
    id: 'equality-act-2010',
    authority: 'LEGISLATION',
    statute: 'Equality Act 2010',
    url: 'https://www.legislation.gov.uk/ukpga/2010/15/contents',
    relevance: 'Protection against workplace discrimination (maternity, disability, age, sex, race) and uncapped compensation including Vento injury to feelings.',
    topicKeywords: ['discrimination', 'maternity', 'pregnancy', 'disability', 'age', 'sex', 'race', 'harassment', 'vento', 'sick'],
  },
  {
    id: 'tupe-2006',
    authority: 'LEGISLATION',
    statute: 'Transfer of Undertakings (Protection of Employment) Regulations 2006',
    url: 'https://www.legislation.gov.uk/uksi/2006/246/contents',
    relevance: 'Employee protections during a business transfer or service provision change, including automatic unfair dismissal rules.',
    topicKeywords: ['tupe', 'transfer', 'merger', 'acquisition', 'takeover'],
  },

  // ── ACAS Official Guidance & Code of Practice ─────────────────────────────
  {
    id: 'acas-code-settlement',
    authority: 'ACAS',
    statute: 'ACAS Code of Practice on Settlement Agreements',
    url: 'https://www.acas.org.uk/acas-code-of-practice-on-settlement-agreements',
    relevance: 'Statutory code recommending a minimum 10 calendar days to consider a formal written settlement offer and defining improper behaviour.',
    topicKeywords: ['10 day', 'deadline', 'time', 'pressure', 'negotiate', 'protected', 'withdraw', 'offer', 'settlement'],
    alwaysRelevant: true,
  },
  {
    id: 'acas-early-conciliation',
    authority: 'ACAS',
    statute: 'ACAS Early Conciliation Guidance',
    url: 'https://www.acas.org.uk/early-conciliation',
    relevance: 'Mandatory pre-tribunal step that pauses the Employment Tribunal limitation clock (6 months less 1 day from a relevant date on or after 1 October 2026, 3 months less 1 day if earlier).',
    topicKeywords: ['tribunal', 'deadline', 'time limit', 'conciliation', 'claim', 'grievance', 'constructive', 'unfair'],
  },
];

/**
 * Deterministically selects the 4–6 most relevant verified UK statutory, HMRC EIM,
 * and ACAS citations for a given query so LLM research briefs never hallucinate URLs.
 */
export function selectVerifiedCitationsForTopic(
  query: string,
  maxCitations = 6
): VerifiedStatutoryCitation[] {
  const lower = query.toLowerCase();

  const scored = VERIFIED_UK_CITATIONS.map((c) => {
    let score = c.alwaysRelevant ? 2 : 0;
    for (const kw of c.topicKeywords) {
      if (lower.includes(kw)) score += 3;
    }
    return { citation: c, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored
    .filter((s) => s.score > 0)
    .slice(0, maxCitations)
    .map((s) => s.citation);
}

/**
 * Formats verified UK citations into a strict prompt block for Graph 2 Research Agent.
 */
export function formatVerifiedCitationsForPrompt(citations: VerifiedStatutoryCitation[]): string {
  const lines = citations.map(
    (c, idx) => `${idx + 1}. [${c.authority}] ${c.statute}\n   URL: ${c.url}\n   Use for: ${c.relevance}`
  );
  return `VERIFIED UK STATUTE, HMRC EIM & ACAS REGISTRY (choose ONLY from these verified URLs or live GOV.UK hits above — NEVER invent URLs):\n${lines.join('\n')}`;
}
