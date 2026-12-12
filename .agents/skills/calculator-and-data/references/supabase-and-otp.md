# Supabase Schema & OTP Verification Pipeline

## 1. Supabase Schema Architecture

Three core tables: `leads`, `otp_verifications`, `solicitor_applications`.

- **`leads`**:
  `id`, `created_at`, `salary`, `years_service`, `age`, `offer_amount`, `reason`, `discrimination`, `verdict`, `minimum_estimate`, `typical_low`, `typical_high`, `discrimination_flag`, `first_name`, `email`, `phone`, `preferred_time`, `status` (`new` / `sent` / `closed`), `email_verified` (boolean), `notes`.
- **`otp_verifications`**:
  `id`, `created_at`, `email`, `code` (6-digit string), `expires_at` (now + 10 min), `used` (boolean), `attempts` (int, max 5).
- **`solicitor_applications`**:
  `id`, `created_at`, `firm_name`, `contact_name`, `email`, `phone`, `geographic_coverage`, `sra_regulated`, `cases_per_year`, `status` (`pending` / `approved` / `rejected`).

**Row-Level Security (RLS)**:
- Anonymous `INSERT` permitted on `solicitor_applications`.
- Lead and OTP tables are secured with RLS: all mutations execute server-side via `SUPABASE_SERVICE_ROLE_KEY` inside Next.js API routes (`/api/lead/`, `/api/verify-otp/`).

## 2. OTP Verification Pipeline

```text
Step 1: User fills lead form → POST /api/send-otp { email, first_name }
        Generate 6-digit cryptographic code, persist in otp_verifications, send via Resend.

Step 2: User enters code → POST /api/verify-otp { email, code, ...leadData }
        Verify code matches, not expired, attempts < 5.
        Mark otp as used, insert verified record into leads (email_verified: true).

Step 3: Success state rendered in UI.
```

- **Brute Force Protection**: Increment attempts on each invalid guess; return HTTP 429 after 5 failures.
- **Resend Origin**: `verify@settlementcheck.co.uk`.
