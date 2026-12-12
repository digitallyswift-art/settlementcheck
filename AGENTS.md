# SettlementCheck — Global Rules

- **Stack & Package Manager**: Next.js 14 App Router, TypeScript, Tailwind CSS, Supabase, `npm`.
- **Architecture**: `.agents/` holds IDE-only skills/rules (never bundled); `lib/agentic-engine/` is the production runtime.
- **Canonical & Links**: Non-www `https://settlementcheck.co.uk/`. Always use trailing slashes on internal links (e.g., `/calculator/`, `/guides/`).
- **Brand**: Navy `#0B1F3A`, Coral `#D9603B`, Off-white `#F7F4EE` (never green). UK English ("solicitor", "redundancy", "tribunal"). Cite `legislation.gov.uk` (ERA 1996, ITEPA 2003). See `.agents/rules/brand-standards.md` for copy rules.
- **Inspect First**: Always read target exports/types before writing consuming code; never guess signatures.
- **No Phantom Redirects**: Check `git status` before editing `next.config.js` redirects; only redirect previously published URLs.
- **Deterministic Math**: Statutory calculations must stay pure TypeScript (`lib/calculations.ts`, `lib/statutory-rates.ts`), never LLM approximations.
- **Zero-Fabrication (EBIAP)**: Never invent vanity metrics or unverified stats. Ground trust claims in statute (e.g., £0 employee fee under s.203(3) ERA 1996, April 2026 caps) or authenticated SQL/API telemetry.
- **Audit Naming**: `docs/audit/` files require `phase-XX-` zero-padded prefixes (see `.agents/rules/audit-naming-standards.md`).
- **Change-Scoped Verification** (skip on pure Q&A/planning):
  - TS/UI (`app/`, `components/`, `lib/`): `npx tsc --noEmit`
  - Routes/links: `npm run check:links`
  - Math/guardrails: `npm run test:evals`
  - Audit docs: `npm run lint:audit`
  - Multi-domain milestone: `npm run verify`
