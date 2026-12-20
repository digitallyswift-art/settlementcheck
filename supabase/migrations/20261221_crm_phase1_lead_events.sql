-- CRM Phase 1: add-only lead history, closing and next action on leads.
-- Review, then apply in the Supabase SQL editor. Apply BEFORE deploying the code that reads these columns.
-- Safe to run more than once.

-- 1. New columns on leads
alter table public.leads
  add column if not exists closed_reason   text,
  add column if not exists closed_at       timestamptz,
  add column if not exists next_action     text,
  add column if not exists next_action_due date;

alter table public.leads drop constraint if exists leads_closed_reason_check;
alter table public.leads add constraint leads_closed_reason_check check (
  closed_reason is null or closed_reason in ('no_firm_found','employee_withdrew','unreachable','duplicate',
  'spam','consent_withdrawn','erased','conflict_no_alternative','own_solicitor','other'));

-- Set and cleared together. The note required for 'other' lives in lead_events, so the API enforces it.
alter table public.leads drop constraint if exists leads_closed_pair_check;
alter table public.leads add constraint leads_closed_pair_check check ((closed_reason is null) = (closed_at is null));

alter table public.leads drop constraint if exists leads_next_action_length_check;
alter table public.leads add constraint leads_next_action_length_check
  check (next_action is null or char_length(next_action) <= 200);
-- leads_created_at_idx (created_at desc) already exists: no new index on leads.

-- 2. lead_events (add-only)
create table if not exists public.lead_events (
  id            uuid primary key default gen_random_uuid(),
  lead_id       uuid not null references public.leads(id) on delete restrict,
  type          text not null,
  panel_firm_id uuid references public.solicitor_panel(id) on delete restrict,
  firm_name     text,
  actor         text not null,
  details       jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),
  constraint lead_events_type_check check (type in ('summary_sent','firm_declined','firm_accepted',
    'firm_contacted','note_added','next_action_set','lead_closed','lead_reopened','details_exported')),
  constraint lead_events_firm_name_length_check check (firm_name is null or char_length(firm_name) <= 200),
  constraint lead_events_actor_length_check check (char_length(actor) between 1 and 320)
);
create index if not exists lead_events_lead_id_created_at_idx on public.lead_events (lead_id, created_at);
create index if not exists lead_claims_lead_id_idx on public.lead_claims (lead_id);
create unique index if not exists lead_claims_one_accepted_per_lead_idx
  on public.lead_claims (lead_id)
  where status in ('claimed', 'dispatched_pms', 'contacted') and lead_id is not null;

alter table public.lead_events enable row level security;   -- no policies: server (service role) only
revoke all on table public.lead_events from public, anon, authenticated;

-- 3. Refuse every update, delete and truncate.
-- Single exception, for erasure requests only (docs/LEAD_DATA_REQUESTS_PROCEDURE.md): inside a transaction that ran
-- `set local sc.lead_events_erasure = 'on'`, details may be replaced with {"erased": true} and nothing else.
-- The truncate trigger is statement-level: NEW and OLD are only read inside the UPDATE branch, so it never touches them.
create or replace function public.lead_events_refuse_change() returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    if current_setting('sc.lead_events_erasure', true) = 'on'
       and new.id = old.id and new.lead_id = old.lead_id and new.type = old.type
       and new.actor = old.actor and new.created_at = old.created_at
       and new.panel_firm_id is not distinct from old.panel_firm_id
       and new.firm_name is not distinct from old.firm_name
       and new.details = '{"erased": true}'::jsonb then
      return new;
    end if;
  end if;
  raise exception 'lead_events is add-only: % is not allowed', tg_op using errcode = 'P0001';
end $$;

drop trigger if exists lead_events_refuse_update_delete on public.lead_events;
create trigger lead_events_refuse_update_delete before update or delete on public.lead_events
  for each row execute function public.lead_events_refuse_change();
drop trigger if exists lead_events_refuse_truncate on public.lead_events;
create trigger lead_events_refuse_truncate before truncate on public.lead_events
  for each statement execute function public.lead_events_refuse_change();
