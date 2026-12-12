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

## 2. E-E-A-T & Anti-AI-Slop Standards

1. **Experience**: Ground explanations in UK settlement reality (solicitor-led counter-proposals, bundled notice/holiday pay).
2. **Expertise**: Anchor to `ERA 1996`, `ITEPA 2003`, `Equality Act 2010`, `ACAS Code 4`, and April 2026 caps (`£751/wk` GB, `£783/wk` NI, `£123,543`, `£30,000`).
3. **Trustworthiness**: Include statutory review line (`Updated for April 2026 UK statutory rates · Checked against ERA 1996 & ACAS Code 4`). **Zero fabricated vanity metrics**.
4. **Anti-AI-Slop**: Strip robotic transitions (*"Moreover"*, *"Delve into"*, *"Navigating the complexities"*) and hollow closing summaries.

## 3. Core Directives & Verification

1. **Cognitive Relief & Answer-First**: 40–60 word direct summary above the fold on guides, followed by the interactive tool.
2. **Action-Oriented Verbs**: Active, first-person CTAs (`Calculate my estimate →`, `Check my offer now →`); never `Submit`.
3. **Verify**:
   ```bash
   npm run audit:copy
   ```
