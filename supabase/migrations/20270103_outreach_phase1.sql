-- Solicitor outreach, Phase 1: prospects, messages and the suppression list.
-- Business contact data about law firms only. No employee data is stored here.
-- Review, then apply in the Supabase SQL editor. Safe to run more than once.
-- Phase 1 sends nothing. Sending (Phase 2) needs the FCA view, the sending subdomain and legal review first.

-- 1. Prospects: one row per SRA-regulated firm considered for outreach.
create table if not exists public.outreach_prospects (
  id                 uuid primary key default gen_random_uuid(),
  sra_org_id         text not null,
  firm_name          text not null,
  organisation_type  text not null,
  sra_status         text,
  region             text,
  website            text,
  contact_email      text,
  contact_type       text,
  score              integer,
  score_reasons      jsonb not null default '[]'::jsonb,
  eligible           boolean not null default false,
  ineligible_reason  text,
  status             text not null default 'new',
  touches            integer not null default 0,
  last_contacted_at  timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint outreach_prospects_sra_org_id_key unique (sra_org_id),
  constraint outreach_prospects_contact_type_check check (contact_type is null or contact_type in ('generic', 'named')),
  constraint outreach_prospects_status_check check (status in (
    'new', 'shortlisted', 'approved', 'skipped', 'contacted', 'replied', 'opted_out', 'bounced', 'signed_up')),
  constraint outreach_prospects_score_check check (score is null or (score >= 0 and score <= 100)),
  constraint outreach_prospects_touches_check check (touches >= 0 and touches <= 3),
  constraint outreach_prospects_firm_name_length_check check (char_length(firm_name) between 1 and 300)
);
create index if not exists outreach_prospects_status_score_idx
  on public.outreach_prospects (status, score desc nulls last);
create index if not exists outreach_prospects_region_idx on public.outreach_prospects (region);

-- 2. Messages: one row per drafted or sent email in the 3-step sequence.
create table if not exists public.outreach_messages (
  id           uuid primary key default gen_random_uuid(),
  prospect_id  uuid not null references public.outreach_prospects(id) on delete restrict,
  step         integer not null,
  subject      text not null,
  body         text not null,
  approved_at  timestamptz,
  approved_by  text,
  sent_at      timestamptz,
  resend_id    text,
  outcome      text,
  created_at   timestamptz not null default now(),
  constraint outreach_messages_step_check check (step between 1 and 3),
  constraint outreach_messages_outcome_check check (outcome is null or outcome in (
    'delivered', 'bounced', 'replied', 'opted_out', 'complained')),
  constraint outreach_messages_one_per_step unique (prospect_id, step)
);
create index if not exists outreach_messages_prospect_idx on public.outreach_messages (prospect_id, step);

-- 3. Suppression: addresses and domains that must never be contacted again. Never deleted.
create table if not exists public.outreach_suppression (
  id          uuid primary key default gen_random_uuid(),
  value       text not null,
  kind        text not null,
  reason      text not null,
  created_at  timestamptz not null default now(),
  constraint outreach_suppression_kind_check check (kind in ('email', 'domain')),
  constraint outreach_suppression_reason_check check (reason in ('opt_out', 'bounce', 'complaint', 'manual')),
  constraint outreach_suppression_value_lower_check check (value = lower(btrim(value)) and char_length(value) between 3 and 320)
);
create unique index if not exists outreach_suppression_value_key on public.outreach_suppression (value);

create or replace function public.outreach_suppression_refuse_change() returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'outreach_suppression is permanent: % is not allowed', tg_op using errcode = 'P0001';
end $$;

drop trigger if exists outreach_suppression_refuse_update_delete on public.outreach_suppression;
create trigger outreach_suppression_refuse_update_delete before update or delete on public.outreach_suppression
  for each row execute function public.outreach_suppression_refuse_change();
drop trigger if exists outreach_suppression_refuse_truncate on public.outreach_suppression;
create trigger outreach_suppression_refuse_truncate before truncate on public.outreach_suppression
  for each statement execute function public.outreach_suppression_refuse_change();

-- 4. Server (service role) only.
alter table public.outreach_prospects enable row level security;
alter table public.outreach_messages enable row level security;
alter table public.outreach_suppression enable row level security;
revoke all on table public.outreach_prospects from public, anon, authenticated;
revoke all on table public.outreach_messages from public, anon, authenticated;
revoke all on table public.outreach_suppression from public, anon, authenticated;
