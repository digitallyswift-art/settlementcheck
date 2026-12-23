/**
 * Deterministic eval suite for CRM Phase 3 ("Firms & Money"):
 * - Per-firm metrics and 30-day compliance expiry boundaries
 * - 30-day duplicate lead detection (normalised email and UK phone)
 * - UK GDPR Art. 15 SAR export third-party redaction and token exclusion
 * - Operational fee and 48-hour credit ledger action guards
 * - Daily digest compliance alerts (zero employee PII)
 * - Static checks on API auth/cache headers and GDPR erasure RPC migration
 *
 * Zero DB / network calls. Run via `npm run test:evals`.
 */
import fs from 'node:fs'
import path from 'node:path'
import {
  buildFirmsDirectory,
  evaluateFirmComplianceAlerts,
  parseCompliancePatch,
  type PanelFirmRow,
} from '@/lib/crm/firm-metrics'
import {
  findDuplicateLeads,
  normalizeEmail,
  normalizeUkPhone,
  type DuplicateCandidate,
} from '../../lib/leads/duplicate-check'
import { buildSarExportBundle, redactThirdPartyText } from '../../lib/leads/sar-export'
import {
  REFUSALS,
  checkCreditIssued,
  checkFeeRecorded,
  parseLeadActionRequest,
  type GuardContext,
} from '../../lib/leads/action-guards'
import { buildLeadsDailyDigestEmail } from '../../lib/leads/daily-digest'
import { buildTimeline } from '../../lib/leads/lead-timeline'
import type { LeadClaimRow, LeadEventRow, LeadRow } from '@/lib/crm/crm-types'

let passed = 0
let failed = 0

function assert(cond: unknown, label: string): void {
  if (cond) {
    passed++
  } else {
    failed++
    console.error(`FAIL: ${label}`)
  }
}

function assertEq<T>(actual: T, expected: T, label: string): void {
  if (actual === expected) {
    passed++
  } else {
    failed++
    console.error(`FAIL: ${label} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`)
  }
}

const NOW = new Date('2026-12-20T12:00:00Z')
const FIRM_ID = '33333333-3333-4333-8333-333333333333'
const LEAD_ID = '11111111-1111-4111-8111-111111111111'

function makeFirm(over: Partial<PanelFirmRow> = {}): PanelFirmRow {
  return {
    id: FIRM_ID,
    firm_name: 'Avon Employment Solicitors LLP',
    sra_number: '654321',
    contact_name: 'Jane Partner',
    email: 'intake@avonemployment.co.uk',
    phone: '0117 900 1234',
    office_postcode: 'BS1 4TR',
    office_region: 'South West',
    tier: 'charter',
    status: 'active',
    sra_status: 'authorised',
    sra_last_verified_at: null,
    sra_checked_at: '2026-06-01T12:00:00Z',
    pii_expiry_date: '2027-06-01',
    terms_version: 'v2026.1-fee-shield',
    terms_signed_at: '2026-06-01T12:00:00Z',
    weekly_capacity: 10,
    coverage_radius_miles: null,
    exclusive_outward_codes: null,
    created_at: '2026-06-01T12:00:00Z',
    ...over,
  }
}

function makeLead(over: Partial<LeadRow> = {}): LeadRow {
  return {
    id: LEAD_ID,
    created_at: '2026-12-15T10:00:00Z',
    first_name: 'Claire',
    email: 'claire.bennett@example.co.uk',
    phone: '07700 900123',
    postcode: 'BS8 1TH',
    postcode_region: 'South West',
    salary: 60000,
    age: 42,
    months_service: 60,
    years_service: 5,
    offer_amount: 10000,
    reason: 'redundancy',
    discrimination: null,
    discrimination_flag: false,
    verdict: 'Below statutory floor',
    minimum_estimate: 12000,
    typical_low: 15000,
    typical_high: 22000,
    contact_time: null,
    preferred_time: null,
    consent: true,
    email_verified: true,
    partner_id: null,
    source_url: 'https://settlementcheck.co.uk/calculator/',
    benchmark_data: { consent_version: 'v2_multi_firm' },
    no_match_email_sent_at: null,
    closed_reason: null,
    closed_at: null,
    outcome: null,
    outcome_at: null,
    next_action: null,
    next_action_due: null,
    introduction_fee_gbp: null,
    credit_gbp: null,
    credit_reason: null,
    credited_at: null,
    ...over,
  }
}

