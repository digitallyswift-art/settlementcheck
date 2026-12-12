---
name: journey-architect
description: >-
  Cross-route user journey and personalised form orchestrator across /guides/*,
  /calculator/, /results/, /get-matched/, and /settlement-agreement-review/.
  Do NOT use for GA4 funnel telemetry audits (use cro-architect) or standalone
  copy rewrites (use conversion-copywriter).
---

# Journey Architect Skill

Orchestrates cross-route funnel continuity and consistent, personalised form journeys for stressed UK employees.

For full URL parameter schemas and `(guideTopic × verdict)` framing matrices, read [JourneyContext & Form Framing Contracts](./references/journey-contracts.md).

## 1. Skill Stack & Routing

| Layer | Skill to Load | Responsibility |
| :--- | :--- | :--- |
| **End-to-End Flow** | `journey-architect` | Cross-route state continuity, zero re-entry |
| **Form Mechanics** | `cro` + `form.md` | Field reduction, progressive disclosure, inline validation |
| **Time-to-Value** | `onboarding` | Minimum Path to Value (MPTV), zero premature gates |
| **Telemetry Audit** | `cro-architect` | Live GA4/GSC telemetry (`npm run cro:data`) |
| **Tracking & UTMs** | `tracking-analytics` | Outbound UTMs (`lib/utm.ts`), B2C vs B2B separation |
| **Compliance Gate** | `legal-compliance-auditor` + `claims-privacy-auditor` | SRA Rule 5.1, DMCC Act 2024, UK GDPR Art. 9, EBIAP |

## 2. Canonical Form Mechanic

- **Step 1**: `First Name` + `Email` (calm 1-line confidentiality & standard employer contribution reassurance).
- **Step 2**: `Mobile Phone` + `Preferred Time` (`Morning` | `Afternoon` | `Evening`) + SRA Rule 5.1 & UK GDPR Art. 9 consent + concise DMCC Act 2024 cap/abortive-fee disclosure.
- **Never** gate `/results/` behind email or OTP before showing the statutory calculation.

## 3. Non-Negotiable Guardrails & Verification

- **No Vanity Metrics**: Anchor trust in statute (s.203(3) ERA 1996, April 2026 caps £751 GB / £783 NI, ACAS 10-day period, SRA panel).
- **Descriptive UK English**: Never use *"fair"*, *"unfair"*, *"demand"*, or *"challenge"*.
- **Mobile-First (`375×812`)**: Primary CTA visible without scrolling past long legal prose.
- **Post-Edit Gates**:
  ```bash
  npx tsc --noEmit && npm run check:links
  npm run audit:legal && npm run audit:claims && npm run audit:copy
  ```

## 4. Key Commands

- `audit journey [route|slug]` — Audit entry page → calculator → results → form for context drops and friction.
- `personalise form [topic]` — Generate compliant `(guideTopic × verdict)` form framing copy.
