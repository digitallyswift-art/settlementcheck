# Lead data requests: cockpit & manual procedure

Last updated: 22 December 2026. Updated for CRM Phase 3 one-click SAR export and atomic Art. 17 erasure. Erasure replaces claim tokens, redacts solicitor emails in claim notes to the firm name and clears lead notes. SAR exports use AES-256 encrypted archives.

This is the procedure for three requests from an employee: withdraw consent (UK GDPR Art. 7(3)), see their data (subject access, Art. 15), and erase their data (Art. 17). It matches `app/privacy/page.tsx`.

## 1. Scope, deadlines and identity checks

- The cockpit admin (the owner) runs every step. Nobody else has access to the cockpit or the Supabase SQL editor.
- Requests arrive at privacy@settlementcheck.co.uk (privacy policy, sections 5 and 10).
- Privacy policy section 7 lists the rights. Section 6 sets the retention promise. Section 4 says which firm holds the contact details.
- **Identity verification (Art. 12(6)):** Before acting, confirm the request comes from the data subject. If the request arrives from the email address held on the lead, replying to that address is normally proportionate. If it arrives from a different address or there is reasonable doubt, ask for proportionate confirmation (for example, confirming the enquiry date, outward postcode, or replying from the original address) and pause the response clock until confirmed.
- **Response deadline (Art. 12(3)):** Respond without undue delay and within **1 calendar month** of receipt. Only for genuinely complex or numerous requests may this be extended by up to 2 further months, provided you notify the person within the first month with reasons.

### Find the lead

1. Open `/cockpit/leads/`.
2. Search by the person's email address. Search is sent in the request body, so the email never appears in a web address.
3. Test leads are hidden by default. Switch on test leads if nothing is found.
4. Open the lead. Note the lead ID, shown on the lead page. You need it for the SQL steps.
5. If the search finds nothing, run the SQL in section 4, step 1. The person may only appear in `email_captures` or `employee_waitlist`.

## 2. Where a person's data lives

Match on the lowercase email unless the table says otherwise. Always compare with `lower(email)`.

| Place | What it holds | How to match |
|---|---|---|
| `leads` | Name, email, phone, postcode, figures, consent, `benchmark_data` (employer name, signing answers, consent version), `source_url`, closing and next action text. | `lower(email)`. Several rows are possible. |
| `lead_claims` | One row per firm hold or hand-off: status, dates, and `notes`. **Warning:** portal claims write `Claimed by <solicitorEmail>` into `notes` (third-party personal data). Redact individual solicitor emails before any SAR export. | `lead_id`. **Never export `claim_token`.** |
| `lead_events` | Add-only history: summary sent, firm declined or accepted, notes, closing, next action, details copied. Notes may hold personal data or third-party names. | `lead_id`. |
| `email_captures` | Email plus calculator figures from "Email me my results". | `lower(email)`. |
| `otp_codes` | Email, form type, attempts, dates. **Never export `code`.** | `lower(email)`. |
| `employee_waitlist` | Email and verified date (from `supabase/schema.sql`). Check the live columns first. | `lower(email)`. |
| Resend dashboard | Sent emails (verification codes, summaries, day-5 email). | Search by recipient. |
| Admin email inbox | Owner mailbox (`privacy@`, `team@`, `LEADS_DIGEST_TO`): manual hand-off emails and employee correspondence. (Daily digests contain lead IDs only, no names or postcodes.) | Search by email, name, or lead ID (`SC-<8 hex>`). |
| Firms that received details | Firms that accepted and hold name, email and phone. | Lead page, "Firms with the contact details" list and the timeline. |
| Firms that received a summary | Firms that received the client-details-withheld summary (still personal data under UK GDPR, so in scope for Art. 19 notifications). | Lead page, "Firms that received a summary (not accepted)" list and the timeline. |
| Partner firm | A firm that sent the lead from its own website. | `leads.partner_id`. The lead page shows the partner firm. |

Not personal data by email:

- `cookie_consent_logs` holds an anonymous `consent_id` and a salted IP hash. It cannot be matched to an email. Leave it alone.
- Google Analytics 4 and Vercel logs are not matched by email. Per the engineering rules, no personal data is put in logs or events.