function makeClaim(over: Partial<LeadClaimRow> = {}): LeadClaimRow {
  return {
    id: '22222222-2222-4222-8222-222222222222',
    dossier_id: 'dossier_1',
    lead_id: LEAD_ID,
    panel_firm_id: FIRM_ID,
    status: 'claimed',
    locked_at: '2026-12-14T10:00:00Z',
    expires_at: '2026-12-14T14:00:00Z',
    claimed_at: '2026-12-14T11:30:00Z',
    notes: null,
    created_at: '2026-12-14T10:00:00Z',
    panel_firm_name: 'Avon Employment Solicitors LLP',
    ...over,
  }
}

// ============================================================================
// 1. Firm metrics & 30-day compliance expiry boundaries
// ============================================================================
{
  const cleanFirm = makeFirm()
  const cleanAlerts = evaluateFirmComplianceAlerts(cleanFirm, NOW)
  assertEq(cleanAlerts.length, 0, 'Compliant firm produces zero alerts')

  // PII expiry boundary: 31 days away -> no alert; 30 days away -> warning; 0 days -> expired; -1 day -> expired
  const pii31 = evaluateFirmComplianceAlerts(makeFirm({ pii_expiry_date: '2027-01-20' }), NOW)
  assertEq(pii31.length, 0, 'PII expiring in 31 days produces no alert')

  const pii30 = evaluateFirmComplianceAlerts(makeFirm({ pii_expiry_date: '2027-01-19' }), NOW)
  assertEq(pii30.length, 1, 'PII expiring in 30 days produces 1 alert')
  assertEq(pii30[0].kind, 'pii_expiring_soon', 'PII 30-day alert kind')
  assertEq(pii30[0].severity, 'warning', 'PII 30-day alert severity')

  const pii0 = evaluateFirmComplianceAlerts(makeFirm({ pii_expiry_date: '2026-12-20' }), NOW)
  assertEq(pii0.length, 1, 'PII expiring today produces 1 alert')
  assertEq(pii0[0].severity, 'expired', 'PII expiring today severity is expired')

  const piiNeg = evaluateFirmComplianceAlerts(makeFirm({ pii_expiry_date: '2026-12-19' }), NOW)
  assertEq(piiNeg.length, 1, 'PII expired yesterday produces 1 alert')
  assertEq(piiNeg[0].kind, 'pii_expired', 'PII expired yesterday kind')

  // SRA check age boundary: 334 days old -> no alert; 335 days old -> due in 30 days; 365 days old -> overdue
  const sra334 = evaluateFirmComplianceAlerts(makeFirm({ sra_checked_at: '2026-01-20T12:00:00Z' }), NOW)
  assertEq(sra334.length, 0, 'SRA check 334 days ago produces no alert')

  const sra335 = evaluateFirmComplianceAlerts(makeFirm({ sra_checked_at: '2026-01-19T12:00:00Z' }), NOW)
  assertEq(sra335.length, 1, 'SRA check 335 days ago produces due-soon alert')
  assertEq(sra335[0].kind, 'sra_check_due_soon', 'SRA 335-day alert kind')

  const sra365 = evaluateFirmComplianceAlerts(makeFirm({ sra_checked_at: '2025-12-20T12:00:00Z' }), NOW)
  assertEq(sra365.length, 1, 'SRA check 365 days ago produces overdue alert')
  assertEq(sra365[0].kind, 'sra_check_overdue', 'SRA 365-day alert kind')
  assertEq(sra365[0].severity, 'expired', 'SRA overdue severity')

  // Missing terms
  const noTerms = evaluateFirmComplianceAlerts(makeFirm({ terms_version: null }), NOW)
  assertEq(noTerms.length, 1, 'Missing terms_version produces 1 alert')
  assertEq(noTerms[0].kind, 'terms_missing', 'Missing terms alert kind')

  // Paused firm skipped
  const paused = evaluateFirmComplianceAlerts(
    makeFirm({ status: 'paused', pii_expiry_date: '2025-01-01', terms_version: null }),
    NOW
  )
  assertEq(paused.length, 0, 'Paused firm produces zero compliance alerts')

  // Deterministic directory metrics (including weekend-crossing accept time and test-lead exclusion)
  const testLeadId = '99999999-9999-4999-8999-999999999999'
  const claims: LeadClaimRow[] = [
    // Mon 10:00 -> Mon 11:30 = 90 working minutes
    makeClaim({ id: 'c1', status: 'claimed', locked_at: '2026-12-14T10:00:00Z', claimed_at: '2026-12-14T11:30:00Z' }),
    // Fri 17:00 -> Mon 09:30 = 60 working minutes (30m Fri + 30m Mon)
    makeClaim({ id: 'c2', status: 'contacted', locked_at: '2026-12-11T17:00:00Z', claimed_at: '2026-12-14T09:30:00Z' }),
    // Mon 09:00 -> Mon 12:00 = 180 working minutes -> median of [60, 90, 180] = 90 working minutes
    makeClaim({ id: 'c3', status: 'claimed', locked_at: '2026-12-14T09:00:00Z', claimed_at: '2026-12-14T12:00:00Z' }),
    // Released (declined)
    makeClaim({ id: 'c4', status: 'released', claimed_at: null }),
    // Expired
    makeClaim({ id: 'c5', status: 'expired', claimed_at: null }),
    // Test lead claim -> must be excluded
    makeClaim({ id: 'c6', lead_id: testLeadId, status: 'claimed', locked_at: '2026-12-14T09:00:00Z', claimed_at: '2026-12-14T09:05:00Z' }),
  ]
  const declineEvents: Pick<LeadEventRow, 'panel_firm_id' | 'type' | 'details'>[] = [
    { panel_firm_id: FIRM_ID, type: 'firm_declined', details: { reason: 'Conflict of interest' } },
    { panel_firm_id: FIRM_ID, type: 'firm_declined', details: { reason: 'Conflict of interest' } },
    { panel_firm_id: FIRM_ID, type: 'firm_declined', details: { reason: 'Capacity full' } },
  ]
  const dir = buildFirmsDirectory({
    firms: [cleanFirm],
    claims,
    declineEvents,
    testLeadIds: new Set([testLeadId]),
    now: NOW,
  })
  assertEq(dir.firms.length, 1, 'Directory returns 1 firm')
  assertEq(dir.firms[0].metrics.leadsSent, 5, 'Test lead excluded from leadsSent')
  assertEq(dir.firms[0].metrics.accepted, 3, 'Accepted count matches')
  assertEq(dir.firms[0].metrics.declined, 1, 'Declined count matches')
  assertEq(dir.firms[0].metrics.expired, 1, 'Expired count matches')
  assertEq(dir.firms[0].metrics.medianAcceptWorkingMinutes, 90, 'Median working minutes to accept is 90')
  assertEq(dir.firms[0].metrics.declineReasons[0].reason, 'Conflict of interest', 'Top decline reason sorted first')
  assertEq(dir.firms[0].metrics.declineReasons[0].count, 2, 'Top decline reason count')

  // Compliance patch validation
  const okPatch = parseCompliancePatch({
    sraCheckedAt: '2026-12-20',
    piiExpiryDate: '2027-12-20',
    termsVersion: 'v2026.2',
    termsSignedAt: '2026-12-20',
  })
  assert(okPatch.ok, 'Valid compliance patch passes')
  const badPii = parseCompliancePatch({ piiExpiryDate: '2027-02-30' })
  assert(!badPii.ok, 'Invalid calendar date for piiExpiryDate rejected')
  const emptyPatch = parseCompliancePatch({})
  assert(!emptyPatch.ok, 'Empty compliance patch rejected')
}

