# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary users:** UK employees who have received a settlement agreement or redundancy notice, often under workplace stress, confidentiality pressure, and short employer deadlines, looking to check what their figures mean privately before deciding whether to instruct an independent solicitor.
- **Secondary users:** SRA-regulated UK employment solicitors and law firms applying to join the referral panel via `/for-solicitors/`.

## Product Purpose

SettlementCheck (`https://settlementcheck.co.uk/`) is an independent UK settlement agreement calculator, zero-upload clause checklist, and private solicitor-matching platform. It translates complex UK employment and tax rules into plain-English statutory baselines and take-home estimates with zero upfront email gating, then gives employees the option to match privately with an independent SRA-regulated employment solicitor.

## Positioning

- **Deterministic statutory calculation before registration:** Statutory notice pay, statutory redundancy pay, tax exemption limits, and Post-Employment Notice Pay (PENP) are calculated in pure TypeScript (`lib/calculations.ts`, `lib/statutory-rates.ts`) using active 2026/27 Great Britain and Northern Ireland statutory caps and rendered upfront without requiring an email address or phone number.
- **Zero-upload document briefing:** `/settlement-agreement-review/` helps employees check common clauses and draft a solicitor discussion agenda entirely in the browser without uploading confidential employer PDFs.
- **Strict introducer neutrality:** SettlementCheck is an informational tool and introducer platform, not a law firm. It provides objective calculations and statutory context without giving prescriptive legal advice.

## Operating Context

- **Application architecture:** Next.js 14 App Router web application backed by Supabase for verified lead matching and OTP security.
- **Core conversion funnel:** Landing entry (`/` and 7 specialist scenario calculator pages), 7-step browser calculator (`/calculator/`), personalised statutory and tax breakdown with sticky inline intake (`/results/`), standalone matching (`/get-matched/`), zero-upload agreement checklist (`/settlement-agreement-review/`), and statutory editorial guides (`/guides/*`).
- **Usage environment:** Frequent mobile-first initial visits during urgent workplace exits (often in private), alongside desktop sessions for reviewing breakdowns, editing parameters, and inspecting tax splits.

## Capabilities and Constraints

- **Canonical URLs & routing:** Always non-www `https://settlementcheck.co.uk/` with mandatory trailing slashes (`trailingSlash: true` in Next.js config).
- **Deterministic statutory figures:** All statutory rates live in `lib/statutory-rates.ts` (including 2026/27 weekly pay caps of £751 GB and £783 NI, £123,543 compensatory award limit, £30,000 termination tax exemption, and Ninth Addendum Vento bands). Statutory arithmetic must remain pure functions, never approximated in copy or AI outputs.
- **Regulatory and legal boundaries (SRA Rule 5, FCA Consumer Duty, CMA / DMCC Act 2024, ASA CAP Code, UK GDPR / PECR):**
  - Never give legal advice, tell users what to demand or refuse, or claim legal advice is unconditionally free.
  - Always state clearly that employers standardly provide a capped contribution (typically £350 to £500+ plus VAT) directly to the solicitor upon completion of the agreement, and that extra or abortive work depends on the solicitor's engagement terms.
  - Enforce the five statutory invariants: ACAS Code 4 recommends 10 calendar days but employers can withdraw offers before acceptance (`Routledge v Grant`); Section 111A ERA 1996 confidentiality covers standard unfair dismissal only, excluding discrimination, whistleblowing, and breach of contract; written negotiation summaries are framed as discussion agendas for an instructed solicitor to protect legal privilege; statutory redundancy baselines are subject to qualifying service, absence of gross misconduct, and Section 141 suitable alternative employment rules; and introducer neutrality separates calculations from legal counsel.
- **Terminology and prose rules:** Plain UK English (`solicitor`, `redundancy`, `employment tribunal`, `settlement agreement`, `your employer`). Zero em dashes anywhere in copy or UI, zero UI ellipses, zero double-plus VAT typos, zero banned buzzwords or internal CRO jargon, and strict client-side Consent Mode v2 gating before analytics/marketing tracking.

## Brand Commitments

- **Name and domain:** SettlementCheck (`settlementcheck.co.uk`).
- **Voice:** Calm. Clear. On your side. Quiet British editorial authority tailored to stressed employees needing clarity rather than hype.
- **Binding palette constraints:** Deep navy ink (`#0B1F3A`), warm off-white paper (`#F7F4EE` / `#EFEAE0`), crisp white surfaces (`#FFFFFF`), and terracotta coral (`#D9603B` brand mark, stepped darker for WCAG AA buttons and text). **Never use green.**

## Evidence on Hand

- **Primary statutory sources:** UK Employment Rights Act 1996 (ss. 86, 108, 111A, 141, 162-163, 203(3), 227), Income Tax (Earnings and Pensions) Act 2003 (ss. 402D, 403, 408), Trade Union and Labour Relations (Consolidation) Act 1992 (s. 189), Equality Act 2010 Vento bands, Working Time Regulations 1998 (reg. 14), and ACAS Code of Practice 4.
- **Verified statutory constants:** `lib/statutory-rates.ts` (`STATUTORY_RATES_2026_27`, `VENTO_BANDS_2026_27`).
- **Explicit absences (must never be fabricated):** No invented employee case counts, satisfaction scores, review ratings, testimonials, or unverified market payout averages. Where reassurance is needed, cite verified statutory rights, SRA regulation, or standard fee-contribution mechanics.

## Product Principles

1. **Clarity Before Contact:** Show full statutory minimums, tax splits, and illustrative comparisons upfront before asking for contact details.
2. **Statute Over Spin:** Ground every number and reassurance in verifiable UK legislation and regulatory rules rather than marketing claims or hype.
3. **Zero Re-Entry Across the Journey:** Preserve salary, service length, age, reason, discrimination, and offer inputs seamlessly across landing quick-starts, `/calculator/`, `/results/`, `/settlement-agreement-review/`, and `/get-matched/`.
4. **Descriptive, Never Prescriptive:** Explain what the figures calculate to and highlight questions for an independent solicitor; never act as legal counsel.

## Accessibility & Inclusion

- **Contrast and readability:** WCAG 2.1 AA contrast ratios across all text, links, inputs, placeholders, and action buttons on light paper and dark navy surfaces, with readable line lengths (`45ch` to `65ch`) and tabular numerals (`tabular-nums`).
- **Touch and keyboard ergonomics:** Minimum `44×44px` interactive targets on mobile navigation, dismissals, and secondary actions; global `:focus-visible` rings; skip-to-main navigation link; full Escape and focus-trap support on modal banners; and `prefers-reduced-motion: reduce` fallbacks.
- **Comprehension under stress:** Short, active UK English sentences free of corporate or developer jargon so anxious readers can act without cognitive overload.
