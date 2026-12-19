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
| **Tribunal time limits 3 → 6 months** | In force | 1 Oct 2026 | Cases whose **relevant date** is on or after 1 Oct 2026. Earlier relevant dates keep 3 months (SI 2026/954 reg 4(1)). Relevant date: unfair dismissal = effective date of termination; protective award = date the last dismissal took effect; unlawful deductions = date of the payment (or last in a series); discrimination and detriment = date of the act (or last in a series). Extent E+W+S | ERA 2025 s.152 & Sch 12; **SI 2026/954** reg 3–4. Verified wording: ERA 1996 s.111(2) "six months"; EqA 2010 s.123(1)(a) "6 months"; ERA s.23(2) and s.48(3) "six months"; TULRCA s.189(5) "six months" | 2026-12-18 |
| **Unfair dismissal qualifying period 2 years → 6 months** (ERA 1996 s.108) | In force from 1 Jan 2027 | 1 Jan 2027 | Where the **effective date of termination** is on or after 1 Jan 2027, even if dismissed earlier (SI 2026/559 reg 4(1)). Earlier EDTs keep 2 years. Statutory redundancy (s.155) still needs 2 years. Extent E+W+S; NI not covered and not verified | ERA 2025 s.25(2); **SI 2026/559** regs 3–4 (made 26 May 2026) | 2026-12-19 |
| **Compensatory award cap removed** (ERA 1996 s.124 omitted) | In force from 1 Jan 2027 | 1 Jan 2027 | Same EDT test. Earlier EDTs keep the lower of £123,543 or 52 weeks' pay. Basic award (s.119) unchanged. Extent E+W+S | ERA 2025 s.25(3); **SI 2026/559** regs 3–4. Automated check: `lib/legal/legislative-currency-rules.ts` | 2026-12-19 |
| **Northern Ireland: unfair dismissal unchanged by ERA 2025** | In force (NI law) | n/a | ERA 2025 s.25 does not extend to NI. NI qualifying period stays **1 year** (ERO (NI) 1996 art 140, "not less than one year"); compensatory award capped at **£123,785** from 6 Apr 2026, flat, no 52-week alternative (art 158(1)). Write GB 2027 statements as "in Great Britain" | legislation.gov.uk art 140 and art 158 (current text); Department for the Economy uprating announcement. Constants: `UNFAIR_DISMISSAL_QUALIFYING_MONTHS_NI`, `COMPENSATORY_AWARD_LIMIT_NI_2026_27` | 2026-12-19 |
| ACAS early conciliation clock-stop and extension (ERA 1996 s.207B) | Unchanged | n/a | Still pauses the clock from Day A to Day B, with at least 1 month after Day B. TULRCA s.292A and EqA s.140B are the equivalents (not re-checked) | legislation.gov.uk s.207B (no 2026 amendment) | 2026-12-18 |

> **Writing rule for time limits:** never state "3 months minus 1 day" as the current rule. Write: "6 months less 1 day from [the relevant date], where it falls on or after 1 October 2026 (3 months less 1 day if it was earlier), plus any extension from ACAS early conciliation". Northern Ireland has separate legislation and has not been checked here.

> **Code:** compute limitation dates only with `getTribunalTimeLimitMonths` and `calculateTribunalDeadline` (`lib/statutory-rates.ts`). Lead triage (`lib/leads/triage-contract.ts`) and the ACAS timeline calculator use them. **Month-end dates are unverified:** where the matching date does not exist (31 Aug + 3 months), the helper takes the month's last day and still subtracts 1 day (29 Nov), the earlier and cautious reading. Do not present month-end examples as settled law.

## How to use this ledger

- **Before writing or approving a statutory claim**, find its row. If there's no row or it's out of date, verify it at legislation.gov.uk and add or refresh the row *in the same change*.
- **When a row changes**, update together: `lib/statutory-rates.ts` constants, `scripts/evals/eval-runner.mjs`, the `LEGISLATIVE_CURRENCY` rules in `scripts/audit/scan-legal-disclaimers.ts`, the `PROHIBITED_LEGAL_PHRASES` list in `lib/agentic-engine/agents/legal-compliance-auditor-agent.ts`, and every page that states the figure. An outdated guardrail is a defect, not a safety net.
