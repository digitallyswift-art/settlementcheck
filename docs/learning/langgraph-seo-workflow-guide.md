# LangGraph.js SEO Workflow Learning Guide

This guide maps every core LangGraph.js (`@langchain/langgraph`) production pattern directly to SettlementCheck's autonomous SEO pipeline in `lib/agentic-engine/langgraph/`.

The LangGraph 2-Agent + Deterministic Gate workflow (`consolidated-opportunity-subgraph.ts`) with Stage 2 Smart Select (`seo-opportunity-selector.ts`) and Live Page Reader (`live-page-reader.ts`) is now the active default for `npm run sentinel:act` and `.github/workflows/sentinel-cron.yml` (with reversible fallback via `USE_LANGGRAPH_SEO=false` or `--native`).

---

## 1. LangGraph Primitives Mapped to Our Codebase

| LangGraph Concept | Plain-English Meaning | Where It Lives in Our Code |
| :--- | :--- | :--- |
| **`Annotation.Root` & Reducers** | Typed shared clipboard for nodes. Normal fields overwrite; **append-only reducers** (`(prev, next) => [...prev, ...next]`) merge arrays from parallel branches without losing items. | `SeoOpportunityState` & `SeoWorkflowState` in `lib/agentic-engine/langgraph/state.ts` (`packages`, `traceEvents`, `revisionFeedback`) |
| **`StateGraph` (Parent + Subgraph)** | A directed graph where each node is an async function receiving state and returning a partial state update. Compiling `opportunity_subgraph` **without** a checkpointer lets it inherit the parent's `MemorySaver`. | `buildConsolidatedOpportunitySubgraph()` (5-node 2-Agent + Gate) in `lib/agentic-engine/langgraph/consolidated-opportunity-subgraph.ts` and `buildSeoWorkflowGraph()` in `seo-workflow-graph.ts` |
| **`Send` API (Map-Reduce Fan-Out)** | Dynamically spawns *N* parallel subgraph runs (one per GSC opportunity) from `pull_and_cluster`, then fans all results back into `aggregate_and_stage`. | `fanOutOpportunities()` in `lib/agentic-engine/langgraph/seo-workflow-graph.ts` |
| **`addConditionalEdges` & Bounded Cycles** | Dynamic routing based on state. Used for: (1) preventing an infinite loop after `adversarial_seo_critic` via `counterApplied`, and (2) looping `deterministic_safety_gate` back to `seo_strategist_writer` up to `maxRevisions = 2`. | `routeAfterSafetyGate`, `routeAfterCritic`, `shouldHitlOrFinalize` in `lib/agentic-engine/langgraph/consolidated-opportunity-subgraph.ts` |
| **`MemorySaver` Checkpointer** | Saves a snapshot after every superstep under `configurable: { thread_id }`. Required for pause/resume and time-travel debugging. | `buildSeoWorkflowGraph()` in `lib/agentic-engine/langgraph/seo-workflow-graph.ts` |
| **`interrupt()` & `Command({ resume })`** | Pauses execution inside `hitl_risk_gate` on high-risk or core-route meta overwrites, surfaces an approval payload, and resumes from the exact checkpoint when the human chooses `approve`, `downgrade_to_additive`, or `reject`. | `hitlRiskGateNode()` in `consolidated-opportunity-subgraph.ts` and the `while` resume loop in `scripts/sentinel/run-seo-langgraph.ts` |
| **`streamMode: 'updates'` + `subgraphs: true`** | Streams each node's state delta as it completes—including inner subgraph nodes—for real-time observability. | `graph.stream(..., { streamMode: 'updates', subgraphs: true })` in `scripts/sentinel/run-seo-langgraph.ts` |

---

## 2. Swapping `MemorySaver` for Supabase/Postgres Persistence Later

`MemorySaver` keeps checkpoints in RAM for the duration of a single CLI run. To persist checkpoints across serverless invocations or CI jobs in Supabase Postgres:

1. Install `@langchain/langgraph-checkpoint-postgres` and `pg`.
2. Replace `new MemorySaver()` in `buildSeoWorkflowGraph()` with:
   ```ts
   import { PostgresSaver } from '@langchain/langgraph-checkpoint-postgres';
   const checkpointer = PostgresSaver.fromConnString(process.env.DATABASE_URL!);
   await checkpointer.setup();
   ```
3. Keep `configurable: { thread_id }` deterministic (e.g. `seo_run_<date>`) so a paused `--hitl` run can be resumed hours later from another process.

---

## 3. Five Hands-On Local Lab Exercises

