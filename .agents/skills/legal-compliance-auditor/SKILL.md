---
name: legal-compliance-auditor
description: >-
  UK employment law, SRA Rule 5.1, FCA Claims Management & Consumer Duty, CMA
  DMCC Act 2024, and Section 203 ERA 1996 compliance auditor. Audits legal
  claims and the 5 Adversarial Legal Traps. Do NOT use for HMRC PENP/NIC tax
  math (use tax-compliance-auditor) or calculator BVA tests (use calculator-auditor).
---

# Legal, SRA, FCA & CMA Compliance Auditor Skill

Enforces primary UK statutes, SRA Standards and Regulations, FCA Claims Management / Consumer Duty rules, and CMA consumer protection across **SettlementCheck.co.uk**.

For full trap criteria, case law, and contrast matrix, read:
- [The 5 Adversarial Legal Traps & Master Contrast Matrix](./references/traps-and-contrast-matrix.md)
- [UK Employment Law Statutes & Regulatory Reference Guide](./references/uk-employment-statutes.md)
- [Primary Legal Authorities & Statutory References](./references/primary-statutes-and-vento.md)

## 1. Core Regulatory Boundaries

- **SRA (LSA 2007 s.12 & Rule 5.1)**: SettlementCheck is an informational calculator and introducer, not a law firm. Never conduct reserved legal activities or direct litigation tactics. Every sentence must be strictly **descriptive** (explaining statutes and questions for a solicitor), never **prescriptive** (never instructing what to sign, reject, or demand).
- **FCA (FSMA 2000 RAO arts. 89G–89M & PRIN 2A)**: Confine outputs to objective statutory arithmetic and signposting to SRA-regulated solicitors. Never declare an offer *"fair"* or *"unfair"*, or promise to *"recover what you are owed"*.
- **CMA (DMCC Act 2024) & ASA CAP Code**: Never claim advice is *"100% free"* or that employers are *"legally required"* to pay fees. Disclose capped employer contributions (typically £350–£500+ +VAT) contingent on completion, plus potential liability for abortive/excess fees. Zero false urgency or fabricated averages.

## 2. 5 Traps Quick Gate

1. **Deadlines (*Routledge v Grant* / *Hyde v Wrench*)**: ACAS 10 calendar days is guidance, not a binding statutory right.
2. **s.111A Scope**: Ordinary unfair dismissal only; excludes discrimination, whistleblowing, breach of contract, improper behaviour.
3. **Privilege (*Rush & Tompkins*)**: Never output direct-to-HR counter-offer templates; use *"Intake Agenda for Your Instructed Solicitor"* + Privilege Notice.
4. **Baseline Qualification (s.141 / *Boston Deep Sea Fishing*)**: Label baselines *"Subject to Eligibility"* (redundancy/notice can be forfeited).
5. **Fee Contribution (s.203(3) & DMCC)**: Commercial norm upon completion, not a statutory employer payment obligation.

## 3. 2026/27 Statutory Rates Summary

- **Weekly Pay Cap**: **£751** (GB, ERA 1996 s.227) / **£783** (NI, ER(NI)O 1996), effective 6 April 2026.
- **Unfair Dismissal Compensatory Cap**: **£123,543** or 52 weeks' gross pay (whichever is lower).
- **Max Statutory Redundancy**: **£22,530** (GB) / **£23,490** (NI).
- **Tax-Free Termination Exemption**: **£30,000** (ITEPA 2003 s.403).
- **s.203(3) Validity**: 6 statutory conditions (in writing, particular complaints, independent adviser, indemnity insurance, adviser identified, conditions statement).

## 4. Deterministic CLI Verification

```bash
npm run audit:legal
npm run audit:copy
npm run verify
```