// ============================================================================
// 2. 30-day duplicate detection
// ============================================================================
{
  assertEq(normalizeEmail('  Claire.Bennett@Example.CO.UK '), 'claire.bennett@example.co.uk', 'Email normalised')
  assertEq(normalizeEmail('erased-123@erased.invalid'), null, 'Erased placeholder email ignored')

  assertEq(normalizeUkPhone('+44 7700 900123'), '07700900123', '+44 mobile normalised')
  assertEq(normalizeUkPhone('0044-7700-900-123'), '07700900123', '0044 mobile normalised')
  assertEq(normalizeUkPhone('+44 (0) 7700 900123'), '07700900123', '+44 (0) mobile normalised')
  assertEq(normalizeUkPhone('07700 900 123'), '07700900123', '07 mobile normalised')
  assertEq(normalizeUkPhone('12345'), null, 'Short invalid phone returns null')

  const target: DuplicateCandidate = {
    id: 'lead-target',
    created_at: '2026-12-20T10:00:00Z',
    email: 'Claire@Example.co.uk',
    phone: '07700 900123',
    closed_reason: null,
    benchmark_data: null,
  }
  const candidates: DuplicateCandidate[] = [
    // Self -> excluded
    { ...target },
    // Same email 29 days earlier -> match
    {
      id: 'lead-email-29d',
      created_at: '2026-11-21T10:00:00Z',
      email: 'claire@example.co.uk',
      phone: null,
      closed_reason: null,
      benchmark_data: null,
    },
    // Same phone (different format) 10 days earlier -> match
    {
      id: 'lead-phone-10d',
      created_at: '2026-12-10T10:00:00Z',
      email: 'other@example.co.uk',
      phone: '+44 7700 900 123',
      closed_reason: null,
      benchmark_data: null,
    },
    // Same email 31 days earlier -> outside 30-day window
    {
      id: 'lead-31d',
      created_at: '2026-11-19T09:59:00Z',
      email: 'claire@example.co.uk',
      phone: null,
      closed_reason: null,
      benchmark_data: null,
    },
    // Test lead -> excluded
    {
      id: 'lead-test',
      created_at: '2026-12-19T10:00:00Z',
      email: 'claire@example.co.uk',
      phone: '07700 900123',
      closed_reason: null,
      benchmark_data: { is_test: true },
    },
    // Erased lead -> excluded
    {
      id: 'lead-erased',
      created_at: '2026-12-19T10:00:00Z',
      email: 'claire@example.co.uk',
      phone: '07700 900123',
      closed_reason: 'erased',
      benchmark_data: null,
    },
  ]

  const matches = findDuplicateLeads(target, candidates)
  assertEq(matches.length, 2, 'Duplicate check returns 2 valid matches')
  assertEq(matches[0].id, 'lead-phone-10d', 'Most recent match first')
  assertEq(matches[0].matchOn.join(','), 'phone', 'Phone match recorded')
  assertEq(matches[1].id, 'lead-email-29d', '29-day email match included')
  assertEq(matches[1].matchOn.join(','), 'email', 'Email match recorded')
}

