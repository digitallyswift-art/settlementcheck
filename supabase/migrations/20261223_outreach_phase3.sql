-- Phase 3: Outreach graph tables (prospects, messages).
-- Contains only public business contact details for prospect firms.
-- Employee PII is strictly prohibited here (enforced by cockpit-handshakes-pii eval).

begin;

create table if not exists public.outreach_prospects (
  id                    uuid primary key default gen_random_uuid(),
  sra_number            text not null unique,
  firm_name             text not null,
  trading_name          text,
  website_url           text,
  contact_email         text,
  contact_phone         text,
  postcode_areas        text[] not null default '{}',
  practice_areas        text[] not null default '{}',
  firm_size             text,
  fit_score             integer,
  fit_score_breakdown   jsonb,
  stage                 text not null default 'new' check (stage in (
    'new','researching','ineligible','drafted','awaiting_approval',
    'approved','sent','replied','followed_up','applied','closed'
  )),
  sra_status            text,
  sra_status_checked_at timestamptz,
  source                text,
  demand_signals        jsonb,
  notes                 text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create index if not exists idx_outreach_prospects_stage
  on public.outreach_prospects(stage);
create index if not exists idx_outreach_prospects_postcode_areas
  on public.outreach_prospects using gin (postcode_areas);
create index if not exists idx_outreach_prospects_fit_score
  on public.outreach_prospects(fit_score desc nulls last)
  where stage in ('new','researching','drafted','awaiting_approval');

alter table public.outreach_prospects enable row level security;

drop policy if exists "service_role_all_outreach_prospects" on public.outreach_prospects;
create policy "service_role_all_outreach_prospects"
  on public.outreach_prospects
  for all
  to service_role
  using (true)
  with check (true);


create table if not exists public.outreach_messages (
  id                 uuid primary key default gen_random_uuid(),
  prospect_id        uuid not null references public.outreach_prospects(id) on delete cascade,
  direction          text not null check (direction in ('outbound','inbound')),
  channel            text not null default 'email' check (channel in ('email')),
  subject            text,
  body               text not null,
  from_identity      text,
  to_address         text,
  approved_by        text,
  approved_at        timestamptz,
  sent_at            timestamptz,
  resend_message_id  text,
  reply_to_message_id uuid references public.outreach_messages(id),
  compliance_report  jsonb,
  feature_flag_state text,
  send_status        text not null default 'drafted' check (send_status in (
    'drafted','approved','sent','suppressed_flag_off','bounced','failed'
  )),
  created_at         timestamptz not null default now()
);

create index if not exists idx_outreach_messages_prospect
  on public.outreach_messages(prospect_id, created_at desc);
create index if not exists idx_outreach_messages_send_status
  on public.outreach_messages(send_status)
  where send_status in ('approved','drafted');

alter table public.outreach_messages enable row level security;

drop policy if exists "service_role_all_outreach_messages" on public.outreach_messages;
create policy "service_role_all_outreach_messages"
  on public.outreach_messages
  for all
  to service_role
  using (true)
  with check (true);

comment on table public.outreach_prospects is
  'Prospect panel-firm records for the Outreach segment. Public business contact details only. No employee PII.';
comment on table public.outreach_messages is
  'Outbound/inbound outreach emails. send_status=suppressed_flag_off when OUTREACH_SEND_ENABLED is not true.';
comment on column public.outreach_messages.feature_flag_state is
  'Captured value of OUTREACH_SEND_ENABLED at send attempt time (audit trail).';

commit;
