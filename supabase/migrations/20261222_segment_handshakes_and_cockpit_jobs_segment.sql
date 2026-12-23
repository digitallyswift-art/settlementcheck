-- ─── SettlementCheck Cockpit Phase 1 — Segment Handshakes & Job Partition ─────
-- Foundation for the five-segment cockpit (SEO, Content, Leads, CRM, Outreach)
-- plus shared Overview and System areas. See docs/cockpit/segment-inventory.md.
--
-- This migration is additive only:
--   1. New table `segment_handshakes` — the transactional outbox between segments.
--   2. New column `cockpit_jobs.segment` — partition key for /cockpit/system/.
--   3. Extend `cockpit_jobs.job_type` CHECK to include CRM_* and OUTREACH_*
--      values. The existing CHECK is dropped and re-added because PostgreSQL has
--      no "add value" syntax for check constraints (unlike enum types).
--   4. New column `solicitor_applications.outreach_prospect_id` — nullable FK
--      for the Outreach → CRM handshake (row G of the inventory). The FK target
--      table `outreach_prospects` does not exist yet, so the column is a plain
--      uuid for now; Phase 3 adds the referential constraint.
--
-- Hard rules preserved:
--   • RLS on every new table, service_role only (matches 20261018_enable_rls_all_tables.sql).
--   • Idempotent (create table if not exists, alter table add column if not exists).
--   • timestamptz on every timestamp column.
--   • No existing column is widened or retyped. No existing row is touched.
--
-- Rollback note: dropping `segment_handshakes` cascades to its indexes only. The
-- `cockpit_jobs.segment` column can be dropped safely. Reverting the job_type
-- CHECK requires first ensuring no rows carry the new values.

-- ─── 1. segment_handshakes: the transactional outbox ─────────────────────────

create table if not exists public.segment_handshakes (
  id                 uuid primary key default gen_random_uuid(),
  kind               text not null,
  from_segment       text not null,
  to_segment         text not null,
  payload            jsonb not null,
  idempotency_key    text not null,
  status             text not null default 'pending'
                     check (status in ('pending', 'accepted', 'rejected', 'done', 'failed')),
  reject_reason      text,
  producer_job_id    uuid,
  consumer_job_id    uuid,
  created_at         timestamptz not null default now(),
  accepted_at        timestamptz,
  done_at            timestamptz,

  -- Validation outcome when the consumer's typed contract rejects the payload.
  -- Non-null only when status = 'failed'. Captures the error so no handshake
  -- is silently dropped (engineering-standards §9, no silent fallbacks).
  validation_error   text,

  constraint segment_handshakes_idempotency_unique unique (idempotency_key)
);

-- Pending-depth-by-kind query powers /cockpit/system/handshakes/.
create index if not exists idx_segment_handshakes_pending_by_kind
  on public.segment_handshakes (kind, created_at desc)
  where status = 'pending';

-- Consumer-side claim query: pick the oldest N pending for a to_segment.
create index if not exists idx_segment_handshakes_claim
  on public.segment_handshakes (to_segment, status, created_at)
  where status = 'pending';

-- UI filtering and audit trail.
create index if not exists idx_segment_handshakes_status_created
  on public.segment_handshakes (status, created_at desc);

alter table public.segment_handshakes enable row level security;

drop policy if exists "Service role full access on segment_handshakes" on public.segment_handshakes;
create policy "Service role full access on segment_handshakes"
  on public.segment_handshakes
  for all
  to service_role
  using (true)
  with check (true);

comment on table public.segment_handshakes is
  'Transactional outbox for cross-segment messaging. Producers write; consumers claim with FOR UPDATE SKIP LOCKED. Service role only. See docs/cockpit/segment-inventory.md §8 and lib/cockpit/handshakes/contracts.ts for the typed catalogue.';

-- ─── 2. cockpit_jobs.segment: partition key ──────────────────────────────────

alter table public.cockpit_jobs
  add column if not exists segment text;

create index if not exists idx_cockpit_jobs_segment_created
  on public.cockpit_jobs (segment, created_at desc);

comment on column public.cockpit_jobs.segment is
  'One of: seo | content | leads | crm | outreach | system. NULL for legacy rows written before this migration. New writes must set it.';

-- ─── 3. cockpit_jobs.job_type: extend CHECK for CRM and Outreach ─────────────
-- The existing check only allows five Graph 1 / Graph 2 values. Extending it so
-- new workers type-safely slot in without a second migration later.
--
-- See docs/cockpit/segment-inventory.md row K: we keep the discriminated union
-- rather than dropping the enum, because 7+ call sites branch on job_type
-- (routes, resume, UI panels). A dropped check lets typos ship silently.

alter table public.cockpit_jobs
  drop constraint if exists cockpit_jobs_job_type_check;

alter table public.cockpit_jobs
  add constraint cockpit_jobs_job_type_check
  check (
    job_type in (
      -- Existing: Graph 1 (SEO) and Graph 2 (Content).
      'GRAPH2_DRAFT',
      'GRAPH2_REVISE',
      'GRAPH1_SCAN',
      'GSC_DISCOVER',
      'OUTCOMES_SYNC',
      -- Added for CRM deterministic worker set.
      'CRM_DISPATCH',
      'CRM_SLA_SWEEP',
      'CRM_SRA_CHECK',
      'CRM_SUPPLY_REBALANCE',
      'CRM_UNCLAIMED_ALERT',
      -- Added for Outreach graph.
      'OUTREACH_DRAFT',
      'OUTREACH_SEND',
      'OUTREACH_FOLLOWUP',
      -- Added for System (canary subscriber model, row J of inventory).
      'SYSTEM_CANARY'
    )
  );

-- ─── 4. solicitor_applications.outreach_prospect_id (row G) ──────────────────
-- Null FK: Outreach prospects table arrives in Phase 3. CRM owns the
-- application API end-to-end; this column lets CRM link an application back to
-- the Outreach prospect that led to it, when the `outreach.applied` handshake
-- fires. Nullable because applications may arrive without a prior Outreach
-- touch (direct sign-up from /for-solicitors/).

alter table public.solicitor_applications
  add column if not exists outreach_prospect_id uuid;

create index if not exists idx_solicitor_applications_outreach_prospect
  on public.solicitor_applications (outreach_prospect_id)
  where outreach_prospect_id is not null;

comment on column public.solicitor_applications.outreach_prospect_id is
  'Nullable link to outreach_prospects.id (table added in Phase 3). CRM backfills on receiving outreach.applied handshake.';
