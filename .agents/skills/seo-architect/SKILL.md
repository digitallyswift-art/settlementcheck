---
name: seo-architect
description: >-
  SEO auditor, content gap analyst, meta tag generator, JSON-LD schema builder,
  and E-E-A-T reviewer for SettlementCheck.co.uk. Do NOT use for 404/trailing-slash
  link checks (use link-checker) or GA4 funnel CRO (use cro-architect).
---

# SEO Architect Skill

Specialist in organic search visibility, high-CTR metadata, search intent alignment, technical schema, and E-E-A-T compliance for UK employment law.

## 1. Quick Reference & Core Invariants

- **Statutory Rates (April 2026)**: Weekly cap £751 (GB), £783 (NI), £123,543 unfair dismissal cap, £30,000 tax exemption under ITEPA 2003 s.403.
- **Title Budget**: 50 to 60 characters (including ` | SettlementCheck`).
- **Meta Description Budget**: 140 to 155 characters (Answer-First + active CTA).
- **Canonical Trailing Slash**: Non-www (`https://settlementcheck.co.uk`) with trailing slash (`trailingSlash: true`).

For schema templates, competitor intelligence, keyword tiers, and audit checklists, see:
- [Schema Templates & Intent Map Reference](./references/schema-templates-and-intent-map.md)
- [Competitor Matrix & Moat Strategy](./references/competitor-matrix-and-moat.md)
- [Keyword Tiers & Ranking Targets](./references/keyword-tiers-and-ranking.md)
- [SEO Audit Methodology & Checklists](./references/audit-methodology-and-checklists.md)

## 2. Autonomous Multi-Agent SEO Worker Pipeline

Graph 1 (`lib/agentic-engine/langgraph/consolidated-opportunity-subgraph.ts`) runs per opportunity: `seo_strategist_writer` -> `deterministic_safety_gate` (retry writer max 2x) -> `adversarial_seo_critic` -> gate re-check (post-critic failure REJECTS, never rewrites) -> `finalize_package`. Graph 2 (`langgraph/research-publisher/`) publishes new guides as review-required PRs (never auto-merged).

**Two actuation paths (know which one you are touching):**
- **Path A, runtime overlay**: Cockpit Apply -> `SeoActuatorService.applyPackage` -> Supabase `seo_autonomous_actions`. Human-gated. Watchdog can auto-roll back.
- **Path B, source PR**: `sentinel-cron.yml` -> `apply-staged-to-pr.mjs` auto-merges `VALIDATED` + `LOW_RISK` packages on `app/guides|sectors|scenarios/` only, then `record-auto-merge-baselines.ts` writes a `SOURCE_PR` ledger entry with the merge SHA. On severe regression the watchdog opens a revert PR (never auto-merged).

**Learning loop provenance rules:** only ledger entries with `source: 'live'`, a real Day 0 baseline, and a clean post-change checkpoint train `SeoStrategyLearner`. Seed/manual entries are history only. Never invent baselines or default metrics. Strategy weights stay neutral (1.0) until a strategy has outcomes on 2+ distinct pages. Verified leads outrank clicks, which outrank rank.

The workers below conform to the `AgenticWorker` contract:

1. **`seoOpportunityWorker`** (`lib/agentic-engine/workers/seo-opportunity-worker.ts`):
   - Ingests GSC query telemetry and identifies high-intent striking distance / low-CTR opportunities.
   - Generates the deterministic `SeoTechnicalBrief`.
2. **`seoCopyWorker`** (`lib/agentic-engine/workers/seo-copy-worker.ts`):
   - Synthesizes calibrated titles (50-60 chars) and meta descriptions (140-155 chars).
   - Constructs Answer-First FAQ blocks and contextual hub-and-spoke anchor blocks.
3. **`legalComplianceWorker`** (`lib/agentic-engine/workers/legal-compliance-worker.ts`):
   - Audits copy against April 2026 statutory rates, Section 203(3) ERA 1996, and SRA boundaries.
   - Enforces ASA / CAP Code Rules 3.1 & 3.7 against unverified marketing claims.
4. **`seoActuatorWorker`** (`lib/agentic-engine/workers/seo-actuator-worker.ts`):
   - Deploys validated packages to Supabase, manages rollbacks, and pushes IndexNow. Google is NOT pinged (Indexing API is JobPosting/BroadcastEvent-only; the sitemap ping endpoint is retired): Google discovers changes via sitemap `<lastmod>`.

