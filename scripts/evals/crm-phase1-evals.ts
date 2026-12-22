// Evals for the Leads CRM, Phase 1. Run with: npx tsx scripts/evals/crm-phase1-evals.ts
// Pure logic, static file checks and an in-memory fake database. Never touches Supabase or Resend.
import fs from 'fs'
import path from 'path'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  CLOSED_REASONS,
  CRM_TEXT_LIMITS,
  ESTIMATED_DEADLINE_NOTE,
  type LeadClaimRow,
  type LeadEventSummary,
  type LeadRow,
} from '../../lib/leads/crm-types'
import { MULTI_FIRM_CONSENT_VERSIONS } from '../../lib/leads/consent-version'
import { formatHoldEnd } from '../../lib/leads/claim-hold'
import { currentFirmLabel, getConsentScope, getEstimatedDeadline, getLeadStage } from '../../lib/leads/lead-stage'
import { buildLeadDetail } from '../../lib/leads/lead-detail-view'
import { evaluateLead, matchesSearch } from '../../lib/leads/lead-evaluation'
import {
  addDaysToDateKey,
  isLondonWorkingDay,
  londonDateKey,
  londonMidnightUtc,
  resolveReceivedRange,
} from '../../lib/leads/london-time'
import { formatWorkingDuration, workingMinutesBetween } from '../../lib/leads/working-time-elapsed'
import { chunk, fetchAllPaged } from '../../lib/leads/paged-fetch'
import { normaliseFirmName, sameFirm } from '../../lib/leads/firm-name'
import {
  REFUSALS,
  checkClose,
  checkDetailsExported,
  checkFirmAccepted,
  checkNote,
  checkReopen,
  checkSetNextAction,
  checkSummarySent,
  parseLeadActionRequest,
  type GuardContext,
} from '../../lib/leads/action-guards'
import { buildWithheldSummary } from '../../lib/leads/lead-summary-text'
import { oneFirmConsentWarning, prepareHandoff, writeHandoff } from '../../lib/leads/record-handoff'
import { previewLeaksIdentity } from '../../lib/leads/dossier-preview'
import { selectNoMatchRecipients } from '../../lib/leads/no-match-selection'
import { buildTimeline } from '../../lib/leads/lead-timeline'

const ROOT = path.resolve(__dirname, '../..')

console.log('====================================================')
console.log(' SettlementCheck Leads CRM Phase 1 Evals')
console.log('====================================================\n')

let total = 0
let passed = 0
const failures: string[] = []
function assert(condition: boolean, message: string, detail?: unknown) {
  total++
  if (condition) {
    passed++
    console.log(`  ✓ [PASS] ${message}`)
  } else {
    failures.push(message)
    console.error(`  ✗ [FAIL] ${message}${detail !== undefined ? ` | got: ${JSON.stringify(detail)}` : ''}`)
  }
}
function section(name: string) {
  console.log(`\n--- ${name} ---`)
}
const same = <T,>(a: T, b: T) => JSON.stringify(a) === JSON.stringify(b)

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------
const MULTI_VERSION = Array.from(MULTI_FIRM_CONSENT_VERSIONS)[0]
const ONE_FIRM_VERSION = 'widget-v2-one-solicitor'
let seq = 0
function uuid(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
}
function makeLead(over: Partial<LeadRow> = {}): LeadRow {
  seq++
  return {
    id: uuid(seq),
    created_at: '2026-12-14T10:00:00.000Z',
    first_name: 'Priya',
    email: `lead${seq}@example.com`,
    phone: '07700900123',
    postcode: 'BS8 1TH',
    postcode_region: 'South West',
    salary: 40000,
    age: 41,
    months_service: 60,
    years_service: 5,
    offer_amount: 10000,
    reason: 'redundancy',
    discrimination: null,
    discrimination_flag: false,
    verdict: 'below',
    minimum_estimate: 15000,
    typical_low: 20000,
    typical_high: 30000,
    contact_time: null,
    preferred_time: null,
    consent: true,
    email_verified: true,
    partner_id: null,
    source_url: null,
    benchmark_data: { consent_version: MULTI_VERSION },
    no_match_email_sent_at: null,
    closed_reason: null,
    closed_at: null,
    next_action: null,
    next_action_due: null,
    ...over,
  }
}
function makeClaim(over: Partial<LeadClaimRow> = {}): LeadClaimRow {
  seq++
  return {
    id: uuid(1000 + seq),
    dossier_id: `dossier_${seq}`,
    lead_id: null,
    panel_firm_id: null,
    status: 'locked',
    locked_at: '2026-12-14T10:00:00.000Z',
    expires_at: '2026-12-14T14:00:00.000Z',
    claimed_at: null,
    notes: null,
    created_at: '2026-12-14T10:00:00.000Z',
    panel_firm_name: 'Firm A',
    ...over,
  }
}
function makeEvent(over: Partial<LeadEventSummary> = {}): LeadEventSummary {
  seq++
  return {
    id: uuid(2000 + seq),
    lead_id: uuid(1),
    type: 'note_added',
    panel_firm_id: null,
    firm_name: null,
    actor: 'admin@example.com',
    created_at: '2026-12-14T10:00:00.000Z',
    ...over,
  }
}
const oneFirm = (over: Partial<LeadRow> = {}) =>
  makeLead({ ...over, benchmark_data: { consent_version: ONE_FIRM_VERSION, ...(over.benchmark_data ?? {}) } })
const D = (s: string) => new Date(s)

function needs(
  lead: LeadRow,
  claims: LeadClaimRow[],
  now: Date,
  events: Pick<LeadEventSummary, 'type' | 'created_at'>[] = []
) {
  return evaluateLead({ lead, claims, events }, now, { includeTest: false }).needsAction
}

// ---------------------------------------------------------------------------
// Stage
// ---------------------------------------------------------------------------
section('Stage (plan 3.2)')
{
  const now = D('2026-12-21T10:00:00Z')
  const future = '2026-12-21T12:00:00Z'
  const past = '2026-12-21T08:00:00Z'
  const stage = (l: LeadRow, c: LeadClaimRow[] = [], o: { includeTest?: boolean } = {}) => getLeadStage(l, c, now, o)

  assert(stage(makeLead({ consent: false })) === 'not_ready', 'no consent gives not_ready')
  assert(stage(makeLead({ email_verified: false })) === 'not_ready', 'email not verified gives not_ready')
  assert(stage(makeLead({ benchmark_data: { is_test: true } })) === 'test', 'is_test gives test')
  assert(stage(makeLead({ benchmark_data: { is_test: true } }), [], { includeTest: true }) === 'available', 'is_test with includeTest shows the real stage')
  assert(stage(makeLead({ closed_at: '2026-12-20T10:00:00Z' })) === 'closed', 'closed_at gives closed')
  assert(stage(makeLead({ no_match_email_sent_at: '2026-12-20T10:00:00Z' })) === 'closed', 'day-5 email sent gives closed')
  {
    const l = makeLead({ closed_at: '2026-12-20T10:00:00Z' })
    assert(stage(l, [makeClaim({ lead_id: l.id, status: 'contacted' })]) === 'closed', 'closed beats a contacted row')
  }
  const l0 = makeLead()
  assert(stage(l0, [makeClaim({ status: 'contacted' })]) === 'contacted', 'contacted row gives contacted')
  assert(stage(l0, [makeClaim({ status: 'claimed' })]) === 'accepted', 'claimed row gives accepted')
  assert(stage(l0, [makeClaim({ status: 'dispatched_pms' })]) === 'accepted', 'dispatched_pms row gives accepted')
  assert(stage(l0, [makeClaim({ status: 'locked', expires_at: future })]) === 'waiting', 'locked in the future gives waiting')
  assert(stage(l0, [makeClaim({ status: 'offered', expires_at: future })]) === 'waiting', 'offered in the future gives waiting')
  assert(stage(l0, [makeClaim({ status: 'locked', expires_at: past })]) === 'available', 'locked in the past gives available')
  assert(stage(makeLead({ partner_id: 'p1' })) === 'partner_referral', 'partner lead with no rows gives partner_referral')
  assert(stage(makeLead({ partner_id: 'p1' }), [makeClaim({ status: 'claimed' })]) === 'accepted', 'partner plus claimed gives accepted')
  assert(stage(l0) === 'available', 'no rows gives available')
  assert(stage(l0, [makeClaim({ status: 'claimed', claimed_at: past }), makeClaim({ status: 'released' })]) === 'accepted', 'accepted row still wins over a released row')
  assert(stage(l0, [makeClaim({ status: 'released' })]) === 'available', 'a released-only lead is available (accepted then released)')
  assert(
    stage(l0, [makeClaim({ status: 'released' }), makeClaim({ status: 'locked', expires_at: future, panel_firm_name: 'Firm B' })]) === 'waiting',
    'released plus a new locked row for another firm gives waiting'
  )
  assert(
    stage(l0, [
      makeClaim({ status: 'locked', expires_at: future, panel_firm_name: 'A' }),
      makeClaim({ status: 'released', panel_firm_name: 'B' }),
      makeClaim({ status: 'expired', panel_firm_name: 'C' }),
    ]) === 'waiting',
    'A locked future, B released, C expired gives waiting'
  )
}

