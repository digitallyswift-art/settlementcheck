-- ─── Graph 2: Research & New Page Publisher — Shared Memory Hub Tables ──────
-- Bridges Graph 1 ("Missing topic" handoffs) -> Graph 2 -> Human Sign-Off PR ->
-- Dedicated New-Page Launch Cohorts (Day 0, 7, 14, 28 graduation, 60 ROI).
--
-- Keeps new unindexed guides isolated from `SeoOutcomesLedger`'s existing-page
-- position-delta regression checks until Day 28 graduation.

-- 1. Topic Queue & Graph 1 <-> Graph 2 State Machine
create table if not exists seo_topic_queue (
  id                   text primary key default gen_random_uuid()::text,
  slug                 text not null unique,
  primary_query        text not null,
  supporting_queries   jsonb not null default '[]'::jsonb,
  source               text not null check (source in ('graph1_gap', 'gsc_unmapped', 'forum_demand', 'manual')),
  fallback_route       text,
  route_fit_score      numeric(4,3),
  impressions_28d      integer not null default 0,
  clicks_28d           integer not null default 0,
  lead_value_score     numeric(8,2) not null default 1.00,
  priority_score       numeric(10,2) not null default 0,
  status               text not null default 'QUEUED' check (
    status in (
      'QUEUED',
      'IN_PROGRESS',
      'DUPLICATE_REDIRECT_G1',
      'AWAITING_SIGN_OFF',
      'PUBLISHED',
      'HUMAN_REJECTED'
    )
  ),
  duplicate_of_route   text,
  overlap_score        numeric(4,3),
  suppressed_until     timestamptz,
  pr_url               text,
  pr_number            integer,
  agent_base_sha       text,
  run_id               text,
  decision_reason      text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create index if not exists idx_seo_topic_queue_status_priority
  on seo_topic_queue (status, priority_score desc);

create index if not exists idx_seo_topic_queue_suppressed_until
  on seo_topic_queue (suppressed_until);

-- 2. New-Page Launch Cohorts (Day 0 -> 7 -> 14 -> 28 Graduation -> 60 Commercial ROI)
create table if not exists seo_launch_cohorts (
  id                     text primary key default gen_random_uuid()::text,
  topic_queue_id         text references seo_topic_queue(id) on delete set null,
  slug                   text not null unique,
  canonical_url          text not null unique,
  primary_query          text not null,
  archetype              text not null default 'scenario_guide',
  embedded_tool          text,
  word_count             integer not null default 0,
  pr_url                 text,
  agent_base_sha         text,
  merged_sha             text,
  human_edit_distance    numeric(5,3) not null default 0,
  published_at           timestamptz not null default now(),

  -- Cohort lifecycle
  cohort_status          text not null default 'INCUBATING' check (
    cohort_status in ('INCUBATING', 'INDEX_ALERT', 'GRADUATED_TO_G1', 'ARCHIVED')
  ),
  graduated_at           timestamptz,

  -- Longitudinal snapshots (real Day 0 = unindexed, 0 impressions, 0 clicks)
  day7_indexed           boolean,
  day7_impressions       integer,
  day7_position          numeric(6,2),
  day7_checked_at        timestamptz,

  day14_indexed          boolean,
  day14_impressions      integer,
  day14_clicks           integer,
  day14_position         numeric(6,2),
  day14_checked_at       timestamptz,

  day28_impressions      integer,
  day28_clicks           integer,
  day28_position         numeric(6,2),
  day28_calc_starts      integer,
  day28_leads            integer,
  day28_checked_at       timestamptz,

  day60_impressions      integer,
  day60_clicks           integer,
  day60_position         numeric(6,2),
  day60_calc_starts      integer,
  day60_leads            integer,
  day60_checked_at       timestamptz,

  learning_distilled     boolean not null default false,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

create index if not exists idx_seo_launch_cohorts_status
  on seo_launch_cohorts (cohort_status, published_at desc);

-- 3. Enable Row Level Security (strict service-role only, consistent with 20261018_enable_rls_all_tables.sql)
alter table seo_topic_queue enable row level security;
alter table seo_launch_cohorts enable row level security;

drop policy if exists "Service role full access on seo_topic_queue" on seo_topic_queue;
create policy "Service role full access on seo_topic_queue"
  on seo_topic_queue
  for all
  to service_role
  using (true)
  with check (true);

drop policy if exists "Service role full access on seo_launch_cohorts" on seo_launch_cohorts;
create policy "Service role full access on seo_launch_cohorts"
  on seo_launch_cohorts
  for all
  to service_role
  using (true)
  with check (true);
