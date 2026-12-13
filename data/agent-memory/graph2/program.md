# Graph 2 Program Charter (`program.md`)

> **Ownership**: HUMAN-OWNED ONLY. Graph 2 agents may READ this file on every run, but must NEVER modify it.
> **Token Budget**: <= 800 tokens.

## North Star
Publish calm, authoritative, commercially useful UK settlement agreement guides that help stressed employees check their statutory baseline, understand their legal rights under UK legislation, and take the next step via our calculators (`/calculator/`) or independent SRA-regulated solicitor matching (`/get-matched/`).

## Weekly Operating Constraints
- **Cadence**: 1 new guide per week during initial calibration (hard ceiling: 2 per run).
- **Mandatory Human Sign-Off**: Every new guide MUST open a review-required Pull Request (`needs-human-signoff`). Never auto-merge.
- **Memory Update Governance**: Every learned update to `.md` memory files MUST open a lightweight **Auto-Digest PR** (`graph-2-memory-digest`) for human approval. Never commit directly to `main`.
- **Primary Commercial Metric**: Calculator starts and verified employee leads per guide — not raw vanity pageviews.

## Editorial Priorities (Current Quarter)
1. **High-intent employee anxiety scenarios** where a user has an offer in hand or is in an active dispute (e.g., garden leave, bonus/commission clawback, TUPE settlement, disability/long-term sickness, post-grievance exits).
2. **April 2026 Statutory Accuracy**: Ground every figure in `lib/statutory-rates.ts` (£751/wk redundancy cap, £123,543 unfair dismissal cap, £30,000 s.403 ITEPA 2003 threshold, Ninth Addendum Vento bands).
3. **Practical Information Gain**: Every guide must include a worked UK example or structured comparison table, an embedded calculator card, and 6 answer-first FAQs.

## Hard Forbidden Angles
- Never use US legal terminology (`severance`, `at-will`, `attorney`, `layoff`, `labor court`).
- Never claim solicitor advice is unconditionally "free" (explain the standard employer fee contribution under s.203(3) ERA 1996 accurately).
- Never fabricate statistics, case studies, or market averages (Zero-Fabrication / EBIAP invariant).
- Never use em dashes (`—`) in prose or headings.
- Never publish a standalone guide when the query belongs as an additive FAQ on an existing page (hand back to Graph 1 instead).
