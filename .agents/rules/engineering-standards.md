# Zero-Assumption Engineering Protocol

Strict operational rules for all AI coding and architecting in SettlementCheck.

Last reviewed: 2026-12-19, against SEO audit Phase 08A (2026-10-18). Tool names are Claude Code tools. Every script and file named here was checked against the repo on that date.

## 1. Never Assume: Inspect First
- **Action**: Before writing code that consumes a module, `Read` the source file (or `Grep` for the symbol) to confirm exported names, signatures and types.
- **Forbidden**: Never guess function names or interfaces from memory.

## 2. No Phantom Redirects
- **Action**: Run `git status` before touching `next.config.js` redirects. Only redirect URLs that were published on `main`.
- **Forbidden**: Never add a 301 for a route that exists only in the working tree, or that was never pushed to `main` or indexed.

## 3. SEO & Search-Intent Calibration
- **Action**: Before creating a route, check demand in `data/audit/live-gsc-performance.json` and `data/audit/forum-demand.json`. If neither covers the query, say so in the change summary.
- **Rule**: Stressed UK employees search for "review" or "check", not "audit".

## 4. Verification Gate (Change-Scoped)
- **Skip on non-code turns**: Do not run verification commands on Q&A, planning or research turns.
- **Run only what the change touches**. Use `npm run verify` once at the end of a multi-file change.
  1. `npx tsc --noEmit`: any `.ts` or `.tsx` change.
  2. `npm run test:evals`: statutory rates, calculations, agent guardrails, or agent prompts that state caps.
  3. `npm run check:links`: routes in `app/`, `app/sitemap.ts`, internal links, or canonical and metadata changes.
  4. `npm run lint:audit`: any file in `docs/audit/`.
  5. `npm run audit:copy`: user-facing copy in `app/` or `components/`. It flags em dashes, banned buzzwords, green and `Submit` or `Click Here` CTAs. It does not flag `Get started` or `Learn more`; check those by hand.
  6. `npm run audit:titles`: any `<title>` or meta description change.

## 5. ACAS Naming & Attribution Standard
- **Action**: Use **"ACAS-based"** or **"ACAS-aligned"** for calculators, formulas and statutory baselines (e.g. "ACAS-based calculator").
- **Forbidden**:
  - "ACAS Calculator".
  - A bare "ACAS" used as an adjective in a title, H1 or meta description (e.g. "ACAS Settlement Agreement Calculations"). Write "ACAS-based" instead.
  - Any wording that implies SettlementCheck is an official tool of, or affiliated with, ACAS (the Advisory, Conciliation and Arbitration Service).
  - Attributing a statement, recommendation or figure to ACAS as a body. Describe it as ACAS-based methodology.
- **Disclaimers**: Keep the prominent independent-educational disclaimer on calculator and guide pages.

## 6. Root Domain Authority & Intent Invariant (Anti-Decoupling Law)
- **Principle**: The root domain (`/`) carries >95% of domain PageRank, backlink equity and historical trust.
- **Strictly Forbidden**: Never decouple `/` from core transactional calculator keywords (e.g. "Settlement Agreement Calculator UK") under the guise of "de-cannibalization" or pivoting `/` to an abstract "institutional triage hub".
- **Rule**: De-cannibalize through internal anchor text, contextual comparison modules and canonical hierarchy. Never by diluting the root domain's primary search intent.
- **Schema**: The root MUST keep `WebApplication` / `SoftwareApplication` structured data. Never downgrade to generic `Service` schema.

## 7. SERP Budget, Jargon & Tool Titles
- **Title budget**: 50 to 60 characters, counted with ` | SettlementCheck`. Titles over 60 characters are truncated by Google and are prohibited.
- **Meta description budget**: 140 to 155 characters. State the answer or figure in the first sentence. End on a complete sentence.
- **Fee wording**: A meta description must not say "your employer pays the fees" or "your employer covers the fees" without the qualification required by `brand-standards.md` §2.3. Some Phase 08A recommendations used that wording. Do not copy them verbatim.
- **Banned terms in titles and meta descriptions**: "Triage", "Platform", "Intake", "Dossier", "Workflow", "Audit".
- **Interactive tool titles and H1s**:
  - Calculation tools (e.g. `/redundancy-calculator/`) MUST include "Calculator" or "Calculate".
  - Review or checker tools (e.g. `/settlement-agreement-review/`) MUST include "Check" or "Checker".
  - Never reduce a tool title to a static statutory descriptor (e.g. never "Redundancy Pay Cap 2026 (£751/wk)").

