# Graph 2 Legal & Compliance Lessons (`legal-and-compliance-lessons.md`)

> **Memory Type**: Procedural Guardrail Memory (UK Employment Law, Tax, SRA Rule 5.1, FCA Consumer Duty, ASA CAP Code).
> **Governance**: Updated via Auto-Digest PR from Loop 1 (Deterministic Gate Telemetry) and Loop 2 (Human Legal Edits).
> **Token Budget**: <= 1,200 tokens.

## Permanent Statutory & Regulatory Guardrails
1. **Section 203(3) ERA 1996 (Independent Legal Advice)**:
   - A settlement agreement is only legally binding if the employee receives advice from a relevant independent adviser (e.g., SRA-regulated solicitor) with insurance in force.
   - Employers *customarily* offer a capped contribution (typically £350–£500+ VAT) payable on completion, but there is **no statutory duty** on an employer to pay legal fees. Never state "free solicitor" without this qualification.
2. **Section 111A ERA 1996 vs. Without Prejudice**:
   - s.111A protects pre-termination negotiations **only** for ordinary unfair dismissal claims, and protection is lost under s.111A(4) if there is "improper behaviour" (e.g., undue pressure, giving less than the ACAS 10-calendar-day minimum consideration period).
   - s.111A does **not** shield automatically unfair dismissal (e.g., whistleblowing s.103A, maternity), breach of contract, or Equality Act 2010 discrimination claims.
3. **Taxation (ITEPA 2003 s.402D & s.403)**:
   - Contractual notice pay / PILON (and Post-Employment Notice Pay under s.402D) is **always taxable** as earnings (Income Tax + Class 1 NICs).
   - Genuine non-contractual termination compensation (aggregated with statutory redundancy pay) is tax-free up to **£30,000** under s.403 ITEPA 2003. Amounts above £30,000 attract Income Tax and Employer Class 1A NICs (15% from April 2025).
   - Payments for new restrictive covenants are taxable as earnings under **s.225 ITEPA 2003**.
4. **April 2026 Statutory Caps (`lib/statutory-rates.ts`)**:
   - Weekly pay cap (statutory redundancy & basic award): **£751/week** (effective 6 April 2026).
   - Unfair dismissal compensatory award cap: **£123,543** (or 52 weeks' gross pay, whichever is lower).
   - Never hardcode outdated 2024/2025 caps (£700 / £719) unless explicitly contrasting historical years.
5. **General Information Disclaimer & SRA Boundaries**:
   - Every guide provides general UK legal information, **not** formal legal advice. Never tell an employee to "sign" or "reject" a specific offer; advise them to have their SRA-regulated solicitor review the terms.

## Learned Legal Corrections (From Gate Failures & Human Edits)
*(Auto-populated via Auto-Digest PRs.)*
