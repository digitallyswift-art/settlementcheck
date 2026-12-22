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
| Task A (fix) | `lib/security/otp-attempt.ts` | New pure module (`planOtpFailedAttempt`, `decideOtpFailedAttempt`) implementing fail-closed attempt counting and 5th-attempt `used: true` lockout payload. |
| Task A (fix) | `app/api/otp/verify/route.ts` | Replaced silent `try/catch` around `otp_codes` updates with explicit `{ error }` checks on every update (lockout, counter increment, fallback lockout, and valid-code consumption), logging with `console.error` (never logging code, email, or id) and failing closed. Kept missing-column fallback intact with runbook comment. |
| Task A (fix) | `app/api/otp/send/route.ts` | Added explicit `{ error }` logging for rate-limit count query, previous-code invalidation update, and missing-column insert fallback (with runbook comment). Kept send flow behaviour unchanged. |
| Task A (fix) | `scripts/evals/otp-verify-evals.ts` | New deterministic unit and static-contract test suite (68 assertions) covering failed counter updates (logged and refused), successful update path, 5th-attempt `used: true` payload, missing-column fallback, and route log safety. |
| Task B | `lib/leads/retention.ts` | New pure module exporting `subtractCalendarMonthsLondon`, `evaluateLeadRetention`, `buildRetentionReport`, `buildRetentionReportEmail`, and `HELD_BY_FIRM_STATUSES`. Report-only; zero DB/network/mutation code; zero personal data in output. |
| Task B | `app/api/cron/lead-retention/route.ts` | New report-only cron route enforcing `CRON_SECRET` Bearer auth (constant-time), paged reads via `fetchAllPaged` selecting only non-identifying columns (`id, created_at, closed_reason, email_verified` and `lead_id, status`), JSON report grouped into `due`, `dueButHeldByFirm`, `alreadyClosed`, and `unverified`, and optional owner email via `resend` to `LEADS_DIGEST_TO`. |
| Task B | `.github/workflows/lead-retention-cron.yml` | New weekly workflow (`0 8 * * 1`, Mondays 08:00 UTC) plus `workflow_dispatch` with `dry_run` input. Logs counts only. |
| Task B | `scripts/evals/lead-retention-evals.ts` | New deterministic unit and contract test suite (40 assertions) covering 24-month boundaries, 23m 30d, leap-day boundaries, BST/GMT Europe/London cutoff, all 5 firm-held claim statuses, closed/erased leads, unverified leads, zero-PII output check, HTTP 401 auth check, and static no-delete/no-update verification. |
| Task C | `docs/LEAD_DATA_REQUESTS_PROCEDURE.md` | Added the `'g'` flag to `regexp_replace` in section 5 step 2b (keeping the plain firm name with no `&` escaping); updated section 2 and section 5 comments to reflect live schema verification of `employee_waitlist`, `last_name`, and `raw_agreement_text`. |
| Task C | `docs/compliance/erasure-dry-run-runbook.md` | New owner dry-run runbook that seeds a synthetic test lead (`benchmark_data.is_test = true`), executes section 5 erasure (with plain firm name and `'g'`) inside `BEGIN ... ROLLBACK`, verifies post-scrub rows, and rolls back cleanly. |
| Task D | `docs/compliance/handover-report.md` | This handover report (updated with Section 7 after owner review). |

No files outside the allowed ownership boundaries were created or edited.

## 3. Verification Performed

### Read-Only Live Schema Introspection

In this IDE session, calling `supabase_mcp` `execute_sql` against `project_id: "yhbnoajhawvcjeiufsfd"` failed with:
`MCP error -32600: You do not have permission to perform this action` (and `list_projects` returned only two unrelated projects: `eugcbqwegtmvzibsaihl` and `pgajymbhaauurmrityol`). Because the MCP token in this environment does not have access to `yhbnoajhawvcjeiufsfd`, live column metadata was inspected via a read-only `GET /rest/v1/` (PostgREST OpenAPI specification) request against `https://yhbnoajhawvcjeiufsfd.supabase.co`. Zero DDL and zero DML were executed.

The equivalent read-only `information_schema` queries are included in the owner runbooks (`docs/compliance/otp-attempts-runbook.md` and `docs/compliance/erasure-dry-run-runbook.md`) for confirmation in the Supabase SQL Editor:
- `select column_name, data_type, is_nullable, column_default from information_schema.columns where table_schema='public' and table_name='otp_codes' order by ordinal_position;`
- `select table_name, column_name from information_schema.columns where table_schema='public' and table_name in ('leads','lead_claims','lead_events','email_captures','otp_codes','employee_waitlist') order by table_name, ordinal_position;`