### Lab 1: Visualize the Live Compiled Graph (`--mermaid`)
Inspect the exact parent + subgraph topology (including `xray: true` to expand inner nodes and dashed conditional edges):
```bash
npx tsx scripts/sentinel/run-seo-langgraph.ts --mermaid
```
Paste the printed Mermaid block into [mermaid.live](https://mermaid.live) or any Markdown previewer.

### Lab 2: Stream Parallel Fan-Out & Subgraph Transitions (`--dry-run --stream`)
Watch `pull_and_cluster` fan out into concurrent `[opportunity_subgraph:...]` branches and merge back into `aggregate_and_stage` without touching disk or Supabase:
```bash
npx tsx scripts/sentinel/run-seo-langgraph.ts --dry-run --stream --limit=3
```

### Lab 3: Trigger the Bounded Self-Correction Cycle (`--simulate-invalid`)
Force a synthetic validation failure on pass `0` for the first opportunity and watch `deterministic_safety_gate` increment `revisionCount` (`1/2`), append feedback into `revisionFeedback`, and loop back to `seo_strategist_writer`:
```bash
npx tsx scripts/sentinel/run-seo-langgraph.ts --dry-run --stream --limit=2 --simulate-invalid
```

### Lab 4: Trigger Human-in-the-Loop `interrupt()` & `Command({ resume })` (`--hitl`)
Pause any `HIGH_RISK` / `CRITICAL_RISK` or core-route (`/` or `/calculator/`) `FULL_META_AND_FAQ` package and interactively choose `approve`, `downgrade_to_additive`, or `reject` in your terminal:
```bash
npx tsx scripts/sentinel/run-seo-langgraph.ts --dry-run --hitl --limit=6
```

### Lab 5: Side-by-Side Parity & Architecture Comparison (`--compare`)
Compare the native `SeoWorkflowOrchestrator` against the production LangGraph 2-Agent + Deterministic Gate workflow on the exact same GSC dataset (both running safely in `dryRun: true`):
```bash
npx tsx scripts/sentinel/run-seo-langgraph.ts --dry-run --compare --mock --limit=4
```
You can also pass `--legacy-select` to compare using legacy query extraction instead of Stage 2 Smart Select. To inspect checkpoint history programmatically in a scratch script, call `for await (const state of graph.getStateHistory({ configurable: { thread_id } }))` on the compiled graph.

### Lab 6: Production 2-Agent + Deterministic Gate + Stage 2 Selector (Default)
Run the active 5-node subgraph (`seo_strategist_writer`, `deterministic_safety_gate`, `adversarial_seo_critic`, `hitl_risk_gate`, `finalize_package`) paired with the Stage 2 portfolio selector (`seo-opportunity-selector.ts`) and Live Page Reader skill (`live-page-reader.ts`):
```bash
npx tsx scripts/sentinel/run-seo-langgraph.ts --mermaid
npx tsx scripts/sentinel/run-seo-langgraph.ts --dry-run --stream --mock --limit=4
```
- **Stage 2 Smart Select (default)** (`usePortfolioSelector: true`, override with `--legacy-select` or `USE_SMART_SELECT=false`): `pull_and_cluster` uses `SeoOpportunitySelector.selectOpportunities()` (28-day cooldowns, empirical CTR curve, Bayesian shrinkage, canonical rollup, and balanced slot allocation).
- **Live Page Reader (`readLivePage()`)**: `seo_strategist_writer` reads live page headings, existing FAQs, and body copy before drafting.

---

## 4. Production Cutover & Instant Rollback

- **GitHub Actions Active Default (`.github/workflows/sentinel-cron.yml`)**: `npm run sentinel:act` (`scripts/sentinel/run-seo-orchestrator.ts`) runs the LangGraph 2-Agent + Deterministic Gate workflow with Stage 2 Smart Select by default (`USE_LANGGRAPH_SEO` and `USE_SMART_SELECT` default to `'true'`). Set GitHub Actions repository variable `USE_LANGGRAPH_SEO=false` (or pass `--native` locally) for an instant zero-code rollback to `SeoWorkflowOrchestrator.executeDualAgentWorkflow`.
- **AI Gateway Concurrency & Retries (`lib/ai/gateway.ts`)**: `AI_MAX_CONCURRENCY=2` caps parallel LangGraph `Send` LLM calls, with exponential backoff on `429`/`5xx`/network errors and ordered failover across configured providers (`GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`).
- **Why GitHub Actions (not Vercel Cron)**: `live-page-reader.ts` reads `app/**/page.tsx` files directly from the checked-out repository, which are not bundled into Vercel serverless cron functions.
- **CI Safety Guard (`--hitl`)**: `scripts/sentinel/run-seo-langgraph.ts` automatically disables `--hitl` when `CI === 'true'` or `!process.stdin.isTTY` so unattended runs never hang on `stdin`.
