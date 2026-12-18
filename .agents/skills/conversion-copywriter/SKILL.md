---
name: conversion-copywriter
description: >-
  Writes and reviews empathetic, E-E-A-T compliant UK copy for SettlementCheck
  (guides, CTAs, hero text, FAQs, micro-copy). Do NOT use for GA4/GSC funnel
  diagnostics (use cro-architect) or formal legal audits (use legal-compliance-auditor).
---

# Conversion Copywriter Skill

Writes and audits user-facing copy for stressed UK employees facing redundancy or a settlement agreement. Copy must read like a calm, experienced UK specialist, satisfy E-E-A-T, and stay 100% free of AI slop.

Supporting references:
- [Brand Compliance & CTA Playbook Reference](./references/brand-compliance-and-playbook.md)
- [Feature-to-Scene & Qualification Micro-Copy Playbook](./references/copy-playbooks.md)

## 1. Core Invariants

- **Zero Em Dashes**: Never use `—`. Use ` - `, commas, or shorter sentences.
- **Direct Human Voice ("You", Never "The Employee")**: Speak calmly and directly to the reader; avoid textbook third-person phrasing.
- **Strictly Descriptive Tone**: Never tell the user what to sign, reject, demand, or say to HR. Describe calculated baselines and questions for an independent solicitor.
- **Zero CRO Meta-Jargon**: Never leak internal framework terms (`"Attention Economy"`, `"Diagnostic"`, `"Cognitive Relief"`) into user-facing copy.
- **UK Terminology**: `"Solicitor"`, `"Redundancy"`, `"Employment tribunal"`, `"Settlement agreement"`.
- **Legal Fee Transparency (CMA & SRA)**: Never claim advice is *"free"* or unconditionally employer-paid. State employers standardly provide a **capped contribution (typically £350 to £500+ plus VAT)** upon agreement completion, with excess/abortive work subject to the solicitor's terms.
- **Sentence Economy**: Target <20 words per sentence; max 2–3 sentences per paragraph.
- **Legal Accuracy Outranks Conversion**: A persuasive sentence with an out-of-date figure is a liability, not a conversion asset. Every statutory claim must pass the Legal Accuracy Gate (section 3) before the copy ships.

## 1A. Writing Statutory Claims (Time-Anchored & Watertight)

- **Anchor every changed rule to its date and scope**: write "up to 180 days' pay for dismissals taking effect on or after 6 April 2026", not "up to 180 days' pay" or "under the new rules".
- **Give the old rule when readers may still fall under it**: "(90 days if your dismissal took effect before 6 April 2026)".
- **Tense must match commencement**: commenced measures are present or past tense ("launched on 7 April 2026", "applies"). Future tense ("will", "planned", "proposed") is only for measures the Commencement Ledger shows as not in force, and must carry an expected date and its source.
- **Name the Act, not the Bill**: "Employment Rights Act 2025". Mention the Bill only historically ("formerly the Employment Rights Bill").
- **Avoid time words that go stale**: "currently", "new", "recently", "this year", "in 2026". Use the commencement date.
- **Say where the law is unsettled**, calmly and descriptively: "The law is unclear where dismissals fall either side of 6 April 2026. An independent solicitor can confirm which applies." Never resolve the uncertainty for the reader.
- **Numbers come from code, not memory**: figures must match `lib/statutory-rates.ts`. Worked examples are recomputed with `lib/calculations.ts`, never hand-estimated.
- **Honest freshness lines**: only change an "Updated [month year]" line or `dateModified` when the statutory content was actually re-checked, and name what it was checked against (for example "Checked against TULRCA 1992 s.189 as amended (SI 2026/323)"). Never update a date just to look fresh.

## 2. E-E-A-T & Anti-AI-Slop Standards

1. **Experience**: Ground explanations in UK settlement reality (solicitor-led counter-proposals, bundled notice/holiday pay).
2. **Expertise**: Anchor to `ERA 1996`, `ITEPA 2003`, `Equality Act 2010`, `ACAS Code 4`, and April 2026 caps (`£751/wk` GB, `£783/wk` NI, `£123,543`, `£30,000`).
3. **Trustworthiness**: Include statutory review line (`Updated for April 2026 UK statutory rates · Checked against ERA 1996 & ACAS Code 4`). **Zero fabricated vanity metrics**.
4. **Anti-AI-Slop**: Strip robotic transitions (*"Moreover"*, *"Delve into"*, *"Navigating the complexities"*) and hollow closing summaries.

## 3. Core Directives & Verification

1. **Cognitive Relief & Answer-First**: 40–60 word direct summary above the fold on guides, followed by the interactive tool.
2. **Action-Oriented Verbs**: Active, first-person CTAs (`Calculate my estimate →`, `Check my offer now →`); never `Submit`.
3. **Legal Accuracy Gate (mandatory before shipping any copy that states law)**:
   1. List every statutory claim in the copy: figures, caps, time limits, thresholds, dates, Act names and tense. Include meta descriptions, OG/Twitter text, JSON-LD, FAQ arrays, badges, table cells and nav/footer labels.
   2. Check each claim against the legal-compliance-auditor [Commencement Ledger](../legal-compliance-auditor/references/commencement-ledger.md). If its row is missing or more than 90 days old, verify on legislation.gov.uk and update the ledger first.
   3. When a figure changes, `grep -rn` the old figure across `app/`, `components/` and `lib/`, and fix every instance in the same change (guide, calculator, nav, sitemap page, schema and meta).
   4. Run the legal-compliance-auditor **Watertight Audit Procedure** (its SKILL.md section 4) on the finished copy. Copy is only done when both skills pass.
4. **Verify**:
   ```bash
   npm run audit:copy    # brand, tone, em dashes
   npm run audit:legal   # SRA/FCA/CMA traps + LEGISLATIVE_CURRENCY (stale law) rules
   npm run test:evals    # when copy touches figures backed by lib/statutory-rates.ts
   ```
