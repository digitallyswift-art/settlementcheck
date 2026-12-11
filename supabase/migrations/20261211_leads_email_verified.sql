-- Idempotent catch-up migration for leads table extended columns
-- Apply in Supabase SQL editor: https://supabase.com/dashboard/project/<project-id>/sql

ALTER TABLE IF EXISTS leads
  ADD COLUMN IF NOT EXISTS email_verified   boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS practice_area    text DEFAULT 'settlement_agreement',
  ADD COLUMN IF NOT EXISTS postcode         text,
  ADD COLUMN IF NOT EXISTS postcode_region  text,
  ADD COLUMN IF NOT EXISTS postcode_lat     numeric,
  ADD COLUMN IF NOT EXISTS postcode_lng     numeric,
  ADD COLUMN IF NOT EXISTS partner_id       text,
  ADD COLUMN IF NOT EXISTS source_url       text,
  ADD COLUMN IF NOT EXISTS benchmark_data   jsonb;

CREATE INDEX IF NOT EXISTS leads_partner_id_idx ON leads (partner_id);
