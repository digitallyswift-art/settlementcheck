-- Complete idempotent catch-up migration for leads table
-- Apply in Supabase SQL editor: https://supabase.com/dashboard/project/<project-id>/sql

ALTER TABLE IF EXISTS leads
  ADD COLUMN IF NOT EXISTS first_name       text,
  ADD COLUMN IF NOT EXISTS phone            text,
  ADD COLUMN IF NOT EXISTS contact_time     text DEFAULT 'Morning',
  ADD COLUMN IF NOT EXISTS verdict          text,
  ADD COLUMN IF NOT EXISTS offer_amount     numeric(12,2),
  ADD COLUMN IF NOT EXISTS salary           numeric(12,2),
  ADD COLUMN IF NOT EXISTS months_service   integer,
  ADD COLUMN IF NOT EXISTS consent          boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS status           text NOT NULL DEFAULT 'new',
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
CREATE INDEX IF NOT EXISTS leads_status_idx ON leads (status);
CREATE INDEX IF NOT EXISTS leads_created_at_idx ON leads (created_at desc);

NOTIFY pgrst, 'reload schema';
