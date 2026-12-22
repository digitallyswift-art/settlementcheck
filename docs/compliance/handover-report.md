# Compliance and Security Handover Report

**Branch:** `chore/lead-compliance` (based on `origin/main` at `1de17a5`, with `5f2d80e` cherry-picked as `83e2a18`; not pushed, not merged)
**Date:** 22 December 2026
**Live Supabase project inspected (read-only):** `yhbnoajhawvcjeiufsfd.supabase.co`

## 1. Branch Base and Schema Compatibility Note

`chore/lead-compliance` was rebased onto `origin/main` (`1de17a5`) with only the docs commit `5f2d80e` cherry-picked on top. All columns required by Task B (`leads.id`, `leads.created_at`, `leads.closed_reason`, `leads.email_verified`, `lead_claims.lead_id`, `lead_claims.status`) are already present in `origin/main` (landed via PR `#36` / `20261221_crm_phase1_lead_events.sql` and `20261211_leads_email_verified.sql`) and confirmed present on the live database.

## 2. Changes Made (File by File)

| Task | File | Change |
|---|---|---|
| Base | `docs/LEAD_DATA_REQUESTS_PROCEDURE.md` | Cherry-picked `5f2d80e` onto `origin/main` (`83e2a18`). |
| Task A | `docs/compliance/otp-attempts-runbook.md` | New owner runbook for applying `supabase/migrations/20261115_add_otp_attempts.sql`, lock risk note, pre/post verification queries, 5-attempt lockout test steps, rollback SQL, and post-migration follow-up items. |
| Task B | `lib/leads/retention.ts` | New pure module exporting `subtractCalendarMonthsLondon`, `evaluateLeadRetention`, `buildRetentionReport`, `buildRetentionReportEmail`, and `HELD_BY_FIRM_STATUSES`. Report-only; zero DB/network/mutation code; zero personal data in output. |
| Task B | `app/api/cron/lead-retention/route.ts` | New report-only cron route enforcing `CRON_SECRET` Bearer auth (constant-time), paged reads via `fetchAllPaged` selecting only non-identifying columns (`id, created_at, closed_reason, email_verified` and `lead_id, status`), JSON report grouped into `due`, `dueButHeldByFirm`, `alreadyClosed`, and `unverified`, and optional owner email via `resend` to `LEADS_DIGEST_TO`. |
| Task B | `.github/workflows/lead-retention-cron.yml` | New weekly workflow (`0 8 * * 1`, Mondays 08:00 UTC) plus `workflow_dispatch` with `dry_run` input. Logs counts only. |
| Task B | `scripts/evals/lead-retention-evals.ts` | New deterministic unit and contract test suite (40 assertions) covering 24-month boundaries, 23m 30d, leap-day boundaries, BST/GMT Europe/London cutoff, all 5 firm-held claim statuses, closed/erased leads, unverified leads, zero-PII output check, HTTP 401 auth check, and static no-delete/no-update verification. |
| Task C | `docs/LEAD_DATA_REQUESTS_PROCEDURE.md` | Fixed PostgreSQL `regexp_replace` in section 5 step 2b to escape `\` and `&` in `firm_name` and added `'g'` flag; updated section 2 and section 5 comments to reflect live schema verification of `employee_waitlist`, `last_name`, and `raw_agreement_text`. |
| Task C | `docs/compliance/erasure-dry-run-runbook.md` | New owner dry-run runbook that seeds a synthetic test lead (`benchmark_data.is_test = true`), executes section 5 erasure inside `BEGIN ... ROLLBACK`, verifies post-scrub rows, and rolls back cleanly. |
| Task D | `docs/compliance/handover-report.md` | This handover report. |

No files outside the allowed ownership boundaries were created or edited.

## 3. Verification Performed

### Read-Only Live Schema Introspection

Because the configured `supabase_mcp` account did not list the SettlementCheck project (`yhbnoajhawvcjeiufsfd`), live schema metadata was read via a strictly read-only `GET /rest/v1/` (PostgREST OpenAPI specification) request against `https://yhbnoajhawvcjeiufsfd.supabase.co` using the read-only schema endpoint. Zero DDL and zero DML were executed.

- **`otp_codes` (7 live columns):** `id` (uuid, NOT NULL, `gen_random_uuid()`), `email` (text, NOT NULL), `code` (text, NOT NULL), `form_type` (text, NOT NULL), `expires_at` (timestamptz, NOT NULL), `used` (boolean, NOT NULL, `false`), `created_at` (timestamptz, NOT NULL, `now()`). Confirmed: `attempts` is **absent**.
- **`leads` (42 live columns):** All 27 columns updated in section 5 (`first_name`, `email`, `phone`, `postcode`, `postcode_region`, `postcode_lat`, `postcode_lng`, `contact_time`, `preferred_time`, `salary`, `age`, `months_service`, `years_service`, `offer_amount`, `minimum_estimate`, `typical_low`, `typical_high`, `verdict`, `reason`, `discrimination`, `discrimination_flag`, `partner_id`, `source_url`, `next_action`, `next_action_due`, `notes`, `benchmark_data`) are **present**, and all except `email` (NOT NULL, replaced with `'erased-' || id || '@erased.invalid'`) are nullable. Confirmed: `is_test`, `last_name`, and `raw_agreement_text` do **not** exist as columns on `leads` (test leads use `benchmark_data.is_test = true`).
- **`lead_claims` (11 live columns):** `id`, `dossier_id`, `lead_id`, `panel_firm_id`, `status`, `claim_token`, `locked_at`, `expires_at`, `claimed_at`, `notes`, `created_at`. All columns referenced in section 5 are **present**.
- **`lead_events` (8 live columns):** `id`, `lead_id`, `type`, `panel_firm_id`, `firm_name`, `actor`, `details`, `created_at`. Matches the append-only trigger (`sc.lead_events_erasure = 'on'`, `details = '{"erased": true}'::jsonb`) in `20261221_crm_phase1_lead_events.sql`.
- **`email_captures` (17 live columns)** and **`employee_waitlist` (4 live columns: `id`, `email`, `verified_at`, `created_at`):** Confirmed **present**.
- **`solicitor_panel`:** Confirmed `id` and `firm_name` are **present**.