// ---------------------------------------------------------------------------
// Estimated deadline
// ---------------------------------------------------------------------------
section('Estimated deadline (decision 5)')
{
  const created = '2026-12-14T10:00:00.000Z'
  const withAnswer = (a: string) => makeLead({ created_at: created, benchmark_data: { conflict_check: { signing_deadline: a } } })
  assert(getEstimatedDeadline(withAnswer('within_48h')).estimatedAt === '2026-12-16T10:00:00.000Z', 'within_48h is created_at + 48 hours')
  assert(getEstimatedDeadline(withAnswer('this_week')).estimatedAt === '2026-12-21T10:00:00.000Z', 'this_week is created_at + 7 days')
  assert(getEstimatedDeadline(withAnswer('ten_plus_days')).estimatedAt === null, 'ten_plus_days gives no date')
  assert(getEstimatedDeadline(withAnswer('no_deadline')).estimatedAt === null, 'no_deadline gives no date')
  assert(getEstimatedDeadline(makeLead()).estimatedAt === null && getEstimatedDeadline(makeLead()).answer === null, 'missing answer gives no date')
  assert(getEstimatedDeadline(withAnswer('nonsense')).estimatedAt === null, 'unknown answer gives no date')
  const fallback = makeLead({ created_at: created, benchmark_data: { signing_urgency: 'within_48h' } })
  assert(getEstimatedDeadline(fallback).estimatedAt === '2026-12-16T10:00:00.000Z', 'signing_urgency fallback works')
  assert(getEstimatedDeadline(fallback).note === "estimated from the employee's answer" && ESTIMATED_DEADLINE_NOTE === getEstimatedDeadline(fallback).note, 'note text is "estimated from the employee\'s answer"')
  assert(getEstimatedDeadline(withAnswer('within_48h')).answerLabel === 'Within 48 hours', 'answer label is shown')
}

// ---------------------------------------------------------------------------
// Needs action
// ---------------------------------------------------------------------------
section('Needs action (plan 4.5)')
{
  // Rule 1
  const fri = makeLead({ created_at: '2026-12-18T15:00:00Z' })
  assert(!needs(fri, [], D('2026-12-21T10:00:00Z')).includes('available_too_long'), 'rule 1: available since Fri 15:00, false at Mon 10:00')
  assert(needs(fri, [], D('2026-12-21T10:31:00Z')).includes('available_too_long'), 'rule 1: true at Mon 10:31')
  const thu = makeLead({ created_at: '2026-12-24T15:00:00Z' })
  assert(!needs(thu, [], D('2026-12-28T12:00:00Z')).includes('available_too_long'), 'rule 1: false on Mon 28 Dec (bank holiday)')
  assert(!needs(thu, [], D('2026-12-29T10:00:00Z')).includes('available_too_long'), 'rule 1: false on Tue 29 at 10:00')
  assert(needs(thu, [], D('2026-12-29T10:31:00Z')).includes('available_too_long'), 'rule 1: true on Tue 29 at 10:31')

  // Rule 2a
  const hold = (expires: string) => [makeClaim({ status: 'locked', locked_at: '2026-12-18T12:00:00Z', expires_at: expires })]
  const h1 = makeLead({ created_at: '2026-12-18T12:00:00Z' })
  assert(needs(h1, hold('2026-12-21T09:20:00Z'), D('2026-12-18T17:00:00Z')).includes('hold_ending_soon'), 'rule 2a: Fri 17:00, hold ending Mon 09:20 is ending soon')
  assert(!needs(h1, hold('2026-12-21T10:00:00Z'), D('2026-12-18T17:00:00Z')).includes('hold_ending_soon'), 'rule 2a: Fri 17:00, hold ending Mon 10:00 is not')
  const h2 = makeLead({ created_at: '2026-12-24T12:00:00Z' })
  assert(
    needs(h2, [makeClaim({ status: 'locked', locked_at: '2026-12-24T12:00:00Z', expires_at: '2026-12-29T09:15:00Z' })], D('2026-12-24T17:00:00Z')).includes('hold_ending_soon'),
    'rule 2a: Thu 24 17:00, hold ending Tue 29 09:15 is ending soon (bank holidays skipped)'
  )

  // Rule 2b
  const h3 = makeLead({ created_at: '2026-12-21T08:00:00Z' })
  assert(
    needs(h3, [makeClaim({ status: 'locked', locked_at: '2026-12-21T08:00:00Z', expires_at: '2026-12-21T09:30:00Z' })], D('2026-12-21T10:00:00Z')).includes('hold_ended_no_reply'),
    'rule 2b: overdue locked row gives hold_ended_no_reply'
  )
  assert(
    needs(h3, [makeClaim({ status: 'expired', locked_at: '2026-12-21T08:00:00Z', expires_at: '2026-12-21T09:30:00Z' })], D('2026-12-21T10:00:00Z')).includes('hold_ended_no_reply'),
    'rule 2b: latest row expired with stage available gives hold_ended_no_reply'
  )
  assert(
    !needs(h3, [makeClaim({ status: 'released', locked_at: '2026-12-21T08:00:00Z' })], D('2026-12-21T09:10:00Z')).includes('hold_ended_no_reply'),
    'rule 2b: a released row does not give hold_ended_no_reply'
  )

  // Rule 3
  const acc = makeLead({ created_at: '2026-12-18T10:00:00Z' })
  const accClaim = [makeClaim({ status: 'claimed', locked_at: '2026-12-18T16:00:00Z', claimed_at: '2026-12-18T16:00:00Z', expires_at: '2026-12-18T16:00:00Z' })]
  assert(!needs(acc, accClaim, D('2026-12-21T15:59:00Z')).includes('accepted_no_contact'), 'rule 3: claimed Fri 16:00, false at Mon 15:59')
  assert(needs(acc, accClaim, D('2026-12-21T16:01:00Z')).includes('accepted_no_contact'), 'rule 3: true at Mon 16:01')

  // Rule 4
  const due = (d: string | null) => makeLead({ created_at: '2026-12-20T10:00:00Z', next_action: d ? 'Ring the employee' : null, next_action_due: d })
  assert(needs(due('2026-12-21'), [], D('2026-12-21T09:00:00Z')).includes('next_action_due'), 'rule 4: due today is true')
  assert(!needs(due('2026-12-22'), [], D('2026-12-21T09:00:00Z')).includes('next_action_due'), 'rule 4: due tomorrow is false')
  assert(needs(due('2026-12-20'), [], D('2026-12-21T09:00:00Z')).includes('next_action_due'), 'rule 4: overdue is true')
  const bst = (d: string) => makeLead({ created_at: '2026-06-01T10:00:00Z', next_action: 'Ring', next_action_due: d })
  const bstNow = D('2026-06-10T23:30:00Z')
  assert(londonDateKey(bstNow) === '2026-06-11', 'London is already 11 June at 23:30Z in June')
  assert(needs(bst('2026-06-11'), [], bstNow).includes('next_action_due'), 'rule 4: due 11 June is true at 23:30Z on 10 June (BST evening)')
  assert(!needs(bst('2026-06-12'), [], bstNow).includes('next_action_due'), 'rule 4: due 12 June is false at that time')
  const partner = makeLead({
    partner_id: 'p1',
    created_at: '2026-12-10T10:00:00Z',
    next_action: 'Chase',
    next_action_due: '2026-12-21',
    benchmark_data: { consent_version: ONE_FIRM_VERSION, conflict_check: { signing_deadline: 'within_48h' } },
  })
  assert(same(needs(partner, [], D('2026-12-21T12:00:00Z')), ['next_action_due']), 'partner referral: only rule 4 applies', needs(partner, [], D('2026-12-21T12:00:00Z')))
  assert(same(needs(makeLead({ partner_id: 'p1', created_at: '2026-12-10T10:00:00Z' }), [], D('2026-12-21T12:00:00Z')), []), 'partner referral with nothing due gives no reasons')

  // Rule 5
  const now5 = D('2026-12-21T10:00:00Z')
  const dl = (answer: string, created: string) => makeLead({ created_at: created, benchmark_data: { consent_version: MULTI_VERSION, conflict_check: { signing_deadline: answer } } })
  assert(needs(dl('within_48h', '2026-12-20T10:00:00Z'), [], now5).includes('deadline_close'), 'rule 5: within_48h and not accepted is true')
  assert(
    !needs(dl('within_48h', '2026-12-20T10:00:00Z'), [makeClaim({ status: 'claimed', claimed_at: '2026-12-21T09:00:00Z', locked_at: '2026-12-21T09:00:00Z' })], now5).includes('deadline_close'),
    'rule 5: within_48h but accepted is false'
  )
  assert(needs(dl('this_week', '2026-12-15T10:00:00Z'), [], now5).includes('deadline_close'), 'rule 5: this_week created 6 days ago is true')
  assert(!needs(dl('this_week', '2026-12-20T10:00:00Z'), [], now5).includes('deadline_close'), 'rule 5: this_week created 1 day ago is false')

  // Rule 6
  const one = oneFirm({ created_at: '2026-12-21T09:00:00Z' })
  assert(needs(one, [makeClaim({ status: 'released' })], now5).includes('one_firm_declined'), 'rule 6: one-firm consent plus released row is true')
  const multi = makeLead({ created_at: '2026-12-21T09:00:00Z' })
  assert(!needs(multi, [makeClaim({ status: 'released' })], now5).includes('one_firm_declined'), 'rule 6: multi-firm consent is false')
  assert(needs(one, [], now5, [{ type: 'firm_declined', created_at: '2026-12-21T09:30:00Z' }]).includes('one_firm_declined'), 'rule 6: a firm_declined event alone is true')

  // Excluded stages
  const manyReasons = { next_action: 'x', next_action_due: '2026-12-01', created_at: '2026-12-01T10:00:00Z' }
  assert(same(needs(makeLead({ ...manyReasons, closed_at: '2026-12-20T10:00:00Z' }), [], now5), []), 'closed lead gives no reasons')
  assert(same(needs(makeLead({ ...manyReasons, benchmark_data: { is_test: true } }), [], now5), []), 'test lead gives no reasons')
  assert(same(needs(makeLead({ ...manyReasons, consent: false }), [], now5), []), 'not-ready lead gives no reasons')
  assert(getConsentScope(oneFirm()) === 'one_firm' && getConsentScope(makeLead()) === 'several_firms', 'consent scope follows MULTI_FIRM_CONSENT_VERSIONS')
}