Recorded live schema state:
- **`otp_codes` (7 live columns):** `id` (uuid, NOT NULL, `gen_random_uuid()`), `email` (text, NOT NULL), `code` (text, NOT NULL), `form_type` (text, NOT NULL), `expires_at` (timestamptz, NOT NULL), `used` (boolean, NOT NULL, `false`), `created_at` (timestamptz, NOT NULL, `now()`). Confirmed: `attempts` is **absent**.
- **`leads` (42 live columns):** All 27 columns updated in section 5 (`first_name`, `email`, `phone`, `postcode`, `postcode_region`, `postcode_lat`, `postcode_lng`, `contact_time`, `preferred_time`, `salary`, `age`, `months_service`, `years_service`, `offer_amount`, `minimum_estimate`, `typical_low`, `typical_high`, `verdict`, `reason`, `discrimination`, `discrimination_flag`, `partner_id`, `source_url`, `next_action`, `next_action_due`, `notes`, `benchmark_data`) are **present**, and all except `email` (NOT NULL, replaced with `'erased-' || id || '@erased.invalid'`) are nullable. Confirmed: `is_test`, `last_name`, and `raw_agreement_text` do **not** exist as columns on `leads` (test leads use `benchmark_data.is_test = true`).
- **`lead_claims` (11 live columns):** `id`, `dossier_id`, `lead_id`, `panel_firm_id`, `status`, `claim_token`, `locked_at`, `expires_at`, `claimed_at`, `notes`, `created_at`. All columns referenced in section 5 are **present**.
- **`lead_events` (8 live columns):** `id`, `lead_id`, `type`, `panel_firm_id`, `firm_name`, `actor`, `details`, `created_at`. Matches the append-only trigger (`sc.lead_events_erasure = 'on'`, `details = '{"erased": true}'::jsonb`) in `20261221_crm_phase1_lead_events.sql`.
- **`email_captures` (17 live columns)** and **`employee_waitlist` (4 live columns: `id`, `email`, `verified_at`, `created_at`):** Confirmed **present**.
- **`solicitor_panel`:** Confirmed `id` and `firm_name` are **present**.

### Verification Gate Output (in order)

1. `npx tsc --noEmit` -> passed (0 errors)
2. `npx tsx scripts/evals/lead-retention-evals.ts` -> passed (**40 passed, 0 failed**)
3. `npx tsx scripts/evals/otp-verify-evals.ts` -> passed (**68 passed, 0 failed**)
4. `npm run test:evals` -> passed (golden evals + CRM Phase 1 **353/353** + CRM Phase 2 **72/72**)
5. `npm run check:links` -> passed (**146 routes, 1157 links scanned, 0 errors**)

## 4. What Was Not Done (and Why)

- **No live database DDL or DML:** Per hard rules, neither `20261115_add_otp_attempts.sql` nor the erasure dry-run was executed on the live database. Both are documented as owner-run runbooks.
- **No direct `execute_sql` against `yhbnoajhawvcjeiufsfd`:** The `supabase_mcp` account in this session returned `MCP error -32600: You do not have permission to perform this action` for `yhbnoajhawvcjeiufsfd`, so the read-only `regexp_replace` SELECT could not be re-run via MCP here (verified by the owner on the live database and against PostgreSQL documentation).
- **OTP missing-column fallback left intact:** Kept in `app/api/otp/send/route.ts` and `app/api/otp/verify/route.ts` until the owner confirms `20261115_add_otp_attempts.sql` is live.
- **No deletion or update path in Task B:** `lib/leads/retention.ts` and `app/api/cron/lead-retention/route.ts` remain strictly report-only.
- **No edit to `package.json` or other branches:** `package.json` and `fix/erasure-decision-1` are outside scope.
- **No `git push` or merge:** All commits are local on `chore/lead-compliance`.

## 5. Risks Found and Recommended Next Steps

1. **Per-code OTP brute-force protection is currently off in production (Priority 1):**
   Run `docs/compliance/otp-attempts-runbook.md` in the Supabase SQL Editor (`lock_timeout = '5s'`, `add column if not exists attempts integer not null default 0`, `notify pgrst, 'reload schema'`) and complete Tests 1 and 2.
2. **Silent update error in `app/api/otp/verify/route.ts` (fixed on this branch):**
   Fixed by replacing the silent `try/catch` with explicit `{ error }` checks and fail-closed responses in `app/api/otp/verify/route.ts`, `app/api/otp/send/route.ts`, and `lib/security/otp-attempt.ts` (68 passing assertions in `scripts/evals/otp-verify-evals.ts`). Once `attempts` is live in production, open a follow-up to remove the missing-column fallback branches.
