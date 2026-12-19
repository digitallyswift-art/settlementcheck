-- ─── No-match follow-up (day-5 "no solicitor found" email) ───────────────────
-- 1. Idempotency marker: set once the day-5 email has been sent.
alter table leads add column if not exists no_match_email_sent_at timestamptz;

-- 2. Nationwide offers: one 'offered' row per active panel firm, first claim wins.
alter table lead_claims drop constraint if exists lead_claims_status_check;
alter table lead_claims add constraint lead_claims_status_check
  check (status in ('locked', 'offered', 'claimed', 'dispatched_pms', 'contacted', 'expired', 'released'));