// ---------------------------------------------------------------------------
// Timeline
// ---------------------------------------------------------------------------
section('Timeline')
{
  const l = makeLead()
  const claims = [makeClaim({ lead_id: l.id, status: 'expired', locked_at: '2026-12-14T10:00:00Z', expires_at: '2026-12-14T14:00:00Z' })]
  const t = buildTimeline(claims, [])
  assert(t.length === 2 && t[0].at <= t[1].at, 'timeline: an expired claim gives a start and an end entry, oldest first', t.map((x) => x.label))
  assert(t.some((e) => e.label === 'Hold ended, no reply'), 'timeline: expired claim shows "Hold ended, no reply"')
}

// ---------------------------------------------------------------------------
// London time
// ---------------------------------------------------------------------------
section('London time')
{
  const table: [string, string][] = [
    ['2026-03-29', '2026-03-29T00:00:00.000Z'],
    ['2026-03-30', '2026-03-29T23:00:00.000Z'],
    ['2026-10-25', '2026-10-24T23:00:00.000Z'],
    ['2026-10-26', '2026-10-26T00:00:00.000Z'],
    ['2027-03-28', '2027-03-28T00:00:00.000Z'],
    ['2027-03-29', '2027-03-28T23:00:00.000Z'],
    ['2027-10-31', '2027-10-30T23:00:00.000Z'],
    ['2027-11-01', '2027-11-01T00:00:00.000Z'],
  ]
  for (const [day, utc] of table) {
    const got = londonMidnightUtc(day).toISOString()
    assert(got === utc, `London midnight ${day} is ${utc}`, got)
  }
  const hours = (day: string) => (londonMidnightUtc(addDaysToDateKey(day, 1)).getTime() - londonMidnightUtc(day).getTime()) / 3600000
  assert(hours('2026-03-29') === 23, 'London day 2026-03-29 is 23 hours')
  assert(hours('2027-03-28') === 23, 'London day 2027-03-28 is 23 hours')
  assert(hours('2026-10-25') === 25, 'London day 2026-10-25 is 25 hours')
  assert(hours('2027-10-31') === 25, 'London day 2027-10-31 is 25 hours')
  assert(hours('2026-12-21') === 24, 'an ordinary day is 24 hours')
  assert(addDaysToDateKey('2026-12-31', 1) === '2027-01-01' && addDaysToDateKey('2026-03-01', -1) === '2026-02-28', 'addDaysToDateKey crosses month and year')
  assert(isLondonWorkingDay(D('2026-12-21T12:00:00Z')) && !isLondonWorkingDay(D('2026-12-28T12:00:00Z')) && !isLondonWorkingDay(D('2026-12-19T12:00:00Z')), 'working day: Mon yes, bank holiday no, Saturday no')

  const custom = resolveReceivedRange({ range: 'custom', from: '2026-10-25', to: '2026-10-25' }, D('2026-12-20T10:00:00Z'))
  assert(custom.ok && custom.fromIso === '2026-10-24T23:00:00.000Z' && custom.toIsoExclusive === '2026-10-26T00:00:00.000Z', 'custom 2026-10-25 to 2026-10-25 covers the 25-hour day', custom)
  const seven = resolveReceivedRange({ range: '7d' }, D('2026-12-20T10:00:00Z'))
  assert(seven.ok && seven.fromIso === '2026-12-14T00:00:00.000Z' && seven.toIsoExclusive === null, '7d at 2026-12-20T10:00Z starts 2026-12-14T00:00Z', seven)
  const all = resolveReceivedRange({}, D('2026-12-20T10:00:00Z'))
  assert(all.ok && all.fromIso === null && all.view.key === 'all', 'default range is all time')
  assert(!resolveReceivedRange({ range: 'custom', from: '2026-12-10', to: '2026-12-01' }, D('2026-12-20T10:00:00Z')).ok, 'from after to is refused')
  assert(!resolveReceivedRange({ range: 'custom', from: '2026-13-01', to: '2026-12-01' }, D('2026-12-20T10:00:00Z')).ok, 'a bad date is refused')
  assert(!resolveReceivedRange({ range: 'custom', from: '2026-02-30', to: '2026-03-01' }, D('2026-12-20T10:00:00Z')).ok, 'a date that does not exist is refused')
  assert(!resolveReceivedRange({ range: 'forever' }, D('2026-12-20T10:00:00Z')).ok, 'an unknown range is refused')
}

// ---------------------------------------------------------------------------
// Working time elapsed
// ---------------------------------------------------------------------------
section('Working time elapsed')
{
  assert(workingMinutesBetween(D('2026-12-18T15:00:00Z'), D('2026-12-21T10:30:00Z')).minutes === 240, 'Fri 15:00 to Mon 10:30 is 240 minutes')
  assert(workingMinutesBetween(D('2026-12-24T15:00:00Z'), D('2026-12-29T10:30:00Z')).minutes === 240, 'Thu 24 15:00 to Tue 29 10:30 is 240 minutes (bank holidays skipped)')
  assert(workingMinutesBetween(D('2026-12-21T12:00:00Z'), D('2026-12-21T11:00:00Z')).minutes === 0, 'to before from is 0')
  assert(workingMinutesBetween(D('2026-12-19T10:00:00Z'), D('2026-12-20T10:00:00Z')).minutes === 0, 'a weekend counts as 0')
  assert(formatWorkingDuration(30, false) === 'Under 1 working hour', 'label: 30 minutes')
  assert(formatWorkingDuration(60, false) === '1 working hour', 'label: 1 working hour')
  assert(formatWorkingDuration(240, false) === '4 working hours', 'label: 4 working hours')
  assert(formatWorkingDuration(510, false) === '1 working day', 'label: 1 working day')
  assert(formatWorkingDuration(1020, false) === '2 working days', 'label: 2 working days')
  const capped = workingMinutesBetween(D('2026-12-21T09:00:00Z'), D('2027-12-21T09:00:00Z'))
  assert(capped.capped && capped.minutes === 60 * 510, 'a year of elapsed time is capped at 60 working days', capped)
  assert(formatWorkingDuration(capped.minutes, true) === 'More than 60 working days', 'capped label')
}