// ============================================================================
// 3. SAR export & Art. 15(4) third-party redaction
// ============================================================================
{
  assertEq(
    redactThirdPartyText('Claimed by solicitor@avonemployment.co.uk on portal'),
    'Claimed by firm on portal',
    'Claimed by solicitor email redacted to Claimed by firm'
  )
  assertEq(
    redactThirdPartyText('Copied to partner@firm.co.uk and claire.bennett@example.co.uk', 'claire.bennett@example.co.uk'),
    'Copied to [redacted third-party email] and claire.bennett@example.co.uk',
    'Third-party email redacted while subject email preserved'
  )

  const lead = makeLead()
  const bundle = buildSarExportBundle({
    lead,
    claims: [
      {
        ...makeClaim({ notes: 'Claimed by jane.smith@avonemployment.co.uk' }),
        claim_token: 'SECRET_CLAIM_TOKEN_XYZ',
      },
    ],
    events: [
      {
        id: 'e1',
        lead_id: LEAD_ID,
        type: 'note_added',
        panel_firm_id: null,
        firm_name: null,
        actor: 'owner@settlementcheck.co.uk',
        details: { note: 'Spoke with jane.smith@avonemployment.co.uk', claim_token: 'LEAKED_TOKEN' },
        created_at: '2026-12-16T10:00:00Z',
      },
    ],
    emailCaptures: [],
    otpCodes: [
      {
        id: 'otp1',
        email: lead.email,
        form_type: 'lead',
        expires_at: '2026-12-15T10:15:00Z',
        attempts: 1,
        used: true,
        created_at: '2026-12-15T10:00:00Z',
        code: '987654',
      },
    ],
    employeeWaitlist: [],
    firmsWithDetails: ['Avon Employment Solicitors LLP'],
    firmsWithSummary: [],
    partnerFirm: null,
    exportedAt: NOW,
  })

  const serialized = JSON.stringify(bundle)
  assert(!serialized.includes('SECRET_CLAIM_TOKEN_XYZ'), 'SAR bundle never includes claim_token')
  assert(!serialized.includes('LEAKED_TOKEN'), 'SAR bundle strips claim_token from nested event details')
  assert(!serialized.includes('987654'), 'SAR bundle never includes otp_codes.code')
  assert(!serialized.includes('jane.smith@avonemployment.co.uk'), 'SAR bundle redacts third-party solicitor email')
  assert(!serialized.includes('owner@settlementcheck.co.uk'), 'SAR bundle redacts admin actor email')
  assertEq(bundle.claims[0].notes, 'Claimed by firm', 'Claim notes redacted cleanly')
  assert(bundle.supplementaryInformation.rightsAndComplaint.includes('ico.org.uk'), 'Art. 15 ICO right included')
}

