# Audit Artifact & Naming Convention Invariants

Last reviewed: 2026-12-19. `scripts/audit/lint-audit-naming.ts` is the source of truth for H1 text, filenames and required metadata. This file describes what the linter enforces, and where it does not.

## 1. Context & Purpose
SettlementCheck's comprehensive audit consists of 10 phases producing 14 structured markdown reports, plus a `README.md` index, in `docs/audit/`. Machine-readable JSON datasets sit in `data/audit/`.

To ensure transparency, human scannability and deterministic sorting across operating systems and file explorers, all files and headings MUST comply with this standard.

---

## 2. Mandatory File Naming Pattern (Two-Digit Zero Padding)

All audit deliverables in `docs/audit/` MUST match:

`phase-<NN><letter>-<descriptive-kebab-case>.md`

- `NN` is always two digits (`01` to `10`), so `phase-10a-...` sorts after `phase-09-...`.
- The letter is optional and lowercase (`01a`, `10b`).

### Canonical Deliverables Register
- `README.md` (Master Table of Contents and Deliverables Index)
- `phase-01a-source-register.md`
- `phase-01b-project-discovery.md`
- `phase-02-website-inventory.md`
- `phase-03-implementation-review.md`
- `phase-04a-legal-compliance-audit.md`
- `phase-04b-tax-compliance-audit.md`
- `phase-05-calculator-audit.md`
- `phase-06-product-gap-analysis.md`
- `phase-07-unsupported-claims-and-privacy.md`
- `phase-08a-seo-aeo-audit.md`
- `phase-08b-conversion-commercial-audit.md`
- `phase-09-forum-demand-matrix.md`
- `phase-10a-prioritised-remediation-backlog.md`
- `phase-10b-executive-summary.md`

**Strict Anti-Patterns (Forbidden):**
- ❌ Single-digit unpadded prefixes (`phase-1-`, `phase-2-`), which make `phase-10` sort before `phase-2`.
- ❌ Ad-hoc non-prefixed filenames (`website-inventory.md`, `tax-audit.md`).
- ❌ Uppercase or snake_case (`Phase_01A.md`, `phase-01A.md`).

---

## 3. Mandatory Document Structure & Headings

**Line 1** must be an H1 that starts with the exact prefix in `lint-audit-naming.ts`, in this form:

`# Phase <NN><letter> — <Title> Report`

If you retitle a report, update that prefix table in the same change. Em dashes are required here and are exempt from the brand em-dash ban (`brand-standards.md` §2.1).

**Preamble** (the linter checks the first three fields; the rest are expected):

```markdown
**Project:** SettlementCheck (settlementcheck.co.uk)  
**Audit Phase:** Phase <NN><letter> (<Phase Title>)  
**Specialist Auditor:** <agent-owner, e.g. seo-architect>  
**Date of Audit:** YYYY-MM-DD  
**Auditor Protocol:** Zero-Assumption Protocol & Mandatory Evidence Standard  
**Primary Source Register:** [`docs/audit/phase-01a-source-register.md`](file:///c:/settlementcheck/docs/audit/phase-01a-source-register.md)  
**Machine-Readable Dataset:** [`data/audit/<artifact>.json`](file:///c:/settlementcheck/data/audit/<artifact>.json)  
```

- **Linter-required**: `Project`, `Audit Phase`, `Date of Audit`.
- **Recommended**: `Specialist Auditor`, `Auditor Protocol`, `Primary Source Register`, `Machine-Readable Dataset`.

---

## 4. Deterministic Verification Gate (Scoped to `docs/audit/` Changes)

Only when creating, renaming or editing audit deliverables in `docs/audit/`, run:

```bash
npm run lint:audit
```

The linter checks:
1. Canonical filename match.
2. Line 1 H1 prefix match.
3. Required metadata (`Project`, `Audit Phase`, `Date of Audit`).
4. No dead local links. It checks `file:///c:/settlementcheck/docs/audit/...` links only.
