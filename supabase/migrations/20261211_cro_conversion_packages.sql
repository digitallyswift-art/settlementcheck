-- ─── Persistent Conversion Improvement Packages (CRO Agent Fleet) ─────────────
-- Stores statistically gated ConversionImprovementPackage records across cold starts.

create table if not exists cro_conversion_packages (
  id               text primary key,
  target_route     text not null,
  target_component text not null,
  category         text not null,
  status           text not null default 'STAGED' check (status in ('STAGED', 'APPLIED', 'REJECTED', 'CANARY_OBSERVATION')),
  payload          jsonb not null default '{}'::jsonb,
  staged_at        timestamptz not null default now(),
  applied_at       timestamptz,
  updated_at       timestamptz not null default now()
);

create index if not exists idx_cro_conversion_packages_status
  on cro_conversion_packages (status);

create index if not exists idx_cro_conversion_packages_staged_at
  on cro_conversion_packages (staged_at desc);

alter table if exists cro_conversion_packages enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where policyname = 'service_role_all_cro_conversion_packages') then
    create policy service_role_all_cro_conversion_packages on cro_conversion_packages for all to service_role using (true) with check (true);
  end if;
end $$;