### Commands Run

- `npx tsc --noEmit` -> passed (0 errors)
- `npx tsx scripts/evals/lead-retention-evals.ts` -> passed (**40 passed, 0 failed**)
- `npm run test:evals` -> passed (golden evals + CRM Phase 1 353/353 + CRM Phase 2 72/72)
- `npm run check:links` -> passed (**146 routes, 1157 links scanned, 0 errors**)

## 4. What Was Not Done (and Why)

- **No live database DDL or DML:** Per hard rules, neither `20261115_add_otp_attempts.sql` nor the erasure dry-run was executed on the live database. Both are documented as owner-run runbooks.
- **OTP fallback code left intact:** Per Task A step 5, `app/api/otp/send/route.ts` and `app/api/otp/verify/route.ts` were not modified so live behaviour does not change before the migration is applied.
- **No deletion or update path in Task B:** Per Task B rule 4, `lib/leads/retention.ts` and `app/api/cron/lead-retention/route.ts` are strictly report-only.
- **No edit to `package.json`:** `package.json` is outside the allowed ownership list, so `scripts/evals/lead-retention-evals.ts` was not wired into `npm run test:evals` automatically.
- **No `git push` or merge:** Left on local branch `chore/lead-compliance` for owner review.

## 5. Risks Found and Recommended Next Steps

1. **Per-code OTP brute-force protection is currently off in production (Priority 1):**
   Run `docs/compliance/otp-attempts-runbook.md` in the Supabase SQL Editor (`lock_timeout = '5s'`, `add column if not exists attempts integer not null default 0`, `notify pgrst, 'reload schema'`) and complete Tests 1 and 2.
2. **Silent update error in `app/api/otp/verify/route.ts` (lines 100-112):**
   The `try / catch` around `supabase.from('otp_codes').update(...)` assumes Supabase throws on database error, but `supabase-js` returns `{ error }` instead. Once `attempts` is live, follow up by removing the missing-column fallback in both OTP routes and explicitly checking/logging `{ error }` on the update.
3. **PostgreSQL `regexp_replace` `&` backreference leak in erasure SQL (fixed in Task C):**
   The prior SQL in section 5 step 2b passed `p.firm_name` directly as the replacement string to `regexp_replace`. In PostgreSQL, `&` in a replacement string expands to the matched text, which would have re-inserted the matched solicitor email whenever a firm name contained `&` (for example `Slater & Gordon` or `Smith & Jones`). Fixed in `docs/LEAD_DATA_REQUESTS_PROCEDURE.md` by escaping `\` and `&` and adding the `'g'` flag. Run `docs/compliance/erasure-dry-run-runbook.md` (`BEGIN ... ROLLBACK`) to confirm cleanly on live Postgres.
4. **Weekly retention email recipient configuration:**
   `app/api/cron/lead-retention/route.ts` reuses `LEADS_DIGEST_TO` (matching `leads-daily-digest`). If `LEADS_DIGEST_TO` is unset in production, the route still returns the JSON report with `emailSent: false` and `emailWarning`, and logs a warning. Confirm `LEADS_DIGEST_TO` and `CRON_SECRET` are set in Vercel and GitHub Actions.
5. **Optional CI wiring:**
   Once merged, consider appending `&& npx tsx scripts/evals/lead-retention-evals.ts` to the `test:evals` script in `package.json`.

## 6. Open Questions for the Owner and Legal Reviewer

1. **Six-year minimal compliance record retention:** Confirm with the legal reviewer that retaining the scrubbed minimal record (`id`, `created_at`, `closed_reason = 'erased'`, `closed_at`, `consent`, `email_verified`, `consent_version`, and minimal `lead_closed` event) for 6 years (aligned with the Limitation Act 1980 and UK GDPR Art. 5(2) / Art. 7(1) / Art. 17(3)(e)) should be documented in the privacy policy and implemented as a second-stage purge rule.
2. **Deletion period for unverified leads (`email_verified = false`):** Currently reported in `report.groups.unverified` with no action taken. Decide the retention window (for example 7, 14, or 30 days) for abandoned unverified enquiries before building Phase 2 automated deletion.
3. **Commercial billing columns on `leads` during erasure:** The live `leads` table includes `outcome`, `outcome_at`, `introduction_fee_gbp`, `credit_gbp`, `credit_reason`, and `credited_at`. Confirm whether financial accounting fields must remain intact for 6 years under HMRC record-keeping rules, and whether free-text `credit_reason` should be checked or scrubbed on erasure to ensure no employee details remain.
4. **Reopened leads:** The owner confirmed the 24-month clock starts at `created_at` (enquiry date) and leads still held by a firm are flagged for review rather than deleted. Confirm with the legal reviewer whether a lead reopened after closure still counts strictly from `created_at`.
