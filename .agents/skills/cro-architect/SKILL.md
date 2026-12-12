---
name: cro-architect
description: >-
  Data-led CRO architect for SettlementCheck.co.uk. Diagnoses GA4/GSC funnel
  drop-offs, Supabase lead quality, and desktop/mobile UX friction. Do NOT use
  for standalone copywriting (use conversion-copywriter) or form-field
  continuity (use journey-architect).
---

# CRO Architect Skill

Data-led conversion rate optimization for UK employment settlement agreement lead generation (`settlementcheck.co.uk`).

For target audience psychology, verdict conversion matrix, target `/results/` architecture, and GA4 tracking contract, read [CRO Playbook & Reference](./references/cro-playbook.md).

## 1. Mandatory 4-Step Audit Protocol

Never propose CRO changes from intuition alone:

1. **Pull Live Quantitative Telemetry**:
   ```bash
   npm run cro:data   # 28-day GA4 funnel, device split, events & GSC landing pages
   npm run audit:cro  # Adversarial CRO funnel audit & statistical significance gate
   ```
   Diagnose:
   - **Upstream Calculator Leak**: `/calculator/` → `/results/` (Mobile vs Desktop; >10% mobile drop-off = step occlusion/UX friction).
   - **Engaged Non-Starter Gap**: >90s on `/results/` with <10% `form_start` = self-serve saturation or form/copy rejection.
   - **Form Abandonment**: `form_start` → `lead_submitted` + Supabase `leads` ground truth.
   - **Commercial Lead Quality**: Segment by `has_offer = true`, `salary >= £35k`, `phone_provided`, and solicitor acceptance rate.
   - **A/B Telemetry Sanity (`calc_ux_v2`)**: Cross-check `experiment_events` (`enrolled`) against GA4 `/calculator/` sessions; `enrolled === 0` with active traffic = P0 Telemetry Outage.

2. **Traffic-Tiered Decision Rule**:
   - `< 500` monthly `/results/` users: Ship P0/P1 UX fixes immediately; evaluate via 14-day Pre/Post cohorts (`intake_card_in_view`, `form_start`).
   - `>= 500` monthly `/results/` users: Gate variants through `StatisticalValidator` (`p < 0.05`).

3. **Dual-Viewport Live Inspection (`/browser`)**:
   Inspect Desktop (`1280×800`) and Mobile (`375×812`) for above-the-fold value + CTA, `Nav.tsx` sticky header collision (`~102px`/`~150px`), mobile column collapse, and competing self-serve exits.

4. **Mandatory Compliance Co-Signoff Gate**:
   Every CRO change must satisfy `@legal-compliance-auditor` + `@claims-privacy-auditor` (5 Adversarial Legal Traps, FCA/SRA descriptive boundaries, UK GDPR Art. 9, EBIAP zero vanity metrics) and pass:
   ```bash
   npm run audit:legal && npm run audit:claims && npm run audit:copy
   ```

## 2. Key Commands

- `audit cro [route]` — Full quantitative (`npm run cro:data`) + dual-viewport UX + copy audit.
- `pull cro data` — Run `npm run cro:data` and interpret 28-day GA4 + GSC funnel drop-offs.
- `diagnose dropoff [route]` — Pinpoint why engaged users stall before lead submission.
- `review funnel mobile` — Audit the `375×812` mobile calculator-to-lead journey.
- `audit copy cro [file]` — Audit conversion copy for cognitive overload, defensive legalisms, and weak CTAs.