// ---------------------------------------------------------------------------
// Guards
// ---------------------------------------------------------------------------
section('Action guards')
{
  const now = D('2026-12-21T10:00:00Z')
  const ctx = (
    lead: LeadRow,
    claims: LeadClaimRow[] = [],
    events: GuardContext['events'] = [],
    partnerFirm: GuardContext['partnerFirm'] = null
  ): GuardContext => ({ lead, claims, events, now, partnerFirm })
  const refused = (r: { ok: boolean; message?: string }, msg: string) => r.ok === false && r.message === msg
  const manualA = (lead: LeadRow, over: Partial<LeadClaimRow> = {}) =>
    makeClaim({
      lead_id: lead.id,
      dossier_id: `manual_${lead.id}`,
      panel_firm_name: null,
      notes: 'Manual summary sent to Firm A',
      status: 'released',
      ...over,
    })

  // One-firm consent
  const one = oneFirm()
  const sumA = checkSummarySent(ctx(one, [manualA(one)]), { firmName: 'Firm B', panelFirmId: null })
  assert(refused(sumA, REFUSALS.ONE_FIRM('Firm A')), 'one-firm: a second summary_sent to a different firm is refused (ONE_FIRM)', sumA)
  const accB = checkFirmAccepted(ctx(one, [manualA(one)]), { firmName: 'Firm B', panelFirmId: null })
  assert(refused(accB, REFUSALS.ONE_FIRM('Firm A')), 'one-firm: firm_accepted for a different firm is refused', accB)
  assert(checkSummarySent(ctx(one, [manualA(one, { status: 'expired' })]), { firmName: 'Firm A', panelFirmId: null }).ok, 'one-firm: the same firm after its hold expired is allowed')
  assert(checkSummarySent(ctx(one, [manualA(one, { status: 'expired' })]), { firmName: 'firm a', panelFirmId: null }).ok, 'one-firm: the same firm in different case is allowed')
  const openExpires = '2026-12-21T13:00:00Z'
  const open = checkSummarySent(ctx(one, [manualA(one, { status: 'locked', expires_at: openExpires })]), { firmName: 'Firm A', panelFirmId: null })
  assert(refused(open, REFUSALS.OPEN_HOLD_SAME_FIRM('Firm A', formatHoldEnd(D(openExpires)))), 'one-firm: the same firm with an open hold is refused', open)
  const evOnly = checkSummarySent(ctx(one, [], [{ type: 'firm_declined', firm_name: 'Firm A', panel_firm_id: null, created_at: '2026-12-20T10:00:00Z' }]), { firmName: 'Firm B', panelFirmId: null })
  assert(refused(evOnly, REFUSALS.ONE_FIRM('Firm A')), 'one-firm: a firm recorded only by an event also blocks a different firm', evOnly)
  assert(checkSummarySent(ctx(one), { firmName: 'Firm A', panelFirmId: null }).ok, 'one-firm: the first firm is allowed')
  const multi = makeLead()
  assert(checkSummarySent(ctx(multi, [manualA(multi)]), { firmName: 'Firm B', panelFirmId: null }).ok, 'multi-firm consent allows a second firm (summary_sent)')
  assert(checkFirmAccepted(ctx(multi, [manualA(multi)]), { firmName: 'Firm B', panelFirmId: null }).ok, 'multi-firm consent allows a second firm (firm_accepted)')

  // Partner leads
  const pl = makeLead({ partner_id: 'partner-ref-1' })
  const pf = { panelFirmId: 'panel-1', firmName: 'Smith & Co LLP' }
  const other = checkSummarySent(ctx(pl, [], [], pf), { firmName: 'Jones Solicitors', panelFirmId: null })
  assert(refused(other, REFUSALS.PARTNER_ONLY('Smith & Co LLP')), 'partner: another firm is refused (PARTNER_ONLY)', other)
  assert(checkSummarySent(ctx(pl, [], [], pf), { firmName: 'Anything', panelFirmId: 'panel-1' }).ok, 'partner: the same firm matched by panel id is allowed')
  assert(checkSummarySent(ctx(pl, [], [], pf), { firmName: 'smith and co', panelFirmId: null }).ok, 'partner: "smith and co" matches "Smith & Co LLP"')
  const unknown = checkSummarySent(ctx(pl, [], [], null), { firmName: 'Smith & Co LLP', panelFirmId: null })
  assert(refused(unknown, REFUSALS.PARTNER_UNKNOWN('partner-ref-1')), 'partner: an unknown partner is refused (PARTNER_UNKNOWN)', unknown)
  assert(normaliseFirmName('Smith & Co LLP') === normaliseFirmName('smith and co') && !sameFirm({ firmName: 'Smith Co', panelFirmId: null }, { firmName: 'Jones Co', panelFirmId: null }), 'firm-name normalisation')
  assert(!sameFirm({ firmName: '', panelFirmId: null }, { firmName: '', panelFirmId: null }), 'two empty firm names are not the same firm')

  // Other refusals
  const f = { firmName: 'Firm A', panelFirmId: null }
  assert(refused(checkSummarySent(ctx(makeLead({ consent: false })), f), REFUSALS.NOT_READY), 'summary_sent: no consent refused')
  assert(refused(checkSummarySent(ctx(makeLead({ closed_at: '2026-12-20T10:00:00Z' })), f), REFUSALS.CLOSED), 'summary_sent: closed lead refused')
  const day5At = '2026-12-19T09:00:00Z'
  assert(refused(checkSummarySent(ctx(makeLead({ no_match_email_sent_at: day5At })), f), REFUSALS.DAY5_SENT(formatHoldEnd(D(day5At)))), 'summary_sent: day-5 sent refused')
  const acc = makeLead()
  assert(
    refused(checkSummarySent(ctx(acc, [manualA(acc, { status: 'claimed' })]), { firmName: 'Firm C', panelFirmId: null }), REFUSALS.ALREADY_ACCEPTED('Firm A')),
    'summary_sent: already accepted refused'
  )
  assert(!checkSummarySent(ctx(makeLead()), { firmName: '   ', panelFirmId: null }).ok, 'summary_sent: blank firm name refused')
  assert(refused(checkClose(ctx(makeLead()), 'other', ''), REFUSALS.CLOSE_NOTE_REQUIRED), 'close: Other without a note refused')
  assert(checkClose(ctx(makeLead()), 'other', 'Employee called').ok, 'close: Other with a note allowed')
  const holdLead = makeLead()
  assert(
    refused(checkClose(ctx(holdLead, [makeClaim({ lead_id: holdLead.id, status: 'locked', expires_at: '2026-12-21T13:00:00Z' })]), 'no_firm_found'), REFUSALS.CLOSE_OPEN_HOLD('Firm A')),
    'close: with an open hold refused'
  )
  assert(refused(checkClose(ctx(makeLead({ closed_at: '2026-12-20T10:00:00Z' })), 'spam'), REFUSALS.ALREADY_CLOSED), 'close: already closed refused')
  assert(checkClose(ctx(makeLead()), 'consent_withdrawn').ok, 'close: a plain lead can be closed')
  assert(
    checkClose(ctx(holdLead, [makeClaim({ lead_id: holdLead.id, status: 'locked', expires_at: '2026-12-21T13:00:00Z' })]), 'consent_withdrawn').ok,
    'close: consent_withdrawn allowed even while a firm holds the lead'
  )
  assert(
    checkClose(ctx(holdLead, [makeClaim({ lead_id: holdLead.id, status: 'locked', expires_at: '2026-12-21T13:00:00Z' })]), 'erased').ok,
    'close: erased allowed even while a firm holds the lead'
  )
  assert(
    checkClose(ctx(makeLead({ closed_at: '2026-12-20T10:00:00Z', closed_reason: 'consent_withdrawn' })), 'erased').ok,
    'close: consent_withdrawn lead can transition to erased'
  )
  assert(
    checkClose(ctx(makeLead({ no_match_email_sent_at: day5At })), 'erased').ok,
    'close: day-5 closed lead can transition to erased'
  )
  assert(
    refused(checkClose(ctx(makeLead({ closed_at: '2026-12-20T10:00:00Z', closed_reason: 'erased' })), 'erased'), REFUSALS.ALREADY_CLOSED),
    'close: already erased refused'
  )
  assert(
    refused(checkClose(ctx(makeLead()), 'erased', 'Do not keep notes'), REFUSALS.ERASE_NO_NOTE),
    'close: erased with a note refused'
  )
  assert(
    refused(checkReopen(ctx(makeLead({ closed_at: '2026-12-20T10:00:00Z', closed_reason: 'erased' }))), REFUSALS.REOPEN_ERASED),
    'reopen: erased refused'
  )
  assert(
    refused(checkReopen(ctx(makeLead({ closed_at: '2026-12-20T10:00:00Z', closed_reason: 'consent_withdrawn' }))), REFUSALS.REOPEN_CONSENT_WITHDRAWN),
    'reopen: consent_withdrawn refused'
  )
  assert(
    refused(checkReopen(ctx(makeLead({ no_match_email_sent_at: day5At, closed_at: day5At }))), REFUSALS.REOPEN_DAY5),
    'reopen: after the day-5 email refused'
  )
  assert(refused(checkReopen(ctx(makeLead())), REFUSALS.NOT_CLOSED), 'reopen: an open lead refused')
  assert(checkReopen(ctx(makeLead({ closed_at: '2026-12-20T10:00:00Z', closed_reason: 'spam' }))).ok, 'reopen: a manually closed lead allowed')

  // Post-erasure & post-withdrawal action locks
  const erasedLead = makeLead({ closed_at: '2026-12-20T10:00:00Z', closed_reason: 'erased' })
  const withdrawnLead = makeLead({ closed_at: '2026-12-20T10:00:00Z', closed_reason: 'consent_withdrawn' })
  assert(refused(checkNote(ctx(erasedLead)), REFUSALS.LOCKED_AFTER_ERASED), 'note: refused after erased')
  assert(checkNote(ctx(withdrawnLead)).ok, 'note: allowed after consent_withdrawn (to record firm notifications)')
  assert(refused(checkSetNextAction(ctx(erasedLead)), REFUSALS.LOCKED_AFTER_ERASED), 'set_next_action: refused after erased')
  assert(refused(checkSetNextAction(ctx(withdrawnLead)), REFUSALS.LOCKED_AFTER_WITHDRAWN), 'set_next_action: refused after consent_withdrawn')
  assert(refused(checkDetailsExported(ctx(erasedLead)), REFUSALS.LOCKED_AFTER_ERASED), 'details_exported: refused after erased')
  assert(refused(checkDetailsExported(ctx(withdrawnLead)), REFUSALS.LOCKED_AFTER_WITHDRAWN), 'details_exported: refused after consent_withdrawn')

  // Overdue hold & detail view checks (Art. 19 summary recipients, summary suppression, live waiting firm)
  const overdueAndLiveLead = makeLead()
  const overdueClaim = makeClaim({
    lead_id: overdueAndLiveLead.id,
    status: 'locked',
    expires_at: '2026-12-21T08:00:00Z',
    panel_firm_name: 'Firm Overdue',
  })
  const liveClaim = makeClaim({
    lead_id: overdueAndLiveLead.id,
    status: 'locked',
    expires_at: '2026-12-21T15:00:00Z',
    panel_firm_name: 'Firm Live',
  })
  assert(
    currentFirmLabel('waiting', [overdueClaim, liveClaim], D('2026-12-21T10:00:00Z')) === 'Firm Live',
    'currentFirmLabel: waiting excludes overdue unswept holds'
  )
  const detailOverdue = buildLeadDetail({
    lead: overdueAndLiveLead,
    claims: [overdueClaim, liveClaim],
    events: [],
    now: D('2026-12-21T10:00:00Z'),
    partnerFirm: null,
    partnerLookupError: null,
    panelFirms: [],
  })
  assert(
    detailOverdue.claims[0].canDecline === true && detailOverdue.claims[0].isOverdue === true && detailOverdue.claims[0].isOpen === false,
    'lead-detail-view: overdue open claim is declinable and flagged isOverdue'
  )
  assert(
    detailOverdue.firmsWithSummary.includes('Firm Overdue') && detailOverdue.firmsWithSummary.includes('Firm Live'),
    'lead-detail-view: firmsWithSummary lists firms that received a summary (Art. 19)'
  )
  assert(
    !detailOverdue.needsAction.includes('hold_ended_no_reply'),
    'needs-action: hold_ended_no_reply clears while another firm has a live hold'
  )
  const detailWithdrawn = buildLeadDetail({
    lead: withdrawnLead,
    claims: [],
    events: [],
    now: D('2026-12-21T10:00:00Z'),
    partnerFirm: null,
    partnerLookupError: null,
    panelFirms: [],
  })
  assert(
    detailWithdrawn.summary.text === null && Boolean(detailWithdrawn.summary.error),
    'lead-detail-view: withheld summary suppressed for consent_withdrawn leads'
  )

  // Parsing
  const uid = uuid(9)
  const bad = (b: unknown) => parseLeadActionRequest(b).ok === false
  assert(bad({ action: 'explode' }), 'parse: unknown action rejected')
  assert(bad(null) && bad([]) && bad('x'), 'parse: non-object bodies rejected')
  assert(bad({ action: 'note', note: 'x'.repeat(CRM_TEXT_LIMITS.note + 1) }), 'parse: a note over the limit rejected')
  assert(bad({ action: 'note', note: '   ' }), 'parse: a blank note rejected')
  assert(bad({ action: 'firm_declined', claimId: 'not-a-uuid', reason: 'Conflict' }), 'parse: a bad claimId rejected')
  assert(bad({ action: 'firm_declined', claimId: uid, reason: '' }), 'parse: a blank decline reason rejected')
  assert(bad({ action: 'set_next_action', text: 'Ring', due: '2026-02-30' }), 'parse: an impossible due date rejected')
  assert(bad({ action: 'set_next_action', text: 'Ring', due: '21/12/2026' }), 'parse: a badly formatted due date rejected')
  assert(bad({ action: 'set_next_action', text: '', due: '2026-12-21' }), 'parse: a due date without text rejected')
  assert(bad({ action: 'close', reason: 'made_up' }), 'parse: an unknown close reason rejected')
  assert(bad({ action: 'close', reason: 'other' }), 'parse: close Other without a note rejected')
  assert(bad({ action: 'details_exported', fields: ['password'] }) && bad({ action: 'details_exported', fields: [] }), 'parse: bad export fields rejected')
  assert(bad({ action: 'summary_sent', firmName: 'Firm A', panelFirmId: 'nope' }), 'parse: a bad panel firm id rejected')
  assert(bad({ action: 'summary_sent', firmName: 'x'.repeat(CRM_TEXT_LIMITS.firmName + 1) }), 'parse: an overlong firm name rejected')
  const good = parseLeadActionRequest({ action: 'set_next_action', text: ' Ring ', due: '2026-12-21' })
  assert(good.ok && good.request.action === 'set_next_action' && good.request.text === 'Ring', 'parse: a good next action is trimmed and accepted')
  assert(parseLeadActionRequest({ action: 'reopen' }).ok, 'parse: reopen accepted')
  assert(CLOSED_REASONS.every((r) => r === 'other' ? true : parseLeadActionRequest({ action: 'close', reason: r }).ok), 'parse: every close reason except other needs no note')
}