## 8. Form, Shared-Input & Sample-Data Invariants
- **No Unstable Callbacks in Fetch Effects**: Never put callback props (`onValidated`, `onChange`) directly in a `useEffect` dependency array that triggers network requests or debounced lookups. Store them in a `useRef` and track the last validated normalised value to prevent infinite fetch loops or redundant re-fetches when sibling fields change.
- **Inspect Shared Inputs Before Passing Copy or Styles**: Before passing `placeholder` or helper text to a shared component (e.g. `components/PostcodeInput.tsx`), read the component to check it does not prepend `e.g.` or duplicate the placeholder. Match its visual variant (`boxed` vs `typeform`) to sibling inputs in the same card.
- **Semantic Form & Keyboard Accessibility**: Wrap every form step in `<form onSubmit>` with a `type="submit"` primary CTA so `Enter` works. Pair every `<label>` with `htmlFor`/`id`. Use `<fieldset>`/`<legend>` and `aria-pressed` for button-based radio or option groups.
- **Truthful Progress Bars**: Compute progress from actual completed fields or steps. Never show `50% complete` on an empty Step 1.
- **Zero Hand-Estimated Statutory Examples**: Every worked example or B2B sample dossier that shows a statutory redundancy or tax split MUST match `lib/statutory-rates.ts` (`STATUTORY_RATES_2026_27`) and the rules in ERA 1996 s.162 (age-band multipliers `0.5× / 1.0× / 1.5×`) and ITEPA 2003 s.402D/s.403. PILON is always taxable as earnings and never uses the £30,000 s.403 exemption.

## 9. Telemetry, A/B Experiment & Cron Invariants
- **No Silent Fallbacks in Telemetry or Digests**: Never swallow Supabase query or insert errors, or missing credentials, into empty fallback arrays (`[]`) without `console.error` or `console.warn` and a visible diagnostic warning in the email or report output.
- **Consent-Gated Effects Must Subscribe to `CONSENT_CHANGED_EVENT`**: Any client-side `useEffect` gated by `hasAnalyticsConsent()` must also listen for `CONSENT_CHANGED_EVENT` (`sc:consent-changed`). Deduplicate once per session (e.g. `sessionStorage.getItem('sc_calc_enrolled_sent')`) so mid-session opt-ins are captured without double-counting.
- **Ledger & Learning Provenance**: Never seed, default or back-fill SEO outcome metrics. Missing Day 0 baselines are flagged `baselineMissing`. Absent GSC rows are `DATA_MISSING`. Only `source: 'live'` ledger entries with clean post-change checkpoints may train `SeoStrategyLearner`. Measure only from `GSC_LIVE_API` data, never archive fallbacks.
- **Statutory Figures in Agent Code**: Agent prompts, templates, PR checklists and copy generators must import caps from `lib/statutory-rates.ts`, never type them as literals. `npm run test:evals` fails on stale weekly-cap literals in agent code.
- **Static Copy Drift**: The eval guard does not cover static pages. When a cap changes, search `app/`, `components/`, `lib/` and `scripts/` for the old figure (e.g. `£751`, `£783`) and update every match in one change.
- **Schema Drift Is a Silent Failure**: If a Supabase write logs an error, check the live table columns against `supabase/migrations/` before assuming the code is wrong. `create table if not exists` never adds columns to an existing table.
- **Preserve Experiment Splits & Paginate Queries**: Never hardcode a single variant when refactoring experiment entry points (`app/calculator/CalculatorClient.tsx`). Always paginate `.from('experiment_events')` queries with `.range()` to avoid silent 1,000-row PostgREST truncation.

## 10. Indexation & Metadata Parity
- **Sitemap parity**: Every URL in `app/sitemap.ts` must be indexable. Never list a route whose metadata sets `robots: { index: false }` (e.g. `/get-matched/`).
- **Absolute canonicals**: Every canonical must be `https://settlementcheck.co.uk/<path>/` with a trailing slash. Never use a relative canonical. `app/layout.tsx` sets `metadataBase`.
- **Schema by page type**: Calculators carry `WebApplication` or `SoftwareApplication`. Guides should carry `Article`, plus `FAQPage` where they have FAQs. Any new public page needs at least one schema type.
- **AI crawlers**: `app/robots.ts` holds the AI user-agent list. Add new AI bots there. Keep `/results/`, `/portal/`, `/cockpit/`, `/dossier/` and `/api/` disallowed for every bot.
- **One primary URL per query cluster**: Transactional queries map to the calculator. Guides link to their matching calculator with exact-match anchor text (e.g. "Use our free [Redundancy Pay Calculator](/redundancy-calculator/)"). Calculators link back to the guide that explains their figures.
- **Trailing slashes**: Every internal link ends with `/` (see `AGENTS.md`). `npm run check:links` enforces this.

## 11. Specialist Reviewers
Run the named reviewer when a change touches its area.
- **Statutory figures, calculations, tax splits**: `statutory-verifier` agent (read-only), plus `npm run test:evals`.
- **Legal claims in pages, guides, emails or agent prompts**: `legal-reviewer` agent (read-only).
- **User-facing copy**: `conversion-copywriter` skill, plus `npm run audit:copy`.
- **Titles, meta descriptions, schema, sitemap**: `seo-architect` skill, plus `npm run audit:titles`.
- **Routes and links**: `link-checker` skill, plus `npm run check:links`.