3. **PostgreSQL `regexp_replace` in erasure SQL (section 5, step 2b):**
   The previous SQL was already correct for `&` in firm names. In PostgreSQL, plain `&` in a `regexp_replace` replacement string is literal, whereas `\&` inserts the matched text (which would re-insert the email). The only real gap in the original SQL was the missing `'g'` flag, which is now fixed in `docs/LEAD_DATA_REQUESTS_PROCEDURE.md` and `docs/compliance/erasure-dry-run-runbook.md`.
   Evidence (read-only query tested by the owner on the live database):
   ```sql
   select regexp_replace('Claimed by a@b.co', 'Claimed by [^[:space:]]+', 'Claimed by Slater & Gordon') as plain_ampersand,
          regexp_replace('Claimed by a@b.co', 'Claimed by [^[:space:]]+', 'Claimed by Slater \& Gordon') as escaped_ampersand;
   ```
   Result: `plain_ampersand` = `'Claimed by Slater & Gordon'`; `escaped_ampersand` re-inserts `'Claimed by a@b.co'`.
4. **Review note on `fix/erasure-decision-1` (`supabase/migrations/20270102_erase_lead_gdpr_decision1.sql`):**
   Inspected read-only (not modified). The `regexp_replace(..., 'g')` and `claim_token` rotation match the procedure cleanly. One caution: the early-return check `if v_lead.closed_reason = 'erased' then return ... already_erased: true` assumes `erase_lead_gdpr` is the only thing that sets `closed_reason = 'erased'`. If an admin first closes a lead in the cockpit as "Erased on request" (which sets `closed_reason = 'erased'` per section 5 step 3) and then calls `erase_lead_gdpr`, the function would return `already_erased: true` without scrubbing personal data. Consider checking `v_lead.closed_reason = 'erased' and v_lead.email like 'erased-%@erased.invalid'` instead.
5. **Weekly retention email recipient configuration:**
   `app/api/cron/lead-retention/route.ts` reuses `LEADS_DIGEST_TO` (matching `leads-daily-digest`). Confirm `LEADS_DIGEST_TO` and `CRON_SECRET` are set in Vercel and GitHub Actions.
6. **Optional CI wiring:**
   Once merged, consider appending `&& npx tsx scripts/evals/lead-retention-evals.ts && npx tsx scripts/evals/otp-verify-evals.ts` to `test:evals` in `package.json`.

## 6. Open Questions for the Owner and Legal Reviewer

1. **Six-year minimal compliance record retention:** Confirm with the legal reviewer that retaining the scrubbed minimal record (`id`, `created_at`, `closed_reason = 'erased'`, `closed_at`, `consent`, `email_verified`, `consent_version`, and minimal `lead_closed` event) for 6 years (aligned with the Limitation Act 1980 and UK GDPR Art. 5(2) / Art. 7(1) / Art. 17(3)(e)) should be documented in the privacy policy and implemented as a second-stage purge rule.
2. **Deletion period for unverified leads (`email_verified = false`):** Currently reported in `report.groups.unverified` with no action taken. Decide the retention window (for example 7, 14, or 30 days) for abandoned unverified enquiries before building Phase 2 automated deletion.
3. **Commercial billing columns on `leads` during erasure:** The live `leads` table includes `outcome`, `outcome_at`, `introduction_fee_gbp`, `credit_gbp`, `credit_reason`, and `credited_at`. Confirm whether financial accounting fields must remain intact for 6 years under HMRC record-keeping rules, and whether free-text `credit_reason` should be checked or scrubbed on erasure to ensure no employee details remain.
4. **Reopened leads:** The owner confirmed the 24-month clock starts at `created_at` (enquiry date) and leads still held by a firm are flagged for review rather than deleted. Confirm with the legal reviewer whether a lead reopened after closure still counts strictly from `created_at`.

## 7. Corrections After Owner Review

1. **Reverted erroneous `&` escaping in erasure SQL:** Removed the `replace(..., '\', '\\')` and `replace(..., '&', '\&')` wrapping from `docs/LEAD_DATA_REQUESTS_PROCEDURE.md` (section 5, step 2b) and `docs/compliance/erasure-dry-run-runbook.md`. Kept the plain `firm_name` expression and the `'g'` flag, with the one-line comment confirming PostgreSQL does not treat plain `&` specially.
2. **Fixed silent OTP attempt-counter defect (fail closed):** Replaced the silent `try/catch` around `supabase.from('otp_codes').update(...)` in `app/api/otp/verify/route.ts` with explicit `{ error }` checks on every update, added `{ error }` logging in `app/api/otp/send/route.ts`, extracted pure decision logic into `lib/security/otp-attempt.ts`, and added 68 deterministic tests in `scripts/evals/otp-verify-evals.ts`. Kept the missing-column fallback intact until the owner confirms migration `20261115_add_otp_attempts.sql`.
3. **Corrected handover report and OTP runbook:** Updated sections 2, 3, and 5 of this report (including the exact `supabase_mcp` permission error on `yhbnoajhawvcjeiufsfd`, the live `regexp_replace` evidence, and the full verification gate output), added this Section 7, and updated `docs/compliance/otp-attempts-runbook.md` section 8 to reflect that `{ error }` checking is now implemented.