// ---------------------------------------------------------------------------
// record-handoff with a fake database
// ---------------------------------------------------------------------------
section('record-handoff')
{
  type Row = Record<string, any>
  interface Db {
    leads: Row[]
    lead_claims: Row[]
    solicitor_panel: Row[]
  }
  const log = { inserts: [] as Row[], updates: [] as { patch: Row; ids: string[] }[] }
  function fakeClient(db: Db): SupabaseClient {
    let n = 0
    return {
      from(table: keyof Db) {
        const filters: ((r: Row) => boolean)[] = []
        let op: 'select' | 'insert' | 'update' = 'select'
        let payload: Row = {}
        let limitN = Infinity
        let mode: 'many' | 'one' | 'maybe' = 'many'
        const b: any = {
          select() {
            return b
          },
          eq(col: string, v: unknown) {
            filters.push((r) => r[col] === v)
            return b
          },
          in(col: string, vals: unknown[]) {
            filters.push((r) => vals.includes(r[col]))
            return b
          },
          ilike(col: string, pattern: string) {
            const want = pattern.replace(/\\(.)/g, '$1').toLowerCase()
            filters.push((r) => String(r[col]).toLowerCase() === want)
            return b
          },
          limit(k: number) {
            limitN = k
            return b
          },
          insert(row: Row) {
            op = 'insert'
            payload = row
            return b
          },
          update(patch: Row) {
            op = 'update'
            payload = patch
            return b
          },
          maybeSingle() {
            mode = 'maybe'
            return b
          },
          single() {
            mode = 'one'
            return b
          },
          then(resolve: (v: any) => unknown, reject?: (e: unknown) => unknown) {
            let data: Row[]
            if (op === 'insert') {
              const row = { id: `claim-${++n}`, ...payload }
              db[table].push(row)
              log.inserts.push(row)
              data = [row]
            } else if (op === 'update') {
              data = db[table].filter((r) => filters.every((f) => f(r)))
              for (const r of data) Object.assign(r, payload)
              log.updates.push({ patch: payload, ids: data.map((r) => r.id) })
            } else {
              data = db[table].filter((r) => filters.every((f) => f(r))).slice(0, limitN)
            }
            const out = mode === 'many' ? { data, error: null } : { data: data[0] ?? null, error: null }
            return Promise.resolve(out).then(resolve, reject)
          },
        }
        return b
      },
    } as unknown as SupabaseClient
  }

  const leadId = uuid(500)
  const baseLead = {
    id: leadId,
    consent: true,
    email_verified: true,
    closed_at: null,
    closed_reason: null,
    partner_id: null,
    no_match_email_sent_at: null,
    benchmark_data: { consent_version: MULTI_VERSION },
  }
  const fresh = (): Db => ({ leads: [{ ...baseLead }], lead_claims: [], solicitor_panel: [] })

  void (async () => {
    // Messages
    const noConsent = await prepareHandoff(fakeClient({ ...fresh(), leads: [{ ...baseLead, consent: false }] }), { leadId, firmName: 'Firm A' })
    assert(!noConsent.ok && noConsent.message === 'This lead has no consent recorded. Do not pass it to a firm.', 'prepareHandoff: no consent message is exact', noConsent)
    const unverified = await prepareHandoff(fakeClient({ ...fresh(), leads: [{ ...baseLead, email_verified: false }] }), { leadId, firmName: 'Firm A' })
    assert(!unverified.ok && unverified.kind === 'refused', 'prepareHandoff: unverified email is refused', unverified)
    const closedLead = await prepareHandoff(fakeClient({ ...fresh(), leads: [{ ...baseLead, closed_at: '2026-12-20T10:00:00Z', closed_reason: 'consent_withdrawn' }] }), { leadId, firmName: 'Firm A' })
    assert(!closedLead.ok && closedLead.kind === 'refused', 'prepareHandoff: closed/withdrawn lead is refused', closedLead)
    const sentAt = '2026-12-19T09:00:00.000Z'
    const day5 = await prepareHandoff(fakeClient({ ...fresh(), leads: [{ ...baseLead, no_match_email_sent_at: sentAt }] }), { leadId, firmName: 'Firm A' })
    assert(
      !day5.ok &&
        day5.message ===
          `This lead was already sent the "no solicitor found" email on ${sentAt}. Contact the employee before introducing them to a firm, and do not record it here.`,
      'prepareHandoff: day-5 sent message is exact',
      day5
    )
    const already = await prepareHandoff(
      fakeClient({ ...fresh(), lead_claims: [{ id: 'c0', lead_id: leadId, status: 'claimed', notes: 'Manual hand-off to Firm Z' }] }),
      { leadId, firmName: 'Firm A' }
    )
    assert(
      !already.ok && already.message === 'This lead is already recorded as accepted (Manual hand-off to Firm Z). Nothing to do.',
      'prepareHandoff: already accepted message is exact',
      already
    )
    const missing = await prepareHandoff(fakeClient({ ...fresh(), leads: [] }), { leadId, firmName: 'Firm A' })
    assert(!missing.ok && missing.kind === 'not_found', 'prepareHandoff: a missing lead is not_found')
    const badId = await prepareHandoff(fakeClient(fresh()), { leadId: 'abc', firmName: 'Firm A' })
    assert(!badId.ok && badId.message === 'That is not a valid lead ID.', 'prepareHandoff: a bad id is refused')

    // Warning
    const warnings: string[] = []
    const oneFirmRes = await prepareHandoff(
      fakeClient({ ...fresh(), leads: [{ ...baseLead, benchmark_data: { consent_version: ONE_FIRM_VERSION } }] }),
      { leadId, firmName: 'Firm A' },
      { onWarning: (m) => warnings.push(m) }
    )
    assert(oneFirmRes.ok && warnings.length === 1 && warnings[0] === oneFirmConsentWarning(ONE_FIRM_VERSION), 'prepareHandoff: onWarning fires once with the one-firm text and does not fail', warnings)
    const warnings2: string[] = []
    const multiRes = await prepareHandoff(fakeClient(fresh()), { leadId, firmName: 'Firm A' }, { onWarning: (m) => warnings2.push(m) })
    assert(multiRes.ok && warnings2.length === 0 && multiRes.plan.multiFirmConsent, 'prepareHandoff: no warning for multi-firm consent')

    // Write
    const db: Db = {
      leads: [{ ...baseLead }],
      lead_claims: [
        { id: 'o1', lead_id: leadId, status: 'offered' },
        { id: 'l1', lead_id: leadId, status: 'locked' },
        { id: 'r1', lead_id: leadId, status: 'released' },
        { id: 'e1', lead_id: leadId, status: 'expired' },
        { id: 'x1', lead_id: uuid(501), status: 'offered' },
      ],
      solicitor_panel: [],
    }
    const client = fakeClient(db)
    const prep = await prepareHandoff(client, { leadId, firmName: 'Firm X' })
    assert(prep.ok, 'prepareHandoff: a clean lead is accepted')
    if (prep.ok) {
      const res = await writeHandoff(client, prep.plan)
      const inserted = log.inserts[0]
      assert(
        res.ok && inserted?.dossier_id === `manual_${leadId}` && inserted?.status === 'claimed' && inserted?.notes === 'Manual hand-off to Firm X' && inserted?.lead_id === leadId,
        "writeHandoff: inserts {dossier_id:'manual_<id>', status:'claimed', notes:'Manual hand-off to Firm X'}",
        inserted
      )
      const byId = (id: string) => db.lead_claims.find((r) => r.id === id)?.status
      assert(byId('o1') === 'released' && byId('l1') === 'released', 'writeHandoff: offered and locked rows are released')
      assert(byId('r1') === 'released' && byId('e1') === 'expired', 'writeHandoff: released and expired rows are left alone')
      assert(byId('x1') === 'offered', "writeHandoff: another lead's rows are left alone")
      assert(res.ok && res.releasedCount === 2, 'writeHandoff: releasedCount is 2', res)
      assert(db.lead_claims.find((r) => r.dossier_id === `manual_${leadId}`)?.status === 'claimed', 'writeHandoff: the new accepted row stays claimed')
    }
    finish()
  })()
}

