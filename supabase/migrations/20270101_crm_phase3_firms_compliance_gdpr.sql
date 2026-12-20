-- CRM Phase 3: Firms compliance tracking, operational fee/credit ledger,
-- 30-day duplicate lookup index, and atomic UK GDPR Art. 17 erasure RPC.
-- Review, then apply in the Supabase SQL editor BEFORE deploying Phase 3 code.
-- Safe to run more than once.

-- 1. Compliance columns on solicitor_panel
alter table public.solicitor_panel
  add column if not exists sra_checked_at  timestamptz,
  add column if not exists pii_expiry_date date,
  add column if not exists terms_version   text,
  add column if not exists terms_signed_at timestamptz;

alter table public.solicitor_panel drop constraint if exists solicitor_panel_terms_version_length_check;
alter table public.solicitor_panel add constraint solicitor_panel_terms_version_length_check
  check (terms_version is null or char_length(terms_version) <= 60);

-- 2. Operational fee and 48-hour credit ledger columns on leads (internal tracking only)
alter table public.leads
  add column if not exists introduction_fee_gbp numeric(10, 2),
  add column if not exists credit_gbp           numeric(10, 2),
  add column if not exists credit_reason        text,
  add column if not exists credited_at          timestamptz;

alter table public.leads drop constraint if exists leads_introduction_fee_gbp_check;
alter table public.leads add constraint leads_introduction_fee_gbp_check
  check (introduction_fee_gbp is null or (introduction_fee_gbp >= 0 and introduction_fee_gbp <= 500000));

alter table public.leads drop constraint if exists leads_credit_gbp_check;
alter table public.leads add constraint leads_credit_gbp_check
  check (credit_gbp is null or (credit_gbp > 0 and credit_gbp <= 500000));

alter table public.leads drop constraint if exists leads_credit_reason_length_check;
alter table public.leads add constraint leads_credit_reason_length_check
  check (credit_reason is null or char_length(credit_reason) <= 500);

alter table public.leads drop constraint if exists leads_credit_pair_check;
alter table public.leads add constraint leads_credit_pair_check
  check ((credit_gbp is null) = (credited_at is null));

-- 3. Extend lead_events.type check constraint with Phase 3 events
alter table public.lead_events drop constraint if exists lead_events_type_check;
alter table public.lead_events add constraint lead_events_type_check check (
  type in (
    'summary_sent',
    'firm_declined',
    'firm_accepted',
    'firm_conflict_cleared',
    'firm_contacted',
    'firm_instructed',
    'firm_completed',
    'note_added',
    'next_action_set',
    'lead_closed',
    'lead_reopened',
    'details_exported',
    'fee_recorded',
    'credit_issued',
    'sar_exported'
  )
);

-- 4. Index for 30-day duplicate lookup by normalised email
create index if not exists leads_lower_email_created_at_idx
  on public.leads (lower(email), created_at desc);

