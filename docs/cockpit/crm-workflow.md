# CRM worker set — Phase 2 workflow

The CRM segment has no LangGraph. The five deterministic workers below make up
the panel firm lifecycle, run on their own crons, and talk to the rest of the
system through the segment handshake outbox (`segment_handshakes`).

Source of truth for the diagram at `/cockpit/crm/workflow/` is
`lib/crm/workflow-stages.ts`. The drift test at
`scripts/evals/crm-workflow-drift.ts` fails CI if a worker is added to
`lib/agentic-engine/workers/` that is not registered here, or if a registered
`modulePath`/`exportName` no longer resolves.

## Workers

| # | Worker | Path | Cron or trigger |
|---|---|---|---|
| 1 | crm-dispatch | `lib/agentic-engine/workers/crm-dispatch-worker.ts` | handshake `leads.verified` |
| 2 | sla-watchdog | `lib/agentic-engine/workers/sla-watchdog-worker.ts` | `.github/workflows/sla-watchdog-cron.yml` |
| 3 | unclaimed-matter-alert | `lib/agentic-engine/workers/unclaimed-matter-alert-worker.ts` | `.github/workflows/b2b-supply-watchdogs.yml` |
| 4 | sra-practising-watchdog | `lib/agentic-engine/workers/sra-practising-watchdog-worker.ts` | `.github/workflows/b2b-supply-watchdogs.yml` |
| 5 | territorial-supply-balancer | `lib/agentic-engine/workers/territorial-supply-balancer-worker.ts` | `.github/workflows/b2b-supply-watchdogs.yml` |
| 6 | crm-leads-verified-consumer | `lib/agentic-engine/workers/crm-leads-verified-consumer-worker.ts` | `.github/workflows/crm-leads-verified-consumer-cron.yml` |
| 7 | crm-outreach-applied-consumer | `lib/agentic-engine/workers/crm-outreach-applied-consumer-worker.ts` | handshake `outreach.applied` (polled) |

## Handshakes

CRM consumes:
- `leads.verified` (Leads → CRM) — confirms a firm has the enquiry, or flags it for a person and emails `OPS_ALERT_EMAIL`. Matching itself runs when the enquiry arrives.
- `outreach.applied` (Outreach → CRM) — backfills `solicitor_applications.outreach_prospect_id`.

CRM produces:
- `crm.claim_outcome` (CRM → Leads) — fired on accept, decline, hold expiry or outcome recorded.
- `crm.coverage_changed` (CRM → Outreach) — fired on territory edits (added, paused, removed).

Both producers use idempotency keys scoped to `(leadId|firmId, outcome|coverageState, timestamp)`
so retries never double-write.

## Data boundaries (row A, row S of inventory)

- `lead_claims` is co-owned with Leads. CRM writes claim lifecycle rows; Leads
  writes claim-time rows. Any schema migration on `lead_claims` requires both
  segment reviewers on the PR.
- `lib/security/portal-auth.ts` is **not** CRM-owned. Portal OTP and session
  logic stays in `lib/security/`; CRM imports it.

## What the diagram shows

Every stage on `/cockpit/crm/workflow/` is `kind: 'code'`. Nothing in this set
calls a model. The `badgeText` on each card shows the handshakes that worker
produces (or consumes, when it produces none).