// ============================================================================
// 4. Operational fee & 48-hour credit ledger guards + timeline
// ============================================================================
{
  const parsedFee = parseLeadActionRequest({ action: 'fee_recorded', feeGbp: 150.5, note: 'Standard tier' })
  assert(parsedFee.ok, 'Valid fee_recorded parses')
  if (parsedFee.ok && parsedFee.request.action === 'fee_recorded') {
    assertEq(parsedFee.request.feeGbp, 150.5, 'Fee rounded/preserved')
  }

  const badFee = parseLeadActionRequest({ action: 'fee_recorded', feeGbp: -10 })
  assert(!badFee.ok && badFee.message === REFUSALS.FEE_INVALID, 'Negative fee rejected')

  const parsedCredit = parseLeadActionRequest({
    action: 'credit_issued',
    creditGbp: 150,
    reason: 'Employee unreachable within 48 hours',
  })
  assert(parsedCredit.ok, 'Valid credit_issued parses')

  const zeroCredit = parseLeadActionRequest({ action: 'credit_issued', creditGbp: 0, reason: 'Unreachable' })
  assert(!zeroCredit.ok && zeroCredit.message === REFUSALS.CREDIT_INVALID, 'Zero credit rejected')

  const noReasonCredit = parseLeadActionRequest({ action: 'credit_issued', creditGbp: 150, reason: '   ' })
  assert(!noReasonCredit.ok && noReasonCredit.message === REFUSALS.CREDIT_REASON_REQUIRED, 'Blank credit reason rejected')

  const erasedCtx: GuardContext = {
    lead: makeLead({ closed_reason: 'erased', closed_at: '2026-12-19T10:00:00Z' }),
    claims: [],
    events: [],
    now: NOW,
    partnerFirm: null,
  }
  const feeOnErased = checkFeeRecorded(erasedCtx)
  assert(!feeOnErased.ok && feeOnErased.status === 409, 'fee_recorded blocked on erased lead')
  const creditOnErased = checkCreditIssued(erasedCtx, '48h unreachable')
  assert(!creditOnErased.ok && creditOnErased.status === 409, 'credit_issued blocked on erased lead')

  const timeline = buildTimeline([], [
    {
      id: 'ev-fee',
      lead_id: LEAD_ID,
      type: 'fee_recorded',
      panel_firm_id: null,
      firm_name: null,
      actor: 'admin',
      details: { fee_gbp: 150 },
      created_at: '2026-12-18T10:00:00Z',
    },
    {
      id: 'ev-cred',
      lead_id: LEAD_ID,
      type: 'credit_issued',
      panel_firm_id: null,
      firm_name: null,
      actor: 'admin',
      details: { credit_gbp: 150, reason: '48h unreachable' },
      created_at: '2026-12-19T10:00:00Z',
    },
    {
      id: 'ev-sar',
      lead_id: LEAD_ID,
      type: 'sar_exported',
      panel_firm_id: null,
      firm_name: null,
      actor: 'admin',
      details: { format: 'json' },
      created_at: '2026-12-20T10:00:00Z',
    },
  ])
  assertEq(timeline.length, 3, 'Phase 3 timeline events built')
  assert(timeline[0].detail?.includes('£150.00'), 'Fee timeline detail formatted')
  assert(timeline[1].detail?.includes('48h unreachable'), 'Credit timeline detail formatted')
  assert(timeline[2].detail?.includes('JSON'), 'SAR export timeline detail formatted')
}

