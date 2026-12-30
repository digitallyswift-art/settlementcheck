# Cockpit Restructure — Phase 0 Segment Inventory

Status: **DRAFT awaiting owner sign-off.** Do not touch feature code until the ambiguous-items table (§8) is resolved.

Branch: `feat/cockpit-restructure` (cut from `origin/main` @ `d2b0579`, PR #40 included). Prior WIP on `feat/crm-phase1` is in `stash@{0}`.

Compiled 2026-12-22 from five parallel read-only Explore passes. One line per entity; no prose padding. Grouped by segment, then by the nine sections in the orchestration brief.

---

## 1. SEO segment

**Owns:** existing pages, GSC/GA4 signals, ranking opportunities, title/meta/FAQ changes, outcomes ledger, sentinels. **Does not own:** new-guide drafting.

### Cockpit routes/components
- `app/cockpit/optimisations/page.tsx` + `components/OptimisationsClient.tsx` — staged SEO action approvals.
- `components/OpportunityDecisionCard.tsx`, `DecisionsTab.tsx`, `OutcomesTab.tsx`, `PerformanceTab.tsx`, `CockpitPerformanceChart.tsx`, `SerpDiffModal.tsx`, `PolicyDrawer.tsx`, `InlineEditModal.tsx`, `RejectModal.tsx`, `PipelineTab.tsx`.
- `app/cockpit/learnings/page.tsx` + `components/LearningsClient.tsx` — SEO strategy-learner outcomes (partially shared with Content; see §8).
- `components/OverviewClient.tsx` lines ~391–411 — "SEO Optimisations Pending" tile (moves to `/cockpit/seo/`).

### API routes
- `app/api/cron/serp-sentinel/route.ts`
- `app/api/portal/seo-actions/route.ts` — approve/reject staged `seo_autonomous_actions`.
- `app/api/cockpit/workflow-map/route.ts`, `.../discover/route.ts` — shared aggregator; SEO owns the SEO slice.
- `app/api/cockpit/monitor/route.ts`, `.../realtime/route.ts`.

### Graphs
- `lib/agentic-engine/langgraph/seo-workflow-graph.ts` + `consolidated-opportunity-subgraph.ts` (confirmed).
- `lib/agentic-engine/orchestrator/seo-workflow-orchestrator.ts`.

### Workers
- `seo-opportunity-worker.ts`, `seo-actuator-worker.ts`, `seo-copy-worker.ts`, `seo-degradation-watchdog-worker.ts`, `ga4-opportunity-worker.ts`.
- `synthetic-canary-worker.ts` — cross-segment (see §8).

### Agents / tools
- Agents: `seo-architect-agent.ts`, `adversarial-seo-head-agent.ts`, `adversarial-cro-agent.ts`.
- Tools: `serp-tools.ts`, `serp-pixel-calculator.ts`, `live-page-reader.ts`.
- Guardrails: `seo-blast-radius-guard.ts`.
- Services: `seo-policy-registry.ts`, `seo-opportunity-selector.ts`, `seo-actuator-service.ts`, `seo-storage-service.ts` (co-owned with Content — see §8), `seo-outcomes-ledger.ts`, `seo-strategy-learner.ts`, `seo-anomaly-sentinel.ts`, `autonomous-seo-actions.ts`, `gsc-client.ts`, `gsc-window-metrics.ts`, `ga4-client.ts`, `indexnow-client.ts`, `google-indexing-client.ts`, `aeo-citation-checker.ts`.

### Supabase tables
- Owned: `seo_autonomous_actions`, `seo_run_logs`.
- Shared (co-owned with Content): `seo_topic_queue`, `seo_launch_cohorts`.
- Reads: `experiment_events`, `settlement_outcomes` (via telemetry-reconciliation).

### Scheduled jobs
- `.github/workflows/sentinel-cron.yml` (Wednesdays 03:30 UTC).
- `.github/workflows/seo-watchdog-cron.yml`.
- `.github/workflows/aeo-weekly-check.yml` (Mon 07:00).
- `.github/workflows/synthetic-canary-cron.yml` (cross-segment; see §8).

### Data files
- `data/audit/live-gsc-performance.json`, `data/gsc-history/**`, `data/serp-snapshots/**`, `data/serp-actions/**` (incl. `outcomes-ledger.json`, `seo-policy-registry.json`, `applied-actions.json`, `learned-strategy-weights.json`).
- `data/aeo/money-queries.json`, `data/aeo/snapshots/*`.
- `data/audit/seo-aeo-findings.json`.

---

## 2. Content segment

**Owns:** new guides — topic queue, research, drafting, compliance gate, human sign-off, PR creation. **Does not own:** deciding which existing page to tweak.

### Cockpit routes/components
- `app/cockpit/guides/page.tsx`, `.../queue/page.tsx`, `.../draft/[slug]/page.tsx`.
- `components/GuidesHubClient.tsx`, `TopicQueueClient.tsx`, `GuideDraftWorkspaceClient.tsx`.
- `components/OverviewClient.tsx` lines ~191–194 ("Prepare Next Guide" CTA) and 343–366 ("New Guides Ready for Review") — both move to `/cockpit/content/`.

### API routes
- `app/api/cockpit/workflow-map/editorial/route.ts` — the one cockpit→Graph 2 action endpoint (`trigger_draft | request_revision | approve_publish | reject_pr`).
- `app/api/cockpit/workflow-map/discover/route.ts` — topic discovery.
- (No public `app/api/guides/**` routes.)

### Graphs
- `lib/agentic-engine/langgraph/research-publisher/research-publisher-graph.ts` (nodes: `load_memory_and_queue`, `select_topics`, `topic_publisher_subgraph`, `human_signoff_gate`, `stage_pr_metadata_and_telemetry`).
- `.../topic-publisher-subgraph.ts` (nodes: `dedupe_check`, `research_topic`, `draft_guide`, `compliance_and_critic_gate`, `patch_draft_fields`, `render_bundle`, `verify_bundle`, `reject_or_redirect_topic`).
- `.../state.ts`, `.../index.ts`.

### Workers
- None; content is graph-driven.

### Agents / tools / guardrails
- Agents: `guide-research-agent.ts`, `guide-drafter-agent.ts`, `conversion-copywriter-agent.ts`, `adversarial-editorial-critic-agent.ts`.
- Shared compliance agents: `legal-compliance-auditor-agent.ts`, `statutory-auditor-agent.ts` (see §8).
- Tools: `topic-dedupe-checker.ts`, `live-page-reader.ts` (`buildSiteTopicIndex`), `gov-uk-search-tool.ts`, `uk-forum-demand-tool.ts`, `legal-pack-tools.ts`, `statutory-tools.ts` (shared with Calculator), `serp-tools.ts` (shared with SEO).
- Guardrails: `anti-ai-quality-guard.ts` (duplicate exists at `agents/anti-ai-quality-guard.ts` — see §8), `cap-code-claims-guard.ts`, `sra-boundary-guard.ts`.
- Services: `graph2-memory-service.ts`, `guide-bundle-verifier.ts`, `guide-tsx-renderer.ts`, `github-editorial-service.ts`, `topic-gap-discovery.ts`, `draft-semantic-diff.ts`.

### Supabase tables
- Writes `seo_topic_queue` (via `seo-storage-service.ts`) — co-owned with SEO (producer).
- Writes `seo_launch_cohorts` (Day-0 cohort tracking after guide PR merge).
- Reads/writes `langgraph_checkpoints`, `langgraph_checkpoint_writes`, `cockpit_jobs` (shared infra).

### Scheduled jobs
- `.github/workflows/graph2-research-publisher.yml` (Mon/Thu 07:00 UTC).
- `.github/workflows/graph2-revise-draft.yml` (`workflow_dispatch`).
- `.github/workflows/graph2-post-pr-learner.yml` (on PR closed + label `graph-2-new-guide`).
- Supporting scripts: `scripts/sentinel/run-graph2-publisher.ts`, `.../seed-forum-demand.ts`, `.../update-cockpit-job.ts`.

### Guide pages (downstream, PR-only)
- 37 public `app/guides/*/page.tsx` routes + `app/guides/page.tsx` index. Out of bounds for direct edits; only Graph 2 PRs touch them.

---

## 3. Leads segment

**Owns:** employee enquiries — capture, OTP, dossier, stage, needs-action, unmatched follow-up. **Does not own:** firm accounts or pricing.

### Cockpit routes/components
- `app/cockpit/leads/page.tsx`, `.../[id]/page.tsx`.
- `components/LeadsListClient.tsx`, `LeadDetailClient.tsx`, `LeadStageBadge.tsx`, `leads-api.ts`.

### Public API routes (capture)
- `app/api/otp/send/route.ts`, `app/api/otp/verify/route.ts` — OTP issue/verify; mints HMAC-SHA256 session token.
- `app/api/lead/route.ts` — **hard-stop OTP gate lines 97–121** (`verifyOtpSessionToken`; returns `OTP_REQUIRED` 401 before DB write at line 127).
- `app/api/leads/submit/route.ts` — hard-stop OTP gate lines 61–77.
- `app/api/lead/enrich/route.ts`, `.../update-calculation/route.ts` — post-capture updates to existing rows only.

### Admin API routes
- `app/api/cockpit/leads/route.ts`, `.../[id]/route.ts`, `.../[id]/actions/route.ts`, `.../[id]/erase/route.ts`, `.../[id]/sar-export/route.ts`.

### Graphs
- `lib/agentic-engine/langgraph/case-dossier/case-dossier-graph.ts` + `state.ts`.
- Nodes: `triage_statutory` → `detect_captive_threat` → `audit_contract_clauses` → `compute_market_benchmark` → `compile_and_lock_territory` → `sra_compliance_gate` → END.
- New handshake-emit nodes attach after `sra_compliance_gate`.

### Workers
- `triage-worker.ts` + supporting dossier sub-workers: `clause-risk-worker.ts`, `captive-threat-worker.ts`, `benchmark-worker.ts`, `legal-compliance-worker.ts`.

### Lib modules (`lib/leads/`)
- Core: `lead-ingestion-service.ts`, `dossier-preview.ts`, `claim-hold.ts` (shared with CRM), `lead-stage.ts`, `needs-action.ts`, `triage-contract.ts`, `record-handoff.ts` (shared with CRM), `consent-version.ts`, `lead-events.ts`.
- Views: `lead-evaluation.ts`, `lead-detail-view.ts`, `lead-summary-text.ts`, `lead-timeline.ts`.
- Guards: `duplicate-check.ts`, `action-guards.ts`, `portal-guards.ts`, `portal-matter-view.ts`.
- Flow: `no-match-selection.ts`, `daily-digest.ts`, `retention.ts`, `sar-export.ts`.
- Mixed (CRM-ish, currently under `lib/leads/`): `partner-firm.ts`, `firm-name.ts`, `firm-metrics.ts`, `crm-loader.ts`, `crm-list-query.ts`, `crm-types.ts` — see §8.
- Utilities: `working-days.ts` (shared), `working-time-elapsed.ts`, `london-time.ts`, `paged-fetch.ts`.

### Supabase tables
- Owned: `leads`, `lead_events`, `otp_codes`.
- Shared with CRM: `lead_claims`.

### Scheduled jobs
- `app/api/cron/no-match-followup/route.ts` + `.github/workflows/no-match-followup-cron.yml` (weekdays 08:00 UTC).
- `app/api/cron/leads-daily-digest/route.ts` + `.github/workflows/leads-daily-digest-cron.yml`.
- `app/api/cron/lead-retention/route.ts` + `.github/workflows/lead-retention-cron.yml`.

### Scripts
- `scripts/leads/record-handoff.ts` — shared with CRM (planned move to `lib/leads/record-handoff.ts`).

---

## 4. CRM segment

**Owns:** panel firms — accounts, territories, claims/holds, SLA, outcomes, billing status, `/portal/` link. **Does not own:** firms not yet on the panel. **No new graph** — wrap workers with a named registry + diagram.

### Cockpit routes/components (to move to `/cockpit/crm/`)
- `app/cockpit/firms/page.tsx` + `components/FirmsDirectoryClient.tsx`.
- No `app/cockpit/firms/[id]/` route exists yet — net-new.

### Portal routes
- `app/portal/page.tsx` (`resolveServerPortalSession`), `app/portal/PortalClient.tsx`.

### API routes
- Portal: `app/api/portal/auth/{request-otp,verify-otp,logout}/route.ts`, `.../matters/route.ts`, `.../matters/[id]/stage/route.ts`, `.../dossier/[id]/route.ts`, `.../claim/route.ts`, `.../seo-actions/route.ts`.
- Cockpit CRM admin: `app/api/cockpit/firms/route.ts`, `.../firms/[id]/compliance/route.ts`.
- Public/handoff: `app/api/solicitor-demand/route.ts`, `app/api/solicitor-application/route.ts`, `.../verify/route.ts` — see §8.

### Workers (deterministic set — wrap, don't rewrite)
- `crm-dispatch-worker.ts`
- `sla-watchdog-worker.ts`
- `unclaimed-matter-alert-worker.ts`
- `sra-practising-watchdog-worker.ts`
- `territorial-supply-balancer-worker.ts`

### Lib modules
- `lib/security/portal-auth.ts` — `resolveServerPortalSession`, OTP, `solicitor_panel` auth.
- From `lib/leads/*` (candidates to move to `lib/crm/*`): `partner-firm.ts`, `firm-name.ts`, `firm-metrics.ts`, `crm-loader.ts`, `crm-list-query.ts`, `crm-types.ts`.
- Shared with Leads (keep under `lib/leads/`): `claim-hold.ts`, `working-days.ts`, `record-handoff.ts`.
- `lib/agentic-engine/tools/territorial-tools.ts`.

### Supabase tables
- Owned: `solicitor_panel`, `solicitor_applications`.
- Shared with Leads: `lead_claims`, `lead_events` (CRM reads both; writes via claim/stage/release).

### Scheduled jobs
- `.github/workflows/sla-watchdog-cron.yml`, `.github/workflows/b2b-supply-watchdogs.yml`.
- `app/api/cron/{sla-watchdog,sra-watchdog,supply-balancer}/route.ts`.

### Scripts
- `scripts/watchdog/sla-watchdog.mjs`, `scripts/portal/provision-firm.ts`.

### Public For-Solicitors page (Outreach → CRM handoff)
- `app/for-solicitors/page.tsx`, `.../ForSolicitorsClient.tsx`.
- Writes `solicitor_applications` via `app/api/solicitor-application/*`.

---

## 5. Outreach segment (net-new)

**Owns:** prospect firms not yet on the panel. **Hard rule:** no employee PII in payloads.

### Existing today
- **Nothing.** Grep for `outreach|prospect|cold.?email` found no matching code. No `/cockpit/outreach/` route, no prospect table.

### Reusable primitives
- SRA verification: `lib/agentic-engine/workers/sra-practising-watchdog-worker.ts` exports `normalizeSraNumber`, `mapCompaniesHouseStatus`, `mapSraRegisterStatus`. Private helpers `fetchSraRegisterStatus`, `fetchSraPublicRegisterFallback`, `fetchCompaniesHouseStatus`, `fetchCompaniesHousePublicFallback` must be re-exported for the `verify_sra_status` node.
- Email client: `lib/resend.ts` (lazy-init Resend proxy).
- **Missing:** unsubscribe handler, suppression list. Both must be built for cold-email compliance.
- Compliance guards: `guardrails/sra-boundary-guard.ts`, `cap-code-claims-guard.ts`, `anti-ai-quality-guard.ts` (duplicate at `agents/anti-ai-quality-guard.ts` — see §8).
- Panel-terms doc: `docs/compliance/sra-rule-5-1-panel-addendum.md` — binding SRA Rule 5.1 addendum between Digitally Swift Ltd and panel firms.

### To build
- Graph: `lib/agentic-engine/langgraph/outreach/outreach-graph.ts`, `.../state.ts`. Nodes: `load_prospect`, `verify_sra_status`, `score_fit`, `draft_message` (LLM), `compliance_gate`, `human_approval` (`interrupt()`), `send_and_log` (behind feature flag), `await_reply`.
- Tables: `outreach_prospects`, `outreach_messages` (migration, RLS service-role only).
- Routes: `app/cockpit/outreach/**`, including `prospects/[id]/`.
- Producers: `outreach.applied` handshake on application submit.
- Consumers: `leads.supply_gap`, `crm.coverage_changed`.

---

## 6. Shared: Overview (`/cockpit/`)

**Target:** action inbox only, cards from each segment's own API.

### Current sections in `OverviewClient.tsx`
1. Header + **"Prepare Next Guide"** → moves to `/cockpit/content/`.
2. **AI Gateway Watchdog · Live AI Provider Health** → `/cockpit/system/`.
3. Recent provider failover alerts strip → `/cockpit/system/`.
4. **Active Background Work** (`LiveJobTracePanel`) → `/cockpit/system/`.
5. **New Guides Ready for Review** → `/cockpit/content/`.
6. **SEO Optimisations Pending** → `/cockpit/seo/`.
7. **`VisualWorkflowDiagram`** (hardcoded Loop A/B/3) → `/cockpit/map/`.
8. **Recent Job Executions** → `/cockpit/system/`.
9. **Token & Model Ledger (30d)** + **Inspect Memory Vault** → `/cockpit/system/`.

### APIs the Overview calls today (will slim down to per-segment "inbox count" calls)
- `GET /api/cockpit/ai-health/`
- `GET /api/cockpit/workflow-map/`
- `GET /api/portal/seo-actions/`

---

## 7. Shared: System (`/cockpit/system/`)

### Current files
- `app/cockpit/jobs/[id]/page.tsx` (no index page) → `/cockpit/system/`.
- `app/cockpit/memory/page.tsx` + `components/MemoryVaultClient.tsx` → `/cockpit/system/memory/`.
- `app/cockpit/analytics/page.tsx` + `AnalyticsClient.tsx` → **stays at `/cockpit/analytics/`** per brief.

### Infrastructure
- AI provider health: `lib/ai/model-registry.ts` (`AiProviderAlert`, `AiProviderHealthReport`), probe at `/api/cockpit/ai-health/`.
- `cockpit_jobs` table: `supabase/migrations/20261214_cockpit_jobs.sql`. Columns inc. `id, job_type, title, slug, branch_name, pr_number, status, current_step, steps_log(jsonb), github_run_id, github_run_url, preview_url, provider_requested, provider_used, tokens_in, tokens_out, estimated_cost_usd, error_message, metadata(jsonb), created_by, created_at, updated_at, completed_at`. **`job_type` has a CHECK constraint fixed to five values** — restructure needs either a widening ALTER or an enum-drop; see §8.
- LangGraph checkpointer: `lib/agentic-engine/langgraph/checkpointers/supabase-checkpointer.ts` writes `langgraph_checkpoints`, `langgraph_checkpoint_writes`. Preserves `checkpoint_ns` (safe for multi-segment).
- Handshake infra: **does not exist**. No name collisions on `segment_handshakes`, `segment_outbox`.

### Shared diagram component
- `app/cockpit/components/VisualWorkflowDiagram.tsx` — props `{ heading, subheading, stages: VisualWorkflowStage[], activeStageId? }`, where `VisualWorkflowStage = { id, stepNumber, title, subtitle, kind: 'code'|'llm'|'human', reads, writes, handsOffTo, plainEnglish, badgeText? }`. Stages currently hand-authored; no mermaid consumption yet.
- `app/cockpit/components/LiveJobTracePanel.tsx` — confirmed.
- `@langchain/langgraph` version: **`^1.8.0`** — `compiledGraph.getGraph().drawMermaid()` is available. Safe to generate diagrams.

---

## 8. Ambiguous items — owner decisions required before Phase 1

Each row has a **Recommended** resolution. Please confirm or redirect each one.

| # | Item | Options | Recommended |
|---|---|---|---|
| A | `lead_claims` table ownership | Leads-owned / CRM-owned / Co-owned | **Co-owned, with named rule.** 15 files touch this table (grep confirmed). Leads writes claim-time rows (via `claim-hold.ts`, `/api/portal/claim`); CRM owns lifecycle (SLA, stage, release). Schema stays in `supabase/migrations/`, not under either segment folder. **Enforcement rule: any PR that migrates `lead_claims` must name both the Leads worker and the CRM worker as reviewers in the PR description.** Co-ownership without a review rule is how schema fights start. |
| B | `sla-watchdog-worker.ts` + cron | Leads / CRM | **CRM.** Watches SLAs the panel firm is on the hook for. |
| C | `unclaimed-matter-alert-worker.ts` | Leads / CRM | **CRM.** Alerts panel firms; reads `solicitor_panel`. |
| D | `no-match-followup` cron + `no-match-selection.ts` | Leads / Outreach | **Leads** (closes the enquiry loop; feeds `leads.supply_gap` to Outreach but owns the DB side). |
| E | `lib/leads/{partner-firm,firm-name,firm-metrics,crm-loader,crm-list-query,crm-types}.ts` | Stay under `lib/leads/` / move to `lib/crm/` | **Revised: direction right, timing wrong. Defer moves to Phase 2's CRM worker, not Phase 1 foundation.** The stashed `feat/crm-phase1` WIP (stash@{0}) modifies `lib/leads/triage-contract.ts` and related files. Doing a 6-file rename during foundation creates a rename+modify conflict `git` cannot resolve cleanly against that stash. Phase 1 creates an empty `lib/crm/` directory and the segment registry only. The actual file moves ride with the CRM worker in Phase 2, where they're co-located with the import-site updates. |
| F | `app/cockpit/firms/` existing route | Delete / Redirect to `/cockpit/crm/firms/` / Keep as alias | **Redirect** (preserves any bookmarks; done with `redirect()` in the old `page.tsx`). |
| G | `app/for-solicitors/` submission API (`/api/solicitor-application/*`) | Outreach / CRM | **Revised: CRM owns it end-to-end.** Splitting write/read across two segments for one transactional endpoint is a distributed-monolith move. The SRA-number format check, duplicate-firm guard and insurance-evidence rules are the same code regardless of how the applicant arrived. **Outreach's responsibility ends when the prospect clicks the application link.** CRM owns the API, the `solicitor_applications` table, and promotion-to-panel. Outreach emits `outreach.applied` with the prospect id so CRM can backfill `solicitor_applications.outreach_prospect_id` on intake (new nullable FK column — tracked under row K's migration since it's additive). |
| H | `app/cockpit/analytics/` placement | Top-level `/cockpit/analytics/` / under System | **Top-level** per brief. |
| I | Memory vault | Single store under System / Split SEO/Content | **Single store** under `/cockpit/system/memory/` with filter chips by source segment. The archive is flat `.md` today; splitting is premature. |
| J | `synthetic-canary-worker.ts` + `synthetic-canary-cron.yml` | SEO / Leads / System | **System, with hard rule.** It's a platform-health probe used by both lead ingestion and SEO degradation. System owns the worker and the schedule. **Hard rule: segments cannot enqueue canary runs directly.** They subscribe to results via a new handshake `system.canary_result` (adds to the catalogue — see below). Otherwise two segments racing to queue a canary gives you duplicate runs and flapping green/red on the dashboard. |
| K | `cockpit_jobs.job_type` CHECK constraint | Drop the enum (rely on new `segment` column + free-text `job_type`) / Extend enum for `OUTREACH_*` / `CRM_*` | **Revised: EXTEND the enum, do not drop it.** `job_type` is a discriminated union the code branches on at `app/api/cockpit/jobs/[id]/route.ts:41,48,91`, `.../resume/route.ts:56`, `cockpit-jobs-service.ts:132,770`, `JobDetailClient.tsx:99`, `LiveJobTracePanel.tsx:492`. Dropping the check lets a typo silently land. Migration adds the new values (`CRM_DISPATCH`, `CRM_SLA_SWEEP`, `CRM_SRA_CHECK`, `CRM_SUPPLY_REBALANCE`, `OUTREACH_DRAFT`, `OUTREACH_SEND`, `OUTREACH_FOLLOWUP`, `OUTREACH_CANARY`) AND adds the `segment` column for partition-key filtering. Both; not either. |
| L | Duplicate `anti-ai-quality-guard.ts` (in `guardrails/` and `agents/`) | Canonicalise to `guardrails/` and delete `agents/` copy / Leave both | **Revised again: leave both.** On inspection the `agents/` file is an 8-line back-compat shim that re-exports from `guardrails/`, with a comment explaining the move. `lib/agentic-engine/index.ts:44` re-exports through the shim. There is no logic duplication to reconcile — only a labelled indirection. Touching it during a restructure risks a barrel-export conflict for no architectural gain. Defer deletion to a standalone housekeeping PR when nothing else is in flight. **Precursor PR is cancelled.** |
| M | `services/seo-storage-service.ts` — writes `seo_topic_queue` (Content) AND `seo_autonomous_actions`/`seo_launch_cohorts` (SEO) | Split by table / Keep as shared data-access | **Keep as shared data-access.** Splitting a working service just moves the coupling; mark its file-header with which tables are per-segment so no worker reaches across. |
| N | `services/topic-gap-discovery.ts` | SEO / Content | **Content.** It produces Content's input (`seo_topic_queue` rows). SEO still reads via `seo.gap_topic` handshake. |
| O | `app/api/cockpit/workflow-map/route.ts` aggregator | Split by segment / Shared | **Shared under System** (remains a cross-segment aggregator). Phase 4 replaces its role with per-segment inbox APIs; this stays as a backwards-compat endpoint until Phase 4. |
| P | `legal-compliance-auditor-agent.ts`, `statutory-auditor-agent.ts`, `cap-code-claims-guard.ts`, `sra-boundary-guard.ts` | Content-owned / Shared | **Shared primitives** (keep paths as-is). Content defines the compliance gate wiring; Outreach imports the same guards. |
| Q | `adversarial-cro-agent.ts` + `experiment_events` + `app/api/cron/ab-digest|evaluate-ab-winner` | SEO / Content / CRO standalone | **SEO.** It runs page-level title/meta/FAQ experiments; CRO is a method, not a segment. |
| R | `services/telemetry-reconciliation.ts` + `tools/telemetry-tools.ts` reading `settlement_outcomes` | SEO / CRM | **Shared.** Settles the SEO outcomes ledger using CRM-owned data. No cross-segment writes; reads only. Document in file header. |
| S | `lib/security/portal-auth.ts` (`resolveServerPortalSession`) | CRM / System / stay in `lib/security/` | **Stay in `lib/security/`.** Cross-cutting auth code does not belong under a segment folder. CRM imports; the file stays where it is. Added so the Phase 2 CRM worker knows this file is not in its "owns" list. |
| T | `app/api/cockpit/workflow-map/editorial/route.ts` scope | Content-only / Allow SEO decisions through same endpoint for convenience | **Content-only.** This is the single cockpit→Graph 2 action endpoint. SEO decisions go through the SEO opportunities API, not this one, even if it's convenient. Mission-creep on action endpoints is how segments re-couple. Add a file-header comment stating the boundary. |
| U | Handshake back-pressure | No limit (pending at current volume) / Add `maxBatch` and clip-logging | **Add `maxBatch` and clip-logging in Phase 1.** At current volume (4 leads, 0 firms) nothing clips, but `crm.claim_outcome` can fire in bursts. `claimHandshakes()` accepts `maxBatch`, logs when it clips, and `/cockpit/system/handshakes/` surfaces pending depth per `kind`. No Redis, no queue — just make the clip visible. |
| V | Handshake timestamps + UI timezone | `timestamptz` + Europe/London rendering / Naive timestamps | **`timestamptz` on every column (already in brief); UI renders via existing `lib/leads/london-time.ts`.** Not a question so much as a Phase 1 checklist item — flagged so the Phase 1 worker doesn't miss it. |

### Handshake catalogue addition from this re-review

| Kind | From → To | Trigger | Payload | Consumer action |
|---|---|---|---|---|
| `system.canary_result` | System → SEO, Leads | Every canary run | run_id, started_at, ended_at, status (`green` / `red`), per-step timings, error (if red) | SEO: factors into degradation-watchdog priority. Leads: factors into `/cockpit/leads/` health strip. Neither segment can trigger a canary; this is read-only subscription. |

---

## 9. Hard rules re-confirmed by the inventory

- **No lead write before OTP verify.** Confirmed at `app/api/lead/route.ts:97–121` and `app/api/leads/submit/route.ts:61–77`. Preserve verbatim.
- **No new LangGraph for CRM.** Existing worker set stays deterministic; wrap with a named registry + diagram only.
- **No change to public `app/guides/**`, calculators, or statutory figures** in this restructure.
- **No Vercel cron changes.** All scheduled jobs stay in `.github/workflows/`.
- **Outreach receives no employee PII.** `leads.supply_gap` carries counts and postcode area only.

---

## Next step

**Owner sign-off required** on §8 (rows A–V) before Phase 1 foundation work begins.

The user has instructed the orchestrator to proceed with the revised recommendations above. The revisions (K, G, E, A, J, L) replace the original Phase 0 defaults, and S–V are net-new.

Execution order from this point:
1. **Phase 1 foundation** on this branch: `lib/cockpit/segments/registry.ts`, grouped sidebar, empty route skeletons, redirect stubs, `segment_handshakes` migration, `lib/cockpit/handshakes/` (contracts, `emitHandshake()`, `claimHandshakes({maxBatch})`), **extend** `cockpit_jobs.job_type` CHECK + add `segment` column (row K revised), `/cockpit/system/handshakes/` with pending-depth-by-kind view, plus `system.canary_result` contract. Gate: `npx tsc --noEmit`, `npm run check:links`.
2. **Decide on `stash@{0}`.** The stashed CRM Phase 1/2 WIP (20 files) is independent of this restructure. Options: (a) land it as its own PR off `main` first, then rebase this branch; (b) pop it onto this branch as a separate commit before Phase 2. Recommend (a). Owner call before Phase 2 branches off.
3. Phases 2–4 unchanged.

No feature code has been written yet. Only this document exists on branch `feat/cockpit-restructure`.