## 3. Automated Tooling & Terminal Commands

```bash
# Check link integrity, trailing slashes, and XML sitemap parity
npm run check:links

# Execute autonomous SERP Sentinel scan
npm run sentinel:serp

# Run automated marketing claims scanner
npm run audit:claims

# Run statutory invariant & brand compliance evals
npm run test:evals

# AEO weekly check (print only; add -- --write to persist)
npm run aeo:weekly
```

### AEO measurement loop
- **Weekly job:** `.github/workflows/aeo-weekly-check.yml` (Monday 07:00 UTC) runs `scripts/sentinel/run-aeo-weekly-check.ts --write`. It saves `data/aeo/snapshots/<date>.json` and a dated `## AEO Weekly Check` section in `data/PERFORMANCE_LOG.md`.
- **AI referrals:** `GoogleAnalytics4Client.getAiReferralReport()` segments GA4 `sessionSource` by `AI_REFERRER_SOURCES` (ChatGPT, Perplexity, Copilot, Gemini, Claude and others). It reports sessions, calculator users and lead-event users, this week against last week.
- **Citations:** `aeo-citation-checker.ts` asks OpenAI, Gemini and Claude (with live web search) the 10 questions in `data/aeo/money-queries.json`. For each it records whether settlementcheck.co.uk is cited, at what rank, whether it is the target page, and which competitor domains are cited instead.
- **Reading it:** `n/a` means not measured (missing key, quota, error), never "not cited". These are API answers, a proxy for consumer assistants, and do not cover Google AI Overviews. One sample per query per week, so act on multi-week trends.
- **Changing the query list:** keep it stable so weeks stay comparable. If you change it, update `selectedAt` and choose queries from live GSC impressions, not guesses.

## 4. Core Directives

1. **Answer-First Directness**: Every FAQ and hero paragraph must state the direct statutory figure in sentence 1.
2. **Deterministic Canonical Resolution**: Map intent to canonical routes via `lib/agentic-engine/agents/seo-architect-agent.ts`.
3. **Sitemap Synchronization**: Confirm that any newly published guide exists in `app/sitemap.ts` and `app/sitemap/page.tsx`.
4. **Zero Em Dashes**: Never use em dashes in generated copy; restructure using hyphens or clean punctuation.
5. **Root Domain Intent Protection (Anti-Decoupling Law)**: Never strip primary calculator keywords (`"Settlement Agreement Calculator UK"`) from the root domain (`/`) or pivot `/` to an abstract institutional hub. The homepage holds >95% PageRank; removing transactional intent destroys ranking and CTR instantly.
6. **No Corporate SERP Jargon**: Never use administrative jargon in titles or meta descriptions (`Triage`, `Platform`, `Intake`, `Dossier`, `Audit`).
7. **Interactive Tool Titling Invariant**: Interactive tools must always include `Calculator` or `Calculate` in the title. Never reduce an interactive tool snippet to a static statutory cap descriptor (e.g. avoid `Redundancy Pay Cap 2026 (£751/wk)` on `/redundancy-calculator/`).
8. **Closed Learning Loop**: Every applied change (path A or B) is measured by `seo-degradation-watchdog-worker.ts` against a clean 7-complete-day post-change GSC window (data lag excluded), compared with its Day 0 baseline. Alert: rank worse >= 15%, impressions -20% (without rank gain), or CTR -15% (>= 50 window impressions). Rollback (path A) / revert PR (path B): rank worse >= 25%, impressions -30%, or CTR -30% with clicks down (>= 100 window impressions). No decision before 7 complete post-change days; missing data is `DATA_MISSING`, never healthy. Site-wide alerts (`seo-anomaly-sentinel.ts`) compare 7 vs 7 complete days and escalate only on statistically significant click changes; a CTR fall with growing impressions is `MIX_SHIFT`, not a drop.
9. **Next.js Title Rule**: The root layout template is currently `'%s'`, so plain-string titles that already include `| SettlementCheck` are not double-branded. If the template ever becomes `'%s | SettlementCheck'`, every branded route title must switch to `title: { absolute: '...' }` first.
10. **Post-Bulk-Edit SEO Regression Gate**: After any multi-page copy or UX rewrite, run `npm run check:links`, verify title/meta char and pixel budgets (`lib/agentic-engine/tools/serp-pixel-calculator.ts`), confirm `sitemap.ts` vs `robots` (`noindex`) parity, and trigger re-indexation.
