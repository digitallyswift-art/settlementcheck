-- ─── SettlementCheck Cockpit Live Job & Execution Trace Table ─────────────────
-- Tracks every Cockpit-triggered or scheduled workflow action (Graph 2 Draft,
-- Graph 2 Revision, Graph 1 Scan, GSC Discovery, Outcomes Sync) with real-time
-- step-by-step progress (`steps_log`), token usage, and explicit failure reasons.

create table if not exists cockpit_jobs (
  id                 uuid primary key default gen_random_uuid(),
  job_type           text not null check (
    job_type in (
      'GRAPH2_DRAFT',
      'GRAPH2_REVISE',
      'GRAPH1_SCAN',
      'GSC_DISCOVER',
      'OUTCOMES_SYNC'
    )
  ),
  title              text not null,
  slug               text,
  branch_name        text,
  pr_number          integer,
  status             text not null default 'QUEUED' check (
    status in ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'TIMED_OUT')
  ),
  current_step       text,
  steps_log          jsonb not null default '[]'::jsonb,
  github_run_id      bigint,
  github_run_url     text,
  preview_url        text,
  provider_requested text,
  provider_used      text,
  tokens_in          integer not null default 0,
  tokens_out         integer not null default 0,
  estimated_cost_usd numeric(10,5) not null default 0,
  error_message      text,
  metadata           jsonb not null default '{}'::jsonb,
  created_by         text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  completed_at       timestamptz
);

create index if not exists idx_cockpit_jobs_status_created
  on cockpit_jobs (status, created_at desc);

create index if not exists idx_cockpit_jobs_slug_created
  on cockpit_jobs (slug, created_at desc);

alter table cockpit_jobs enable row level security;

drop policy if exists "Service role full access on cockpit_jobs" on cockpit_jobs;
create policy "Service role full access on cockpit_jobs"
  on cockpit_jobs
  for all
  to service_role
  using (true)
  with check (true);