// The record-handoff block above is async. Everything below is synchronous, so register it before finish().
let pendingFinish = false
function finish() {
  if (!pendingFinish) {
    pendingFinish = true
    runRest().then(report, (err) => {
      console.error(err)
      failures.push('eval run crashed: ' + (err instanceof Error ? err.message : String(err)))
      report()
    })
  }
}

async function runRest() {
  // -------------------------------------------------------------------------
  section('Pagination (fetchAllPaged, chunk)')
  {
    const make = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i }))
    const run = async (n: number, count: number | null) => {
      const all = make(n)
      const ranges: [number, number][] = []
      const result = await fetchAllPaged<{ id: number }>(async (from, to) => {
        ranges.push([from, to])
        return { data: all.slice(from, to + 1), error: null, count }
      })
      return { result, ranges }
    }
    const big = await run(2345, 2345)
    assert(big.result.rows.length === 2345 && big.result.total === 2345, 'fetchAllPaged: 2,345 rows all returned')
    assert(same(big.ranges, [[0, 999], [1000, 1999], [2000, 2999]]), 'fetchAllPaged: ranges are [0,999], [1000,1999], [2000,2999]', big.ranges)
    assert(big.result.rows.every((r, i) => r.id === i), 'fetchAllPaged: row order is kept')
    const exact = await run(1000, 1000)
    assert(exact.result.rows.length === 1000 && exact.ranges.length === 2, 'fetchAllPaged: exactly 1,000 rows makes a second call and stops', exact.ranges)
    const small = await run(10, 10)
    assert(small.ranges.length === 1, 'fetchAllPaged: a short page stops after one call')
    const none = await run(0, 0)
    assert(none.result.rows.length === 0, 'fetchAllPaged: no rows is fine')
    let mismatch = ''
    try {
      await run(1500, 2000)
    } catch (e) {
      mismatch = e instanceof Error ? e.message : String(e)
    }
    assert(mismatch !== '', 'fetchAllPaged: a count mismatch throws', mismatch)
    let errMsg = ''
    try {
      await fetchAllPaged<number>(async () => ({ data: null, error: { message: 'boom' } }))
    } catch (e) {
      errMsg = e instanceof Error ? e.message : String(e)
    }
    assert(errMsg === 'boom', 'fetchAllPaged: a query error throws with its message', errMsg)
    assert(same(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]) && same(chunk([], 3), []), 'chunk splits correctly')
    let chunkErr = false
    try {
      chunk([1], 0)
    } catch {
      chunkErr = true
    }
    assert(chunkErr, 'chunk: size 0 throws')
  }

  // -------------------------------------------------------------------------
  section('Summary text (details withheld)')
  {
    const lead = makeLead({
      first_name: 'Priya',
      email: 'priya.shah@example.com',
      phone: '07700 900123',
      postcode: 'BS8 1TH',
      benchmark_data: { consent_version: MULTI_VERSION, conflict_check: { employer_name: 'Acme Widgets Ltd', signing_deadline: 'within_48h' } },
    })
    const s = buildWithheldSummary(lead)
    const identity = { firstName: lead.first_name, email: lead.email, phone: lead.phone, postcode: lead.postcode }
    assert(s.ok && !previewLeaksIdentity(s.text, identity), 'summary: previewLeaksIdentity is false')
    assert(s.ok && s.text.includes('Area: BS8') && !s.text.includes('BS8 1TH') && !s.text.includes('1TH'), 'summary: outward code only, never the full postcode')
    assert(s.ok && !s.text.includes('Priya') && !s.text.includes('priya.shah') && !s.text.includes('07700'), 'summary: no name, email or phone')
    assert(s.ok && s.text.includes(ESTIMATED_DEADLINE_NOTE), 'summary: the deadline is labelled as estimated')
    assert(s.ok && !s.text.includes('\u2014') && !s.text.includes('...'), 'summary: no em dash or ellipsis')
    const leak = buildWithheldSummary(
      makeLead({ first_name: 'Priya', benchmark_data: { consent_version: MULTI_VERSION, conflict_check: { employer_name: 'Priya Holdings Ltd' } } })
    )
    assert(!leak.ok, 'summary: an employer name containing the first name gives ok:false', leak)
  }

  // -------------------------------------------------------------------------
  section('Day-5 follow-up (plan 4.7)')
  {
    const cand = (over: Record<string, unknown> = {}) => ({
      id: `lead-${++seq}`,
      email: 'someone@example.com',
      benchmark_data: {} as Record<string, unknown> | null,
      partner_id: null as string | null,
      closed_at: null as string | null,
      ...over,
    })
    const manualHold = cand()
    const manualAccept = cand()
    const plain = cand()
    const testLead = cand({ benchmark_data: { is_test: true } })
    const partnerLead = cand({ partner_id: 'p1' })
    const closedLead = cand({ closed_at: '2026-12-20T10:00:00Z' })
    const offeredOnly = cand()
    const releasedOnly = cand()
    const expiredOnly = cand()
    const noEmail = cand({ email: null })
    const claims = [
      { lead_id: manualHold.id, status: 'locked', dossier_id: 'manual_x' },
      { lead_id: manualAccept.id, status: 'claimed', dossier_id: 'manual_x' },
      { lead_id: offeredOnly.id, status: 'offered' },
      { lead_id: releasedOnly.id, status: 'released' },
      { lead_id: expiredOnly.id, status: 'expired' },
      { lead_id: testLead.id, status: 'offered' },
    ]
    const sel = selectNoMatchRecipients([manualHold, manualAccept, plain, testLead, partnerLead, closedLead, offeredOnly, releasedOnly, expiredOnly, noEmail], claims)
    const ids = sel.eligible.map((l) => l.id)
    assert(
      !ids.includes(manualHold.id) && sel.waitingOnHoldLeadIds.includes(manualHold.id) && !sel.acceptedLeadIds.includes(manualHold.id) &&
        !ids.includes(manualAccept.id) && sel.acceptedLeadIds.includes(manualAccept.id) && !sel.waitingOnHoldLeadIds.includes(manualAccept.id),
      'day-5 skips a lead with a manual hold or a manual acceptance',
      sel
    )
    assert(!ids.includes(testLead.id) && sel.testSkipped === 1, 'day-5 skips is_test leads and counts them')
    assert(!ids.includes(partnerLead.id) && sel.partnerReferredSkipped === 1, 'day-5 skips partner-referred leads and counts them')
    assert(!ids.includes(closedLead.id) && sel.closedSkipped === 1, 'day-5 skips leads with closed_at and counts them')
    assert(!ids.includes(noEmail.id), 'day-5 skips leads with no email')
    assert([plain, offeredOnly, releasedOnly, expiredOnly].every((l) => ids.includes(l.id)) && ids.length === 4, 'leads with no rows, or only offered, released or expired rows, are eligible', ids)
    const unrelated = selectNoMatchRecipients([plain], [{ lead_id: 'other-lead', status: 'claimed' }, { lead_id: null, status: 'locked' }])
    assert(unrelated.eligible.length === 1, 'claim rows for other leads do not affect a lead')
    const odd = selectNoMatchRecipients([plain], [{ lead_id: plain.id, status: 'something_new' }])
    assert(odd.eligible.length === 0 && odd.waitingOnHoldLeadIds.includes(plain.id), 'an unrecognised status skips the lead')
    const nullBd = selectNoMatchRecipients([cand({ benchmark_data: null })], [])
    assert(nullBd.eligible.length === 1, 'null benchmark_data is treated as a real lead')

    const route = read('app/api/cron/no-match-followup/route.ts')
    if (route === null) {
      assert(false, 'day-5 route file missing')
    } else {
      assert(route.includes("searchParams.get('dryRun')"), "day-5 route reads searchParams.get('dryRun')")
      const gate = route.indexOf('if (!enabled || dryRun)')
      const firstUpdate = route.indexOf('.update(')
      const firstSend = route.indexOf('sendNoSolicitorFoundEmail(')
      const firstInsert = route.indexOf('.insert(')
      assert(gate > -1, 'day-5 route has `if (!enabled || dryRun)`')
      assert(gate > -1 && firstUpdate > gate, 'day-5 route: the dry-run gate comes before the first .update(', { gate, firstUpdate })
      assert(gate > -1 && firstSend > gate, 'day-5 route: the dry-run gate comes before sendNoSolicitorFoundEmail(', { gate, firstSend })
      assert(firstInsert === -1 || firstInsert > gate, 'day-5 route: no .insert( before the gate')
      assert(route.includes("mode: (dryRun ? 'dry_run' : enabled ? 'live' : 'disabled')") || route.includes("dryRun ? 'dry_run' : enabled ? 'live' : 'disabled'"), 'day-5 route reports mode dry_run, live or disabled')
      assert(route.includes(".is('closed_at', null)") && route.includes('closed_at'), 'day-5 route selects closed_at and filters closed leads in the query')
      assert(!/dryRunLeadIds\.push\([^)]*email/.test(route), 'day-5 route reports lead IDs only, never emails in the dry-run list')
      assert(route.includes("process.env.NO_MATCH_EMAIL_ENABLED === 'true'"), 'day-5 route: NO_MATCH_EMAIL_ENABLED handling unchanged')
    }
    const wf = read('.github/workflows/no-match-followup-cron.yml')
    assert(wf !== null && /dry_run:/.test(wf) && wf.includes('?dryRun=1') && wf.includes("cron: '0 8 * * 1-5'"), 'day-5 workflow: dry_run input added, schedule unchanged')
    const pkg = read('package.json')
    assert(pkg !== null && pkg.includes('"test:evals": "npx tsx scripts/evals/eval-runner.mjs && npx tsx scripts/evals/crm-phase1-evals.ts'), 'package.json runs both eval files')
  }

  // -------------------------------------------------------------------------
  section('Daily digest')
  const digestOutputs: string[] = []
  try {
    const digest = await import('../../lib/leads/daily-digest')
    const send = (iso: string, slot: 7 | 8) => digest.shouldSendDigestNow(D(iso), slot).send
    assert(send('2026-06-15T07:05:00Z', 7) && !send('2026-06-15T07:05:00Z', 8), 'digest: BST Monday, slot 07 sends and slot 08 does not')
    assert(send('2026-12-21T08:05:00Z', 8) && !send('2026-12-21T08:05:00Z', 7), 'digest: GMT Monday, slot 08 sends and slot 07 does not')
    assert(!send('2026-12-21T08:40:00Z', 7), 'digest: a GMT 07:00 run started at 08:40 UTC does not send')
    assert(!send('2026-12-28T08:05:00Z', 8) && !send('2026-12-28T07:05:00Z', 7), 'digest: bank holiday Monday 28 Dec 2026 does not send')
    assert(!send('2027-03-29T07:05:00Z', 7) && !send('2027-03-29T08:05:00Z', 8), 'digest: Easter Monday 2027 does not send')
    assert(!send('2026-12-19T08:05:00Z', 8) && !send('2026-06-13T07:05:00Z', 7), 'digest: Saturday does not send')
    assert(!send('2026-12-21T14:30:00Z', 8), 'digest: a run started more than 6 hours late does not send')
    assert(send('2026-03-30T07:05:00Z', 7) && !send('2026-03-30T08:05:00Z', 8), 'digest: first BST Monday (30 Mar 2026), slot 07 sends')
    assert(!send('2026-03-27T07:05:00Z', 7) && send('2026-03-27T08:05:00Z', 8), 'digest: last GMT Friday (27 Mar 2026), slot 08 sends')
    assert(digest.shouldSendDigestNow(D('2026-12-21T08:05:00Z'), 8).reason.length > 0, 'digest: a reason is always given')
    // Exactly one of the two slots sends on every working day across the clock changes.
    let doubleOrNone = 0
    for (let day = D('2026-03-20T00:00:00Z'); day < D('2026-04-10T00:00:00Z'); day = new Date(day.getTime() + 86400000)) {
      const at = (h: number) => new Date(day.getTime() + h * 3600000 + 5 * 60000)
      const working = isLondonWorkingDay(at(7))
      const sends = Number(digest.shouldSendDigestNow(at(7), 7).send) + Number(digest.shouldSendDigestNow(at(8), 8).send)
      if (working ? sends !== 1 : sends !== 0) doubleOrNone++
    }
    for (let day = D('2026-10-19T00:00:00Z'); day < D('2026-11-09T00:00:00Z'); day = new Date(day.getTime() + 86400000)) {
      const at = (h: number) => new Date(day.getTime() + h * 3600000 + 5 * 60000)
      const working = isLondonWorkingDay(at(7))
      const sends = Number(digest.shouldSendDigestNow(at(7), 7).send) + Number(digest.shouldSendDigestNow(at(8), 8).send)
      if (working ? sends !== 1 : sends !== 0) doubleOrNone++
    }
    assert(doubleOrNone === 0, 'digest: exactly one slot sends on each working day around both clock changes', doubleOrNone)
    const prev = digest.previousDigestInstant(D('2026-12-29T08:00:00Z'))
    assert(prev.toISOString() === '2026-12-24T08:00:00.000Z', 'digest: previous digest instant skips the Christmas bank holidays', prev.toISOString())

    const appUrl = 'https://settlementcheck.co.uk'
    const itemId = uuid(77)
    const empty = digest.buildLeadsDailyDigestEmail({ now: D('2026-12-21T08:00:00Z'), appUrl, items: [], counts: { newSinceLastEmail: 2, available: 3, withFirm: 4 }, errors: [] })
    assert(empty.text.includes('No leads need action today') && empty.html.includes('No leads need action today'), 'digest: no items says "No leads need action today"')
    assert(empty.subject === 'Leads today: none need action', 'digest: empty subject', empty.subject)
    const withItems = digest.buildLeadsDailyDigestEmail({
      now: D('2026-12-21T08:00:00Z'),
      appUrl,
      items: [{ leadId: itemId, reasons: ['available_too_long', 'next_action_due'] }],
      counts: { newSinceLastEmail: 1, available: 1, withFirm: 0 },
      errors: [],
    })
    assert(withItems.subject === 'Leads today: 1 need action', 'digest: subject counts leads', withItems.subject)
    assert(withItems.html.includes(`/cockpit/leads/${itemId}/`) && withItems.text.includes(`/cockpit/leads/${itemId}/`), 'digest: links end with /cockpit/leads/<id>/')
    assert(withItems.text.includes(`Lead SC-${itemId.replace(/-/g, '').slice(0, 8).toUpperCase()}`), 'digest: uses zero-PII lead reference SC-<8 hex>')
    assert(!/@/.test(withItems.text.replace(/support@|team@/g, '')), 'digest: no email addresses in the text')
    const errs = digest.buildLeadsDailyDigestEmail({ now: D('2026-12-21T08:00:00Z'), appUrl, items: [], counts: null, errors: ['The lead list could not be loaded: <script>boom</script>'] })
    assert(errs.subject.toLowerCase().includes('check needed') && errs.text.includes('boom') && errs.html.includes('&lt;script&gt;boom&lt;/script&gt;') && !errs.html.includes('<script>boom'), 'digest: errors flag the subject and are HTML-escaped', errs.subject)
    const many = digest.buildLeadsDailyDigestEmail({
      now: D('2026-12-21T08:00:00Z'),
      appUrl,
      items: Array.from({ length: digest.DIGEST_MAX_ITEMS + 7 }, (_, i) => ({ leadId: uuid(3000 + i), reasons: ['next_action_due'] as ('next_action_due')[] })),
      counts: null,
      errors: [],
    })
    assert(many.text.includes('and 7 more'), 'digest: items past the maximum show "and N more"')
    assert(withItems.html.includes('/cockpit/leads/?tab=needs_action'), 'digest: links to the needs action list')
    digestOutputs.push(empty.subject, empty.text, empty.html, withItems.subject, withItems.text, withItems.html, errs.subject, errs.text, errs.html, many.text, many.html)
  } catch (err) {
    assert(false, `daily-digest module missing or broken: ${err instanceof Error ? err.message : String(err)}`)
  }

  // -------------------------------------------------------------------------
  section('Access')
  {
    const files = walk(path.join(ROOT, 'app/api/cockpit/leads')).filter((f) => /[\\/]route\.ts$/.test(f))
    assert(files.length >= 2, 'cockpit leads routes exist (list and detail at least)', files.length)
    const guardRe = /export async function (GET|POST)\([^)]*\)[^{]*\{\s*const authError = await verifyAdminRequest\(req\);\s*if \(authError\) return authError;/g
    const anyRe = /export async function (GET|POST)\(/g
    for (const f of files) {
      const rel = path.relative(ROOT, f).replace(/\\/g, '/')
      const text = fs.readFileSync(f, 'utf8')
      const handlers = (text.match(anyRe) || []).length
      const guarded = (text.match(guardRe) || []).length
      assert(handlers > 0 && handlers === guarded, `${rel}: every GET and POST starts with verifyAdminRequest`, { handlers, guarded })
      assert(!/export (const|let|var) (GET|POST|PUT|PATCH|DELETE)\b/.test(text) && !/export async function (PUT|PATCH|DELETE)\(/.test(text), `${rel}: no unguarded handler styles`)
      assert(!/claim_token/.test(text.replace(/\/\/.*$/gm, '')) || !/claim_token[^\n]*(json|NextResponse)/.test(text), `${rel}: claim_token never sent in a response`)
      assert(!/NEXT_PUBLIC_[A-Z_]*(SERVICE_ROLE|RESEND)/.test(text), `${rel}: no secret read through NEXT_PUBLIC_`)
    }
    const mw = read('middleware.ts')
    assert(mw !== null && /ADMIN_API_PREFIXES\s*=\s*\[[^\]]*'\/api\/cockpit'/.test(mw), "middleware: '/api/cockpit' is in ADMIN_API_PREFIXES")
    assert(mw !== null && /matcher:\s*\[[^\]]*'\/api\/cockpit\/:path\*'/.test(mw), "middleware: '/api/cockpit/:path*' is in the matcher")
    const robots = read('app/robots.ts')
    assert(robots !== null && robots.includes('/cockpit/') && robots.includes('/api/'), 'robots: /cockpit/ and /api/ stay disallowed')
  }

  // -------------------------------------------------------------------------
  section('Cockpit search (SC- reference, id, email)')
  {
    const searchLead = {
      id: '4fb60d2f-306e-4408-addd-d3e63ac76b03',
      first_name: 'Test',
      email: 'digitallyswift@gmail.com',
    } as unknown as LeadRow
    assert(matchesSearch(searchLead, 'SC-4fb60d2f'), 'search: SC- reference matches the lead (any case)')
    assert(matchesSearch(searchLead, 'sc-4FB60D2F'), 'search: SC- reference is case-insensitive')
    assert(matchesSearch(searchLead, '4fb60d2f'), 'search: bare id prefix still matches')
    assert(matchesSearch(searchLead, 'digitallyswift@gmail.com'), 'search: full email matches')
    assert(matchesSearch(searchLead, 'DIGITALLY'), 'search: email fragment matches case-insensitively')
    assert(!matchesSearch(searchLead, 'SC-ffffffff'), 'search: SC- reference for another lead does not match')
    assert(!matchesSearch(searchLead, 'SRA-TRG-MXYLM5YB'), 'search: triage reference is not a lead id (known limit)')
    assert(!matchesSearch(searchLead, 'SC-'), 'search: a bare SC- prefix matches nothing')
    assert(matchesSearch(searchLead, ''), 'search: empty term matches everything')
  }

  // -------------------------------------------------------------------------
  section('Copy scan')
  {
    const banned = [
      "don't worry", 'reach out', 'touch base', 'leverage', 'essentially', 'basically', 'navigating the complexities',
      'tapestry', 'delve', 'please be advised', 'going forward', "we're passionate about", 'low-ball', 'lowball',
    ]
    const sources: { name: string; text: string | null; isCode: boolean }[] = [
      'app/cockpit/components/LeadsListClient.tsx',
      'app/cockpit/components/LeadDetailClient.tsx',
      'app/cockpit/components/LeadStageBadge.tsx',
    ].map((p) => ({ name: p, text: read(p), isCode: true }))
    digestOutputs.forEach((t, i) => sources.push({ name: `digest output ${i + 1}`, text: t, isCode: false }))
    for (const s of sources.filter((x) => x.isCode)) {
      assert(s.text !== null, `${s.name} exists`)
    }
    for (const s of sources) {
      if (s.text === null) continue
      const lower = s.text.toLowerCase().replace(/\u2019/g, "'")
      assert(!s.text.includes('\u2014'), `${s.name}: no em dash`)
      assert(!s.text.includes('\u2026'), `${s.name}: no ellipsis character`)
      const dots = s.isCode
        ? /['"`>][^'"`<{}\n]*\.\.\.[^'"`<{}\n]*['"`<]/.test(s.text) || />\s*[^<>{}\n]*\.\.\.\s*</.test(s.text)
        : s.text.includes('...')
      assert(!dots, `${s.name}: no ... in copy`)
      const hit = banned.filter((w) => lower.includes(w))
      assert(hit.length === 0, `${s.name}: no banned buzzwords`, hit)
      assert(!/>\s*Submit\s*</.test(s.text) && !/['"]Submit['"]/.test(s.text), `${s.name}: no Submit button`)
      assert(!/get started|click here|learn more/i.test(s.text), `${s.name}: no Get started, Click here or Learn more`)
      assert(!/green|emerald|#16a34a/i.test(s.text), `${s.name}: no green`)
      if (s.isCode) {
        const classNames = s.text.match(/className=(?:"[^"]*"|\{`[^`]*`\}|\{'[^']*'\})/g) || []
        const arbitrary = classNames.filter((c) => c.replace(/\$\{[^}]*\}/g, '').includes('['))
        assert(arbitrary.length === 0, `${s.name}: no arbitrary Tailwind values`, arbitrary.slice(0, 3))
      }
    }
  }
}

function read(rel: string): string | null {
  const p = path.join(ROOT, rel)
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null
}
function walk(dir: string): string[] {
  if (!fs.existsSync(dir)) return []
  const out: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full))
    else out.push(full)
  }
  return out
}

function report() {
  console.log('\n====================================================')
  console.log(` CRM Phase 1 Eval Results: ${passed}/${total} Passed`)
  if (failures.length > 0) {
    console.log(` ${failures.length} failed:`)
    for (const f of failures) console.log(`   - ${f}`)
    console.log('====================================================\n')
    process.exit(1)
  }
  console.log(' All CRM Phase 1 checks passed.')
  console.log('====================================================\n')
}
