-- CRM Phase 2: portal outcomes (instructed / completed / lost) and firm stage events.
-- Review, then apply in the Supabase SQL editor BEFORE deploying Phase 2 code.
-- Safe to run more than once.

-- 1. Outcome columns on leads
alter table public.leads
  add column if not exists outcome    text,
  add column if not exists outcome_at timestamptz;

alter table public.leads drop constraint if exists leads_outcome_check;
alter table public.leads add constraint leads_outcome_check check (
  outcome is null or outcome in ('instructed', 'completed', 'lost')
);

alter table public.leads drop constraint if exists leads_outcome_pair_check;
alter table public.leads add constraint leads_outcome_pair_check check (
  (outcome is null) = (outcome_at is null)
);

-- 2. Extend lead_events.type check constraint with Phase 2 firm stage events
alter table public.lead_events drop constraint if exists lead_events_type_check;
alter table public.lead_events add constraint lead_events_type_check check (
  type in (
    'summary_sent',
    'firm_declined',
    'firm_accepted',
    'firm_conflict_cleared',
    'firm_contacted',
    'firm_instructed',
    'firm_completed',
    'note_added',
    'next_action_set',
    'lead_closed',
    'lead_reopened',
    'details_exported'
  )
);

-- 3. Composite index for tenant-scoped portal matter listing
create index if not exists lead_claims_panel_firm_id_created_at_idx
  on public.lead_claims (panel_firm_id, created_at desc)
  where panel_firm_id is not null;
