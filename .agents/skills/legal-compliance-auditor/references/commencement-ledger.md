# Commencement Ledger: Employment Rights Act 2025 & 2026 Changes

The law changes. A figure that was correct when a page was written can be wrong a year later. That happened on this site: the Fair Work Agency page said "not yet operational" eight months after the FWA launched, and the protective award pages kept the 90-day maximum after it doubled. The guardrails made it worse, because they banned the correct figures.

This ledger records what is in force, when it started, and the primary source. **A row is only reliable for 90 days after its "Verified" date.** After that, re-check it at legislation.gov.uk before relying on it.

## Source hierarchy (use the highest available)

1. **legislation.gov.uk revised text**: check the "Changes to legislation" banner, the in-force annotations (`F` notes) and the extent marker (`E+W+S`, `E+W+S+N.I.`).
2. **The commencement SI** (`legislation.gov.uk/uksi/2026/NNN/made`), including any transitional and saving provisions.
3. **GOV.UK guidance and factsheets** (check the "Updated" date).
4. **Acas guidance**: methodology only. Never attribute statements or recommendations to Acas as a body (see the ACAS naming rule).
5. **Law firm commentary**: this is *opinion*. Label it ("one view is...") and never present it as settled law.

## Ledger

| Measure | Status | In force from | Applies to | Primary source | Verified |
|---|---|---|---|---|---|
| Employment Rights Bill → **Employment Rights Act 2025** (c. 36) | Royal Assent | 18 Dec 2025 | n/a | GOV.UK; legislation.gov.uk annotations cite "2025 c. 36" | 2026-12-18 |
| **Fair Work Agency** launched | In force | 7 Apr 2026 | Enforces the minimum wage, employment agency rules, gangmaster licensing and parts of the Modern Slavery Act 2015 | GOV.UK FWA factsheet (updated 25 Nov 2026) | 2026-12-18 |
| FWA takes on holiday pay and SSP enforcement | **Not in force** | No date confirmed | n/a | GOV.UK FWA factsheet | 2026-12-18 |
| National Minimum Wage compliance moves fully to the FWA | **Not in force** | Expected Apr 2027 | n/a | FWA chief executive, published on acas.org.uk (30 Jun 2026) | 2026-12-18 |
| **Protective award maximum 90 → 180 days** (TULRCA s.189(4)) | In force | 6 Apr 2026 | Dismissals **taking effect** on or after 6 Apr 2026; GB only (s.189 extends to E+W+S) | ERA 2025 ss.30(2), 159(3); **SI 2026/323** reg. 3 (with reg. 5) | 2026-12-18 |
| Protective award: exercises straddling 6 Apr 2026 | **Unsettled law** | n/a | Lewis Silkin's view is that the first dismissal's date decides | Lewis Silkin commentary (opinion), 25 Mar 2026 | 2026-12-18 |
| Collective redundancy threshold counted organisation-wide (not per establishment) | **Not in force** | Expected Apr 2027 | n/a | Acas ERA 2025 page (updated 18 Dec 2026) | 2026-12-18 |
| Insolvency Service protective award payout: max 8 weeks at the weekly cap | Unchanged | n/a | GB £751/wk | ERA 1996 ss.184(1)(a), 184(2)(d), 186 (no ERA 2025 change to the 8 weeks) | 2026-12-18 |
| Weekly pay cap £751 (GB) / £783 (NI) | In force | 6 Apr 2026 | n/a | SI 2026/310 (GB); SR 2026/57 (NI) | 2026-12-18 |
| **TULRCA s.189(5) time limits amended** | **UNVERIFIED** | 1 Oct 2026 (per annotation) | Likely the ERA 2025 change from 3 to 6 months | SI 2026/954 (annotation only; text not yet checked) | Pending |

> **Open item:** the s.189(5) row is unverified. Until it is checked, treat every "3 months minus 1 day" claim as suspect, especially on protective award, time limit and ACAS timeline pages, and do not add new ones.

## How to use this ledger

- **Before writing or approving a statutory claim**, find its row. If there's no row or it's out of date, verify it at legislation.gov.uk and add or refresh the row *in the same change*.
- **When a row changes**, update together: `lib/statutory-rates.ts` constants, `scripts/evals/eval-runner.mjs`, the `LEGISLATIVE_CURRENCY` rules in `scripts/audit/scan-legal-disclaimers.ts`, the `PROHIBITED_LEGAL_PHRASES` list in `lib/agentic-engine/agents/legal-compliance-auditor-agent.ts`, and every page that states the figure. An outdated guardrail is a defect, not a safety net.
