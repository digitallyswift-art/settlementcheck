-- ─── Reconcile live seo_autonomous_actions with the schema the code writes ───
-- Production drifted from 20261017_autonomous_seo_logs.sql: the table pre-existed, so
-- `create table if not exists` never added the JSONB package columns. Every
-- SeoStorageService.persistRun() upsert (and Cockpit persistRecordToSupabase) has been
-- rejected by PostgREST for unknown columns, so no Graph 1 package was ever stored.
-- The status check also lacked the CANARY / PERMANENT / ROLLED_BACK lifecycle states.
--
-- Idempotent and additive only: no data is dropped or rewritten.

alter table if exists public.seo_autonomous_actions
  add column if not exists contextual_link_snippet text not null default '',
  add column if not exists seo_brief jsonb not null default '{}'::jsonb,
  add column if not exists copy_package jsonb not null default '{}'::jsonb,
  add column if not exists statutory_audit jsonb not null default '{}'::jsonb,
  add column if not exists anti_ai_quality jsonb not null default '{}'::jsonb;

alter table if exists public.seo_autonomous_actions
  drop constraint if exists seo_autonomous_actions_status_check;

alter table if exists public.seo_autonomous_actions
  add constraint seo_autonomous_actions_status_check
  check (status in ('STAGED', 'VALIDATED', 'CANARY', 'APPLIED', 'PERMANENT', 'ROLLED_BACK', 'REJECTED'));

-- Ask PostgREST to reload its schema cache so the new columns are writable immediately
notify pgrst, 'reload schema';
