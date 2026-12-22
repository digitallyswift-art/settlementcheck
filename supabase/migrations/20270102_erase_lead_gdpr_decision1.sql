-- Erasure fix: align erase_lead_gdpr with the owner's decisions (22 Dec 2026).
-- 1. Solicitor emails in lead_claims.notes are redacted to the firm's name, not wiped.
--    ("Claimed by solicitor@firm.co.uk" becomes "Claimed by <firm name>".)
-- 2. Every claim row for the lead gets a new claim_token, so an old claim link stops working.
-- Replaces the function from 20270101_crm_phase3_firms_compliance_gdpr.sql. Everything else is unchanged.
-- Review, then apply in the Supabase SQL editor. Safe to run more than once.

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
  v_rotated_tokens    integer := 0;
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

  -- Only short-circuit when the personal data has actually been scrubbed. A lead closed as
  -- 'erased' from the cockpit (closed_reason set, no scrub) must still go through the scrub below.
  if v_lead.email like 'erased-%@erased.invalid' then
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

  -- 2. Release any open firm holds or offers.
  update public.lead_claims
  set status = 'released'
  where lead_id = p_lead_id
    and status in ('locked', 'offered');
  get diagnostics v_released_claims = row_count;

  -- 2a. Redact solicitor emails in claim notes to the firm's name (keeps the audit trail
  --     of which firm held the lead, without the individual's address).
  update public.lead_claims c
  set notes = regexp_replace(
        c.notes,
        'Claimed by [^[:space:]]+',
        'Claimed by ' || coalesce(
          (select p.firm_name from public.solicitor_panel p where p.id = c.panel_firm_id),
          'firm'
        ),
        'g'   -- replace every occurrence in notes, not only the first
      )
  where c.lead_id = p_lead_id
    and c.notes ~ 'Claimed by [^[:space:]]+@';
  get diagnostics v_scrubbed_claims = row_count;

  -- 2b. Replace every claim token for this lead, so any previously issued claim link stops working.
  update public.lead_claims
  set claim_token = gen_random_uuid()::text
  where lead_id = p_lead_id;
  get diagnostics v_rotated_tokens = row_count;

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
    'rotated_tokens', v_rotated_tokens,
    'scrubbed_events', v_scrubbed_events,
    'deleted_captures', v_deleted_captures,
    'deleted_otps', v_deleted_otps,
    'deleted_waitlist', v_deleted_waitlist
  );
end;
$$;

revoke all on function public.erase_lead_gdpr(uuid, text) from public, anon, authenticated;
grant execute on function public.erase_lead_gdpr(uuid, text) to service_role;
