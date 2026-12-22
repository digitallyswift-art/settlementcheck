# Owner Runbook: Apply `otp_codes.attempts` Migration

**Priority:** 1 (Security - anti-brute-force lockout per OTP code)
**Migration file:** `supabase/migrations/20261115_add_otp_attempts.sql`
**Owner action:** Run in the Supabase SQL Editor for project `yhbnoajhawvcjeiufsfd`.

## 1. Background and Current Live State

The live `otp_codes` table currently has 7 columns: `id`, `email`, `code`, `form_type`, `expires_at`, `used`, and `created_at`. The `attempts` column is missing.

Because `attempts` is missing:
- `app/api/otp/send/route.ts` catches the insert error mentioning `attempts` and retries without `attempts`.
- `app/api/otp/verify/route.ts` catches the select error mentioning `attempts`, re-queries without it, and synthesises `attempts: 0` on every call.
- On a wrong code, `verify/route.ts` attempts to update `attempts = 1` without checking the returned Supabase `{ error }`, so the counter never increments and every wrong code returns `"Incorrect code. 4 attempts remaining."` instead of locking after 5 failed attempts.
- The per-IP sliding-window limit (15 verify attempts per 15 minutes per IP) still applies, but per-code lockout is currently inactive.

## 2. Lock Risk Assessment

The migration statement is:

```sql
alter table if exists otp_codes
  add column if not exists attempts integer not null default 0;
```

- **No table rewrite:** On PostgreSQL 11+ (Supabase runs PostgreSQL 15/17), `ADD COLUMN ... NOT NULL DEFAULT <constant>` is a metadata-only catalog change. Existing rows are not rewritten on disk.
- **Brief lock:** PostgreSQL still acquires an `ACCESS EXCLUSIVE` lock on `otp_codes` for a few milliseconds to update the catalog. Setting `lock_timeout = '5s'` ensures that if a long-running query holds a lock on `otp_codes`, the DDL aborts cleanly instead of queueing incoming OTP reads/writes behind it.
- **Schema cache:** Running `notify pgrst, 'reload schema';` immediately refreshes PostgREST's schema cache so the Next.js API routes see the new column without waiting for a cache cycle.

## 3. Pre-Flight Check (Read-Only)

Run this in the Supabase SQL Editor before applying the migration:

```sql
select column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
  and table_name = 'otp_codes'
order by ordinal_position;
```

Confirm `attempts` is not yet listed.

## 4. Apply the Migration

Run this in the Supabase SQL Editor:

```sql
set lock_timeout = '5s';

alter table if exists public.otp_codes
  add column if not exists attempts integer not null default 0;

notify pgrst, 'reload schema';
```

If it fails with `canceling statement due to lock timeout`, wait a few seconds and re-run it; nothing was changed.

## 5. Verification Query

Re-run the column check:

```sql
select column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
  and table_name = 'otp_codes'
order by ordinal_position;
```

Expected new row at the end:

| `column_name` | `data_type` | `is_nullable` | `column_default` |
|---|---|---|---|
| `attempts` | `integer` | `NO` | `0` |

## 6. Live Verification Test Steps

Use a test email address you control (for example `otp-test@settlementcheck.co.uk`). Keep in mind the per-IP rate limit on `/api/otp/verify` is **15 requests per 15 minutes** (and 5 requests per 15 minutes on `/api/otp/send`), so the two tests below (8 verify calls total, 2 send calls total) fit comfortably inside one 15-minute window.

### Test 1: Five wrong codes lock out the code

1. Request a verification code for your test address via the employee form (or `POST https://settlementcheck.co.uk/api/otp/send` with `{ "email": "otp-test@settlementcheck.co.uk", "form_type": "employee" }`).
2. Submit a wrong 6-digit code (for example `000000`, assuming that is not the emailed code) five times to `/api/otp/verify`:
   - Attempt 1: expect `{ "success": false, "message": "Incorrect code. 4 attempts remaining." }`
   - Attempt 2: expect `{ "success": false, "message": "Incorrect code. 3 attempts remaining." }`
   - Attempt 3: expect `{ "success": false, "message": "Incorrect code. 2 attempts remaining." }`
   - Attempt 4: expect `{ "success": false, "message": "Incorrect code. 1 attempt remaining." }`
   - Attempt 5: expect `{ "success": false, "message": "Too many failed attempts. Please request a new verification code." }` (the route sets `attempts = 5` and `used = true`).
3. Submit a 6th attempt (using the real emailed code) and confirm it is refused with `{ "success": false, "message": "Code not found or already used" }`.
4. Optional DB check (read-only):
   ```sql
   select id, form_type, attempts, used, created_at
   from public.otp_codes
   where lower(email) = lower('otp-test@settlementcheck.co.uk')
   order by created_at desc
   limit 1;
   ```
   Confirm `attempts = 5` and `used = true`.

### Test 2: Correct code still works before the lock point

1. Request a new code for your test address.
2. Submit 1 wrong code. Expect `"Incorrect code. 4 attempts remaining."`.
3. Submit the real emailed code. Expect `{ "success": true, "verificationToken": "..." }`.

### Clean up test OTP rows (optional)

```sql
delete from public.otp_codes
where lower(email) = lower('otp-test@settlementcheck.co.uk');
```

## 7. Rollback

If anything unexpected occurs, remove the column and reload PostgREST:

```sql
set lock_timeout = '5s';

alter table if exists public.otp_codes
  drop column if exists attempts;

notify pgrst, 'reload schema';
```

Because the fallback branches in `app/api/otp/send/route.ts` and `app/api/otp/verify/route.ts` are still in place, rolling back restores the prior behaviour without a code deployment.

## 8. Follow-Up (After Migration Is Confirmed Live)

Once Tests 1 and 2 pass in production, open a small follow-up change to:
1. Remove the `attempts`-missing fallback branches in `app/api/otp/send/route.ts` and `app/api/otp/verify/route.ts`.
2. Inspect `{ error }` returned by the `otp_codes` `.update()` call in `app/api/otp/verify/route.ts` (Supabase returns `{ error }` rather than throwing) and log failures with `console.error`.
3. Add `attempts` back to the `otp_codes` SAR query in `docs/LEAD_DATA_REQUESTS_PROCEDURE.md` section 4, step 5.
