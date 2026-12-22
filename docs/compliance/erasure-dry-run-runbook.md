# Owner Runbook: Erasure Procedure Dry-Run (Test Lead with `ROLLBACK`)

**Scope:** Verify section 5 of `docs/LEAD_DATA_REQUESTS_PROCEDURE.md` end-to-end against a disposable test lead inside a single `BEGIN ... ROLLBACK` transaction so nothing is persisted to the live database on the first run.

## 1. Live Schema Note on Test Leads

The live `leads` table does **not** have a dedicated `is_test` boolean column. Test leads are marked inside the `benchmark_data` JSONB column as `{"is_test": true}` (which hides them from the cockpit by default and excludes them from follow-up crons).

## 2. Pre-Flight Column Check (Read-Only)

Run this in the Supabase SQL Editor before the dry-run:

```sql
select table_name, column_name
from information_schema.columns
where table_schema = 'public'
  and table_name in ('leads', 'lead_claims', 'lead_events', 'email_captures', 'otp_codes', 'employee_waitlist')
order by table_name, ordinal_position;
```

## 3. Full Dry-Run Script (`BEGIN ... ROLLBACK`)

Run the entire block below in one execution in the Supabase SQL Editor. Because it ends with `rollback;`, **zero rows are kept** after the check completes.

The script:
1. Inserts a synthetic test lead (`benchmark_data = '{"is_test": true, "consent_version": "v2_multi_firm"}'`), a matching `email_captures` row, an `otp_codes` row, an `employee_waitlist` row, a `lead_claims` row with a solicitor email in `notes` (using a firm name with `&` if one exists, or fallback `'firm'`), a normal `lead_events` note containing personal data, and a `lead_closed` (`{"reason": "erased"}`) event.
2. Runs the exact section 5 erasure scrub against that test lead.
3. Outputs verification rows showing the scrubbed `leads` row, the scrubbed `lead_claims` row (new `claim_token`, redacted `notes`), the `lead_events` rows (`{"erased": true}` on prior events, `{"reason": "erased"}` on the closure event), and zero remaining rows in `email_captures`, `otp_codes`, and `employee_waitlist`.
4. Rolls back the entire transaction.