-- 5. Atomic UK GDPR Art. 17 erasure RPC (service_role only)
-- Runs in one transaction: deletes related email rows, releases open holds,
-- scrubs lead_claims.notes, scrubs all direct identifiers, Art. 9 Special Category Data,
-- and quasi-identifiers on leads, scrubs all prior lead_events.details using
-- sc.lead_events_erasure = 'on', and appends a minimal lead_closed (reason=erased) event.
create or replace function public.erase_lead_gdpr(p_lead_id uuid, p_actor text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lead              record;
  v_email             text;
  v_actor             text;
  v_now               timestamptz := now();
  v_released_claims   integer := 0;
  v_scrubbed_claims   integer := 0;
  v_scrubbed_events   integer := 0;
  v_deleted_captures  integer := 0;
  v_deleted_otps      integer := 0;
  v_deleted_waitlist  integer := 0;
  v_col               text;
  v_optional_cols     text[] := array[
    'first_name', 'last_name', 'phone', 'postcode', 'postcode_region',
    'postcode_lat', 'postcode_lng', 'contact_time', 'preferred_time',
    'salary', 'age', 'months_service', 'years_service', 'offer_amount',
    'minimum_estimate', 'typical_low', 'typical_high', 'verdict',
    'reason', 'discrimination', 'discrimination_flag', 'partner_id',
    'source_url', 'next_action', 'next_action_due', 'notes', 'raw_agreement_text'
  ];
  v_set_clauses       text[] := array[]::text[];
begin
  if p_lead_id is null then
    raise exception 'p_lead_id is required' using errcode = '22004';
  end if;

  v_actor := left(coalesce(nullif(btrim(p_actor), ''), 'admin'), 320);

  -- Lock the lead row for the duration of this transaction.
  select id, email, closed_reason, closed_at, benchmark_data
  into v_lead
  from public.leads
  where id = p_lead_id
  for update;

  if not found then
    raise exception 'Lead % not found', p_lead_id using errcode = 'P0002';
  end if;

  if v_lead.closed_reason = 'erased' then
    return jsonb_build_object(
      'lead_id', p_lead_id,
      'already_erased', true,
      'erased_at', v_lead.closed_at
    );
  end if;

  v_email := lower(btrim(coalesce(v_lead.email, '')));

  -- 1. Delete related records matched by lowercase email while lead.email is intact.
  if v_email <> '' and v_email not like 'erased-%@erased.invalid' then
    if to_regclass('public.email_captures') is not null then
      delete from public.email_captures where lower(email) = v_email;
      get diagnostics v_deleted_captures = row_count;
    end if;

    if to_regclass('public.otp_codes') is not null then
      delete from public.otp_codes where lower(email) = v_email;
      get diagnostics v_deleted_otps = row_count;
    end if;

    if to_regclass('public.employee_waitlist') is not null then
      delete from public.employee_waitlist where lower(email) = v_email;
      get diagnostics v_deleted_waitlist = row_count;
    end if;
  end if;

  -- 2. Release any open firm holds or offers, and scrub lead_claims.notes.
  update public.lead_claims
  set status = 'released'
  where lead_id = p_lead_id
    and status in ('locked', 'offered');
  get diagnostics v_released_claims = row_count;

  update public.lead_claims
  set notes = null
  where lead_id = p_lead_id
    and notes is not null;
  get diagnostics v_scrubbed_claims = row_count;

  -- 3. Scrub all direct identifiers, Art. 9 Special Category Data, and quasi-identifiers on leads.
  -- Check live columns dynamically so optional columns never break the update across environments.
  foreach v_col in array v_optional_cols loop
    if exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'leads'
        and column_name = v_col
    ) then
      v_set_clauses := array_append(v_set_clauses, format('%I = null', v_col));
    end if;
  end loop;

  v_set_clauses := array_append(
    v_set_clauses,
    'email = ''erased-'' || id::text || ''@erased.invalid'''
  );
  v_set_clauses := array_append(
    v_set_clauses,
    'benchmark_data = jsonb_build_object(''erased'', true, ''consent_version'', benchmark_data->>''consent_version'')'
  );
  v_set_clauses := array_append(v_set_clauses, 'closed_reason = ''erased''');
  v_set_clauses := array_append(v_set_clauses, 'closed_at = coalesce(closed_at, $1)');

  execute format(
    'update public.leads set %s where id = $2',
    array_to_string(v_set_clauses, ', ')
  ) using v_now, p_lead_id;

  -- 4. Scrub all existing lead_events.details using the erasure trigger exception.
  perform set_config('sc.lead_events_erasure', 'on', true);

  update public.lead_events
  set details = '{"erased": true}'::jsonb
  where lead_id = p_lead_id
    and details <> '{"erased": true}'::jsonb;
  get diagnostics v_scrubbed_events = row_count;

  -- 5. Append one minimal lead_closed (reason=erased) compliance event after scrubbing prior events.
  insert into public.lead_events (lead_id, type, actor, details, created_at)
  values (p_lead_id, 'lead_closed', v_actor, '{"reason": "erased"}'::jsonb, v_now);

  return jsonb_build_object(
    'lead_id', p_lead_id,
    'already_erased', false,
    'erased_at', v_now,
    'released_claims', v_released_claims,
    'scrubbed_claims', v_scrubbed_claims,
    'scrubbed_events', v_scrubbed_events,
    'deleted_captures', v_deleted_captures,
    'deleted_otps', v_deleted_otps,
    'deleted_waitlist', v_deleted_waitlist
  );
end;
$$;

revoke all on function public.erase_lead_gdpr(uuid, text) from public, anon, authenticated;
grant execute on function public.erase_lead_gdpr(uuid, text) to service_role;
