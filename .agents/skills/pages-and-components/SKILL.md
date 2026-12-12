---
name: pages-and-components
description: >-
  UI component catalog, Calculator-to-Results URL contracts, CRO layout rules,
  and LeadForm state machine for SettlementCheck. Do NOT use for Tailwind
  design tokens (use stack-and-architecture) or GA4 funnel audits (use cro-architect).
---

# SettlementCheck — Pages & Components Skill

URL search param contracts, CRO layout rules, and LeadForm interaction states.

For the full component map, alternating background tokens, verdict badge themes, and shared input contracts, read [Component Map, Tokens & Shared Input Contracts](./references/component-contracts.md).

## 1. Calculator → Results URL Contract

The calculator submits to `/results/` with canonical query params: `salary`, `years`/`yearsNum`, `months`/`monthsNum`, `age`, `offer`, `reason`, `discrimination`, `jurisdiction`, `sourceGuide` (also accepting legacy `tenure`/`dispute` aliases on ingress). `ResultsClient.tsx` reads these params, invokes `getVerdict()` from `lib/calculations.ts`, and renders the breakdown.

## 2. CRO Layout Rules

1. **Calculator is Hero**: Visible without scrolling on mobile above the fold.
2. **Value Before Commitment**: Show statutory estimate immediately; never email-gate the result.
3. **Employer Fee Reassurance**: Appear in hero subtext, stats bar (£0), result page, FAQ, and footer (with s.203(3) capped-contribution accuracy).
4. **Lead Form Simplicity**: Max 5 fields (first name, email, phone, preferred contact time, consent checkbox).
5. **Zero Lead Form on Homepage**: Reserve lead capture for `/results/` or `/get-matched/` after initial value.
6. **Factual Urgency**: Reference 10-day ACAS guidance; zero artificial countdown timers.
7. **Trust Signals Above Fold**: Statutory/regulatory anchors only (SRA-regulated panel, April 2026 rates, ERA 1996 s.203(3)). Never fabricate scores or user counts.

## 3. Lead Form States (`ResultsClient`)

- **STATE 1 — Form Entry**: Validate inputs → `POST /api/send-otp` (6-digit code via Resend).
- **STATE 2 — OTP Verification**: 6-digit code entry, 60s resend countdown, `"Wrong email? Go back"` action.
- **STATE 3 — Success**: Green-free verified badge, `"A specialist solicitor will contact you within 24 hours"`.