Other tables hold firm data (`solicitor_panel`, `solicitor_applications`), not employee data. They are out of scope.

### Check the columns first

The live `leads` table has columns that are not in `supabase/migrations/`: `age`, `reason`, `discrimination`, `years_service`, `minimum_estimate`, `typical_low`, `typical_high`, `discrimination_flag`, `preferred_time`, `notes`. Live schema check confirmed `employee_waitlist` exists with columns `id`, `email`, `verified_at`, `created_at`, and `leads` does not have `last_name` or `raw_agreement_text`. Run this read-only query first and compare it with the SQL below. Remove any column the result does not list.

```sql
select table_name, column_name
from information_schema.columns
where table_schema = 'public'
  and table_name in ('leads','lead_claims','lead_events','email_captures','otp_codes','employee_waitlist')
order by table_name, ordinal_position;
```

## 3. Consent withdrawn (UK GDPR Art. 7(3) & Art. 19)

No SQL writes are needed.

1. Open the lead in the cockpit.
2. Read **both** "Firms with the contact details" and "Firms that received a summary (not accepted)" (plus "Partner firm" if shown). Under UK GDPR Art. 19, every firm that received either the summary or contact details is a recipient.
3. Close the lead with the reason "Consent withdrawn". This automatically releases any open holds/offers, blocks reopening, stops any new hand-off, blocks portal claims/dossier access, and stops the day-5 email.
4. Email **every** firm in both lists (and any partner firm). State that the individual has withdrawn consent and request that they cease processing / erase the referral data (UK GDPR Art. 19). Identify the matter by lead reference (`SC-<first 8 chars>`) and date only — never re-disclose the person's name, email or phone. Because each firm holds data as an independent controller (privacy policy section 4), also tell the person which firms were notified so they can follow up directly if needed.
5. Save a note on the lead with the date and which firms you notified (firm names only — never individual solicitor names/emails or the employee's personal details).
6. Reply to the person to confirm that processing has stopped, that withdrawal does not affect the lawfulness of processing before withdrawal (Art. 7(3)), and whether they also want full erasure under Section 5 (if they only asked to stop introductions, stopping processing is sufficient; if they also ask for deletion, follow Section 5).

## 4. Subject access request

### Preferred method: one-click Cockpit SAR export (CRM Phase 3)

1. Open the lead at `/cockpit/leads/[id]/` and verify the data subject's identity (section 1).
2. In the **Data protection (UK GDPR)** section, click **Export SAR bundle (JSON)**.
3. The server (`POST /api/cockpit/leads/[id]/sar-export/`) compiles the Art. 15 JSON bundle across `leads`, `lead_claims` (never including `claim_token`), `lead_events`, `email_captures`, `otp_codes` (never including `code`), and `employee_waitlist`, automatically redacts third-party solicitor emails from `lead_claims.notes` and `lead_events` per Art. 15(4), attaches the mandatory Art. 15(1) to (2) supplementary information, and logs a zero-PII `sar_exported` timeline entry.
4. Still check Resend and the admin inbox (`privacy@`, `team@`) manually (steps 7 and 8 below), then send the password-protected bundle within 1 calendar month and delete your local copy.

### Manual SQL fallback

All SQL here is read-only. Replace the email in every query. Use the SQL editor in Supabase.

1. Find every lead row for the person.

```sql
-- replace the email
select id, created_at, first_name, email, phone, postcode, postcode_region,
       contact_time, preferred_time, verdict, salary, age, months_service, years_service,
       offer_amount, reason, discrimination, discrimination_flag,
       minimum_estimate, typical_low, typical_high,
       consent, email_verified, partner_id, source_url, benchmark_data,
       closed_reason, closed_at, next_action, next_action_due, no_match_email_sent_at, notes
from leads
where lower(email) = lower('person@example.com');
```

2. Firm holds and hand-offs. This list leaves out `claim_token` on purpose.

```sql
-- replace the email
select c.id, c.dossier_id, c.lead_id, c.panel_firm_id, p.firm_name,
       c.status, c.locked_at, c.expires_at, c.claimed_at, c.notes, c.created_at
from lead_claims c
left join solicitor_panel p on p.id = c.panel_firm_id
where c.lead_id in (select id from leads where lower(email) = lower('person@example.com'))
order by c.created_at;
```

3. Lead history.

```sql
-- replace the email
select e.id, e.lead_id, e.type, e.firm_name, e.actor, e.details, e.created_at
from lead_events e
where e.lead_id in (select id from leads where lower(email) = lower('person@example.com'))
order by e.created_at;
```

4. Email captures.

```sql
-- replace the email
select id, created_at, email, salary, years_service, months_service, age, offer_amount,
       reason, discrimination, contractual_notice, verdict, minimum, typical_low,
       typical_high, estimated_net, jurisdiction
from email_captures
where lower(email) = lower('person@example.com');
```

5. Verification records. The `code` column is left out on purpose. The `attempts` column is left out too: it is not on the live table until migration `20261115_add_otp_attempts.sql` is applied.

```sql
-- replace the email
select id, email, form_type, expires_at, used, created_at
from otp_codes
where lower(email) = lower('person@example.com');
```

6. Waitlist. Check the live columns first (section 2).

```sql
-- replace the email
select id, email, verified_at, created_at
from employee_waitlist
where lower(email) = lower('person@example.com');
```

7. Resend. In the Resend dashboard, search the recipient and note each email: date, subject and type. Do not copy a verification code into the reply.
8. Admin email inbox. Search `privacy@` and `team@` for the person's email, name, or lead reference (`SC-<first 8 chars>`) and include any correspondence containing their personal data (redacting third-party personal data).
9. Firms. From the lead page, list all firms under "Firms with the contact details", "Firms that received a summary (not accepted)", and "Partner firm", with dates from the timeline.

### Export and mandatory Art. 15 reply

1. In the SQL editor, use "Download CSV" on each result. Save the files in a new folder on your computer, not in the repo.
2. Open each file. Check it holds only this person's rows.
3. Search every file for `claim_token` and for a six-digit code. Neither must appear.
4. **Redact third-party personal data (Art. 15(4) / DPA 2018 Sch. 2 para. 16):** Remove individual solicitor emails or names from `lead_claims.notes` (e.g. `Claimed by solicitor@firm.co.uk` -> `Claimed by firm`), `lead_events.details`, and (if non-owner staff exist later) `lead_events.actor`.
5. Send the files from privacy@settlementcheck.co.uk to the verified address for the person within 1 calendar month. Put them in an **AES-256 encrypted archive** (for example 7-Zip with AES-256 selected). Do not use the older ZipCrypto zip option, which is weak. Send the password by a separate channel.
6. Include the mandatory Art. 15(1)–(2) supplementary information in your reply:
   - the purposes of processing (calculating settlement figures and introducing the employee to an SRA-regulated employment solicitor);
   - the categories of personal data held;
   - all recipients (every firm that received the summary or contact details, plus sub-processors listed in privacy policy section 9);
   - the 24-month retention period (privacy policy section 6);
   - their rights to rectification, erasure, restriction, objection, and to complain to the ICO (`ico.org.uk`);
   - the source of the data (the employee directly, or the partner firm widget if `partner_id` is set);
   - international transfer safeguards (UK-US Data Bridge / UK IDTA, privacy policy section 9);
   - a note that any firm which received their data holds its own copy as an independent controller and can be contacted directly.
7. Delete your local copies once the reply is sent. Keep only the dated note (section 6).

## 5. Erasure

Privacy policy section 6 says data is kept for up to 24 months "unless you request earlier deletion". Lead rows cannot be deleted once they have events: the history table is add-only and its foreign key is `ON DELETE RESTRICT`. So erasure means scrubbing the personal data and keeping a minimal record.

The minimal record kept: the lead ID, the date, and the word "erased" (the `lead_closed` event). The lead row also stays, with its personal columns emptied.

### Preferred method: one-click Cockpit Art. 17 erasure (CRM Phase 3)

1. Open the lead at `/cockpit/leads/[id]/` and verify the data subject's identity (section 1).
2. In the **Data protection (UK GDPR)** section, type `ERASE` in the confirmation field and click **Erase lead data**.
3. The server (`POST /api/cockpit/leads/[id]/erase/`) captures the Art. 19 firm notification list (`firmsWithDetails`, `firmsWithSummary`, and any `partnerFirm`), then calls the atomic `erase_lead_gdpr(lead_id, actor)` Postgres RPC in a single transaction. The RPC deletes matching `email_captures`, `otp_codes`, and `employee_waitlist` rows, releases open holds, redacts solicitor emails in `lead_claims.notes` to the firm name, replaces every `claim_token` for the lead, scrubs all direct identifiers, Art. 9 Special Category Data, and quasi-identifiers on `leads`, sets `sc.lead_events_erasure = 'on'` to scrub prior `lead_events.details`, and appends one minimal `lead_closed` (`{"reason": "erased"}`) event.
4. Immediately use the **Art. 19 firm notification list** shown on screen to email every firm that received details or a summary (plus any partner firm), quoting only the lead reference (`SC-<first 8 chars>`) and date.
5. Delete any manual hand-off or correspondence emails from `privacy@` and `team@`, check Resend logs, and reply to the individual within 1 calendar month confirming erasure and listing any firms notified under Art. 19.

### Manual SQL fallback

### Steps

1. **Find.** Run the read-only queries in section 4. Check how many lead rows match. Note each lead ID.
2. **Tell the firms (UK GDPR Art. 19).** Follow section 3, steps 2 and 4 — notify **every** firm that received either the summary or contact details (plus any partner firm) by lead reference (`SC-<first 8 chars>`) and date to erase the data. Because each firm is an independent controller (privacy policy section 4), also list those firms in your reply to the employee.
3. **Close in the cockpit.** Close each lead with the reason "Erased on request". (The cockpit allows transitioning even an already-closed or day-5-emailed lead to "Erased on request", automatically releases any open holds/offers, and writes a minimal `lead_closed` event with `{"reason": "erased"}` and no note.) Do this before the scrub, because the scrub verifies that event exists.
4. **Check the erasure event.** Run this. It must show `{"reason": "erased"}` and nothing personal.

```sql
-- replace the lead ID
select id, type, details, created_at
from lead_events
where lead_id = '00000000-0000-0000-0000-000000000000'
  and type = 'lead_closed'
  and details = '{"reason": "erased"}'::jsonb
order by created_at desc
limit 1;
```

5. **Scrub.** Run once for each lead ID.

**WRITES DATA: owner only, run in the Supabase SQL editor inside one transaction.**
Before you run it: check the lead ID and email by running the select in step 4 and section 4, step 1, and confirm live columns via section 2. All direct identifiers, **Art. 9 Special Category Data** (`reason`, `discrimination`, `discrimination_flag`), and **quasi-identifiers** (`age`, `salary`, service, offer, estimates, `partner_id`) are scrubbed to `NULL`. Only `id`, `created_at`, `closed_reason = 'erased'`, `closed_at`, `consent`, `email_verified`, and minimal `benchmark_data` (`{"erased": true, "consent_version": ...}`) remain as the Art. 5(2) / Art. 7(1) / Art. 17(3)(e) compliance record. If any statement errors (or if the `lead_closed` erasure event is missing), the transaction aborts and nothing is saved.

```sql
-- WRITES DATA. Replace the lead ID and email before running.
begin;

-- 1. Other tables first, while the lead still holds the email.
delete from email_captures where lower(email) = lower('person@example.com');
delete from otp_codes where lower(email) = lower('person@example.com');
delete from employee_waitlist where lower(email) = lower('person@example.com');

-- 2. The lead row stays as a minimal compliance record; all personal, Art. 9 and quasi-identifying columns are scrubbed.
--    All columns below were verified present on the live `leads` table. (`last_name` and `raw_agreement_text` do not exist.)
update leads set
  first_name          = null,
  email               = 'erased-' || id || '@erased.invalid',   -- email is NOT NULL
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
  -- , last_name = null           -- uncomment if present in live schema
  -- , raw_agreement_text = null  -- uncomment if present in live schema
where id = '00000000-0000-0000-0000-000000000000';

-- 2b. Claim rows. Replace the bearer claim token so the old link stops working, and redact solicitor
--     emails from claim notes (for example "Claimed by solicitor@firm.co.uk" becomes "Claimed by <firm name>").
--     PostgreSQL does not treat & specially; 'g' replaces every occurrence.
update lead_claims
set claim_token = gen_random_uuid()::text
where lead_id = '00000000-0000-0000-0000-000000000000';

update lead_claims c
set notes = regexp_replace(
      c.notes,
      'Claimed by [^[:space:]]+',
      'Claimed by ' || coalesce((select p.firm_name from solicitor_panel p where p.id = c.panel_firm_id), 'firm'),
      'g'
    )
where c.lead_id = '00000000-0000-0000-0000-000000000000'
  and c.notes ~ 'Claimed by [^[:space:]]+@';

-- 3. Event notes. Guarded DO block aborts if the erasure event is missing (prevents silent 0-row scrub).
do $$
declare
  v_lead_id uuid := '00000000-0000-0000-0000-000000000000';
  v_erasure_event_id uuid;
begin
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

-- 4. Check before saving. Expect: the erasure event keeps {"reason": "erased"}, every other event shows {"erased": true}.
select id, type, details, created_at from lead_events
where lead_id = '00000000-0000-0000-0000-000000000000' order by created_at;

commit;   -- use rollback; instead if anything looks wrong
```

6. **Check the result.** Run the section 4 queries again for the old email. They must return no rows. Run `select id, email, first_name, phone, reason, discrimination, salary, age, benchmark_data, closed_reason from leads where id = '<lead ID>'` and verify all personal/Art. 9/quasi-identifying columns are `NULL` (and email is `erased-<id>@erased.invalid`).
7. **Lead claims.** The scrub has already replaced each claim token and redacted solicitor emails in `lead_claims.notes` (step 2b). Confirm it with this query. It must return no rows.

```sql
-- replace the lead ID
select id, notes from lead_claims
where lead_id = '00000000-0000-0000-0000-000000000000'
  and notes ~ 'Claimed by [^[:space:]]+@';
```

If the employee's own personal data was ever typed into a claim note, scrub that row too.
8. **Admin email inbox & Resend.** Delete any manual hand-off or correspondence emails containing the person's personal data from your inbox (`privacy@`, `team@`). In the Resend dashboard, check retention settings and delete sent-email logs if supported; otherwise note that Resend retains transient delivery logs under its processor retention window.
9. **Do not change `consent` or `email_verified`.** They stay alongside `lead_id`, `closed_at`, `closed_reason = 'erased'`, and `consent_version` as the minimal Art. 5(2) / Art. 7(1) compliance record.
10. **Reply** to the person within 1 calendar month. Confirm what was erased, explain that only a minimal non-identifying compliance record (lead ID, date, erasure status) is retained, and list any firms notified under Art. 19 so they can also contact them directly.

## 6. Record keeping

1. For consent withdrawal and subject access requests, open the lead in the cockpit and use Save note.
2. Write the date, the type of request, which firms you notified, and the date you replied. Do not enter the person's name, email, phone, postcode, health/disability/pregnancy/union details, or individual solicitor emails in the note.
3. For an erasure request, **do not** add a note after closing as "Erased on request" (the cockpit blocks post-erasure notes so unscrubbed text cannot accumulate in the append-only table). Keep a minimal compliance log outside the database (date, request type, lead ID only — zero personal data) for accountability under UK GDPR Art. 5(2) (up to 6 years under the Limitation Act 1980).
4. Review this procedure once a quarter and after any change to the privacy policy.

## 7. 24-month deletion reminder

Privacy policy section 6 promises that enquiry data is kept for up to 24 months from the enquiry date. Section 6 of `docs/CRM_LEADS_MONITORING_PLAN.md` says to put the date in the calendar now and build the scheduled job at least a month before the oldest lead turns 24 months old.

- The scheduled job is not built yet.
- Find the oldest lead date: `select min(created_at) from leads;`. Add 24 months. Put a reminder in your calendar for one month before that date, and one for the date itself.
- Until the job exists, treat that date as the deadline for running this procedure by hand for older leads.
- Confirm with the legal reviewer: whether the 24 months run from the enquiry date for leads that were reopened or are still active with a firm.