// ============================================================================
// 5. Daily digest compliance alerts (zero employee PII)
// ============================================================================
{
  const email = buildLeadsDailyDigestEmail({
    now: NOW,
    appUrl: 'https://settlementcheck.co.uk',
    items: [],
    counts: { newSinceLastEmail: 0, available: 0, withFirm: 1 },
    errors: [],
    complianceAlerts: [
      { firmName: 'Avon Employment Solicitors LLP', item: 'Indemnity insurance expires in 12 days', dueDate: '2027-01-01' },
    ],
  })
  assert(email.subject.includes('1 firm compliance alert'), 'Digest subject includes compliance alert count')
  assert(email.text.includes('Avon Employment Solicitors LLP'), 'Digest text includes firm name')
  assert(email.text.includes('2027-01-01'), 'Digest text includes expiry date')
  assert(email.html.includes('/cockpit/firms/'), 'Digest HTML links to /cockpit/firms/')
  assert(!email.text.includes('claire.bennett@example.co.uk'), 'Digest contains zero employee PII')
}

// ============================================================================
// 6. Static security checks on new Phase 3 API routes & SQL migration
// ============================================================================
{
  const root = process.cwd()
  const adminRoutes = [
    'app/api/cockpit/firms/route.ts',
    'app/api/cockpit/firms/[id]/compliance/route.ts',
    'app/api/cockpit/leads/[id]/sar-export/route.ts',
    'app/api/cockpit/leads/[id]/erase/route.ts',
  ]
  for (const rel of adminRoutes) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8')
    assert(src.includes('verifyAdminRequest'), `${rel} enforces verifyAdminRequest`)
    assert(src.includes('no-store'), `${rel} sets Cache-Control: no-store`)
  }

  const migrationPath = path.join(root, 'supabase/migrations/20270101_crm_phase3_firms_compliance_gdpr.sql')
  const sql = fs.readFileSync(migrationPath, 'utf8')
  assert(sql.includes('erase_lead_gdpr'), 'Migration defines erase_lead_gdpr RPC')
  assert(sql.includes('security definer'), 'erase_lead_gdpr is security definer')
  assert(sql.includes('set search_path = public'), 'erase_lead_gdpr pins search_path = public')
  assert(sql.includes("sc.lead_events_erasure"), 'erase_lead_gdpr sets sc.lead_events_erasure')
  assert(
    sql.includes('revoke all on function public.erase_lead_gdpr(uuid, text) from public, anon, authenticated'),
    'erase_lead_gdpr revokes execute from public/anon/authenticated'
  )
  assert(
    sql.includes('grant execute on function public.erase_lead_gdpr(uuid, text) to service_role'),
    'erase_lead_gdpr grants execute to service_role'
  )
}

console.log(`CRM Phase 3 evals: ${passed} passed, ${failed} failed.`)
if (failed > 0) process.exit(1)
