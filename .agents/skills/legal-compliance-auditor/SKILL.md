---
name: legal-compliance-auditor
description: >-
  UK employment law, SRA Rule 5.1, FCA Claims Management & Consumer Duty, CMA
  DMCC Act 2024, and Section 203 ERA 1996 compliance auditor. Audits legal
  claims, the 6 Adversarial Legal Traps and legislative currency (Employment
  Rights Act 2025 commencement). Do NOT use for HMRC PENP/NIC tax
  math (use tax-compliance-auditor) or calculator BVA tests (use calculator-auditor).
---

# Legal, SRA, FCA & CMA Compliance Auditor Skill

Enforces primary UK statutes, SRA Standards and Regulations, FCA Claims Management / Consumer Duty rules, and CMA consumer protection across **SettlementCheck.co.uk**.

For full trap criteria, case law, and contrast matrix, read:
- [The 6 Adversarial Legal Traps & Master Contrast Matrix](./references/traps-and-contrast-matrix.md)
- [UK Employment Law Statutes & Regulatory Reference Guide](./references/uk-employment-statutes.md)
- [Primary Legal Authorities & Statutory References](./references/primary-statutes-and-vento.md)
- [Commencement Ledger: Employment Rights Act 2025 & 2026 Changes](./references/commencement-ledger.md) (**read first for any statutory figure or date**)

## 1. Core Regulatory Boundaries

- **SRA (LSA 2007 s.12 & Rule 5.1)**: SettlementCheck is an informational calculator and introducer, not a law firm. Never conduct reserved legal activities or direct litigation tactics. Every sentence must be strictly **descriptive** (explaining statutes and questions for a solicitor), never **prescriptive** (never instructing what to sign, reject, or demand).
- **FCA (FSMA 2000 RAO arts. 89G–89M & PRIN 2A)**: Confine outputs to objective statutory arithmetic and signposting to SRA-regulated solicitors. Never declare an offer *"fair"* or *"unfair"*, or promise to *"recover what you are owed"*.
- **CMA (DMCC Act 2024) & ASA CAP Code**: Never claim advice is *"100% free"* or that employers are *"legally required"* to pay fees. Disclose capped employer contributions (typically £350–£500+ +VAT) contingent on completion, plus potential liability for abortive/excess fees. Zero false urgency or fabricated averages.

## 2. 6 Traps Quick Gate

1. **Deadlines (*Routledge v Grant* / *Hyde v Wrench*)**: ACAS 10 calendar days is guidance, not a binding statutory right.
2. **s.111A Scope**: Ordinary unfair dismissal only; excludes discrimination, whistleblowing, breach of contract, improper behaviour.
3. **Privilege (*Rush & Tompkins*)**: Never output direct-to-HR counter-offer templates; use *"Intake Agenda for Your Instructed Solicitor"* + Privilege Notice.
4. **Baseline Qualification (s.141 / *Boston Deep Sea Fishing*)**: Label baselines *"Subject to Eligibility"* (redundancy/notice can be forfeited).
5. **Fee Contribution (s.203(3) & DMCC)**: Commercial norm upon completion, not a statutory employer payment obligation.
6. **Legislative Currency (Commencement Drift)**: Law changes between when a page is written and when it is read. Check every statutory figure, date and tense against the [Commencement Ledger](./references/commencement-ledger.md) and legislation.gov.uk revised text. Never describe a commenced measure as "proposed", "planned" or "not yet in force", or a future one as current. State superseded figures only with their transitional date ("90 days for dismissals before 6 April 2026").

## 3. 2026/27 Statutory Rates Summary

- **Weekly Pay Cap**: **£751** (GB, ERA 1996 s.227) / **£783** (NI, ER(NI)O 1996), effective 6 April 2026.
- **Unfair Dismissal Compensatory Cap**: **£123,543** or 52 weeks' gross pay (whichever is lower).
- **Max Statutory Redundancy**: **£22,530** (GB) / **£23,490** (NI).
- **Tax-Free Termination Exemption**: **£30,000** (ITEPA 2003 s.403).
- **Protective Award Maximum**: **180 days' gross pay** for GB dismissals taking effect on or after 6 April 2026 (TULRCA 1992 s.189(4); ERA 2025 s.30; SI 2026/323). **90 days** for earlier dismissals and in NI. Insolvency Service payout max **8 weeks at £751** (ERA 1996 ss.184, 186).
- **s.203(3) Validity**: 6 statutory conditions (in writing, particular complaints, independent adviser, indemnity insurance, adviser identified, conditions statement).

## 4. Watertight Audit Procedure

Run this on every page, component or generated content block that states law. The checks are in priority order:

1. **Inventory every statutory claim.** List each figure, cap, date, time limit, threshold, Act name and tense ("will", "is", "was") on the page, including meta tags, JSON-LD, FAQ arrays (often duplicated in the schema), tables, badges and embedded calculators.
2. **Trace each claim to its source.** Numbers must come from a `lib/statutory-rates.ts` constant or a cited legislation.gov.uk section. Any claim with no traceable source fails.
3. **Check currency (Trap 6).** Look up each claim in the Commencement Ledger. If its row is missing or more than 90 days old, verify on legislation.gov.uk (the "Changes to legislation" banner, `F` annotations, extent markers) and update the ledger in the same change.
4. **Check scope and extent.** GB vs NI (`E+W+S` vs `N.I.` extent), who the rule applies to (for example "dismissals taking effect on or after"), and eligibility conditions (Trap 4).
5. **Flag unsettled law.** Where commentators disagree or the statute is ambiguous, the copy must say so ("the law is unclear", "one view is") and point to a solicitor. Never pick one view silently.
6. **Check consistency across the site.** `grep -rn` the old figure across `app/`, `components/` and `lib/`. Don't exclude lines just because they also contain an unrelated use of the number. The same fact usually appears in the guide, the calculator, nav/footer labels, the sitemap page, meta descriptions, badges and the schema. Fixing one copy and leaving the others is a failed audit.
7. **Check that the guardrails agree with the law.** `PROHIBITED_LEGAL_PHRASES`, the evals and the scanner rules must not ban the current correct figure. If they do, fix the guardrail first.
8. **Recompute worked examples** with `lib/calculations.ts` (for example 180 days × £1,000 / 7 = £25,714). Never hand-estimate.
9. **Run the SRA/FCA/CMA traps** (section 2) and the Master Contrast Matrix.

## 5. Deterministic CLI Verification

```bash
npm run audit:legal   # includes LEGISLATIVE_CURRENCY rules (Trap 6)
npm run audit:copy
npm run test:evals    # statutory invariants incl. the protective award 180-day regime
npm run verify
```

The scanners only catch known stale phrases. They cannot tell you the law changed. Step 3 (the currency check) is the step that does.