```sql
begin;

-- Use fixed disposable UUIDs and a non-routable test email for the dry-run.
-- Everything is rolled back at the end.
do $$
declare
  v_lead_id uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  v_email text := 'erasure-dry-run-test@example.invalid';
  v_old_token text := 'dry-run-old-token-12345';
  v_erasure_event_id uuid;
begin
  -- 1. Seed disposable test data
  insert into public.leads (
    id, first_name, email, phone, postcode, postcode_region, postcode_lat, postcode_lng,
    contact_time, preferred_time, salary, age, months_service, years_service,
    offer_amount, minimum_estimate, typical_low, typical_high, verdict,
    reason, discrimination, discrimination_flag, partner_id, source_url,
    consent, email_verified, closed_reason, closed_at, next_action, next_action_due,
    notes, benchmark_data
  ) values (
    v_lead_id, 'DryRunTest', v_email, '07700900000', 'SW1A 1AA', 'London', 51.501, -0.141,
    'Morning', 'Morning', 60000, 40, 48, 4,
    10000, 12000, 15000, 20000, 'Below typical range',
    'redundancy', 'none', false, null, 'https://settlementcheck.co.uk/calculator/',
    true, true, 'erased', now(), 'Call back', current_date,
    'Private test note to be scrubbed',
    '{"is_test": true, "consent_version": "v2_multi_firm", "conflict_check": {"employer_name": "Test Corp"}}'::jsonb
  );

  insert into public.email_captures (email, salary) values (v_email, 60000);
  insert into public.otp_codes (email, code, form_type, expires_at, used)
    values (v_email, '123456', 'employee', now() + interval '10 minutes', true);
  insert into public.employee_waitlist (email) values (v_email);

  insert into public.lead_claims (dossier_id, lead_id, panel_firm_id, status, claim_token, expires_at, notes)
    values (
      'dry_run_dossier_01',
      v_lead_id,
      null,
      'claimed',
      v_old_token,
      now() + interval '4 hours',
      'Claimed by solicitor.test@firm-example.co.uk on portal'
    );

  insert into public.lead_events (lead_id, type, actor, details)
    values (v_lead_id, 'note_added', 'admin', '{"note": "Contains personal test text"}'::jsonb);

  insert into public.lead_events (lead_id, type, actor, details)
    values (v_lead_id, 'lead_closed', 'admin', '{"reason": "erased"}'::jsonb);

  -- 2. Run section 5 scrub steps
  delete from public.email_captures where lower(email) = lower(v_email);
  delete from public.otp_codes where lower(email) = lower(v_email);
  delete from public.employee_waitlist where lower(email) = lower(v_email);

  update public.leads set
    first_name          = null,
    email               = 'erased-' || id || '@erased.invalid',
    phone               = null,
    postcode            = null,
    postcode_region     = null,
    postcode_lat        = null,
    postcode_lng        = null,
    contact_time        = null,
    preferred_time      = null,
    salary              = null,
    age                 = null,
    months_service      = null,
    years_service       = null,
    offer_amount        = null,
    minimum_estimate    = null,
    typical_low         = null,
    typical_high        = null,
    verdict             = null,
    reason              = null,
    discrimination      = null,
    discrimination_flag = null,
    partner_id          = null,
    source_url          = null,
    next_action         = null,
    next_action_due     = null,
    notes               = null,
    benchmark_data      = jsonb_build_object('erased', true, 'consent_version', benchmark_data->>'consent_version')
  where id = v_lead_id;

  update public.lead_claims
  set claim_token = gen_random_uuid()::text
  where lead_id = v_lead_id;

  update public.lead_claims c
  set notes = regexp_replace(
        c.notes,
        'Claimed by [^[:space:]]+',
        'Claimed by ' || replace(
          replace(
            coalesce((select p.firm_name from public.solicitor_panel p where p.id = c.panel_firm_id), 'firm'),
            '\',
            '\\'
          ),
          '&',
          '\&'
        ),
        'g'
      )
  where c.lead_id = v_lead_id
    and c.notes ~ 'Claimed by [^[:space:]]+@';

  select id into v_erasure_event_id
  from public.lead_events
  where lead_id = v_lead_id
    and type = 'lead_closed'
    and details = '{"reason": "erased"}'::jsonb
  order by created_at desc
  limit 1;

  if v_erasure_event_id is null then
    raise exception 'Aborting erasure scrub: no minimal lead_closed (reason=erased) event found for lead %', v_lead_id;
  end if;

  perform set_config('sc.lead_events_erasure', 'on', true);

  update public.lead_events
  set details = '{"erased": true}'::jsonb
  where lead_id = v_lead_id
    and id <> v_erasure_event_id
    and details <> '{"erased": true}'::jsonb;
end $$;

-- 3. Inspect post-scrub state (before rollback)
select id, email, first_name, phone, postcode, reason, discrimination, salary, age, notes, benchmark_data, closed_reason, consent, email_verified
from public.leads
where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

select id, claim_token, notes
from public.lead_claims
where lead_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

select id, type, details
from public.lead_events
where lead_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
order by created_at;

select
  (select count(*) from public.email_captures where lower(email) = 'erasure-dry-run-test@example.invalid') as remaining_email_captures,
  (select count(*) from public.otp_codes where lower(email) = 'erasure-dry-run-test@example.invalid') as remaining_otp_codes,
  (select count(*) from public.employee_waitlist where lower(email) = 'erasure-dry-run-test@example.invalid') as remaining_waitlist;

-- 4. Always rollback on the dry-run so zero test rows are persisted.
rollback;
```

## 4. Expected Dry-Run Output

1. **`leads` row:** `email` is `erased-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa@erased.invalid`; `first_name`, `phone`, `postcode`, `reason`, `discrimination`, `salary`, `age`, `notes` are all `NULL`; `benchmark_data` is `{"erased": true, "consent_version": "v2_multi_firm"}`; `closed_reason` is `'erased'`; `consent` and `email_verified` remain `true`.
2. **`lead_claims` row:** `claim_token` is a new UUID (no longer `dry-run-old-token-12345`); `notes` is `'Claimed by firm on portal'` (no `@` email address).
3. **`lead_events` rows:** `note_added` has `details = {"erased": true}`; `lead_closed` keeps `details = {"reason": "erased"}`.
4. **Other tables counts:** `remaining_email_captures = 0`, `remaining_otp_codes = 0`, `remaining_waitlist = 0`.
5. **Transaction result:** `ROLLBACK` succeeds cleanly; re-running `select count(*) from public.leads where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';` returns `0`.
