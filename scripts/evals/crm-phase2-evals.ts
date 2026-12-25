/**
 * Deterministic eval suite for CRM Phase 2 (portal live data, invite-only auth,
 * multi-tenant isolation, preview redaction, and Instructed/Completed outcomes).
 * Zero DB / network calls. Run via `npm run test:evals`.
 */
import fs from 'node:fs'
import path from 'node:path'
import { getLeadStage, getStageStartedAt, currentFirmLabel } from '../../lib/leads/lead-stage'
import { getNeedsActionReasons } from '../../lib/leads/needs-action'
import { leadTabs } from '../../lib/leads/lead-evaluation'
import { buildTimeline } from '../../lib/leads/lead-timeline'
import {
  PORTAL_REFUSALS,
  derivePortalMatterStage,
  evaluatePortalStageTransition,
  parsePortalStageRequest,
} from '../../lib/leads/portal-guards'
import {
  buildPortalMatterView,
  type RawPortalClaim,
  type RawPortalLead,
} from '../../lib/leads/portal-matter-view'
import { previewLeaksIdentity, WITHHELD_TEXT } from '../../lib/leads/dossier-preview'
import {
  REFUSALS,
  checkFirmCompleted,
  checkFirmInstructed,
  parseLeadActionRequest,
  type GuardContext,
} from '../../lib/leads/action-guards'
import { getSandboxDossierFixture, SANDBOX_DEMO_TOKEN } from '../../lib/portal-sandbox'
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

const NOW = new Date('2026-12-21T11:00:00Z')
const LEAD_ID = '11111111-1111-4111-8111-111111111111'
const CLAIM_ID = '22222222-2222-4222-8222-222222222222'
const FIRM_A_ID = '33333333-3333-4333-8333-333333333333'

function makeLead(over: Partial<LeadRow> = {}): LeadRow {
  return {
    id: LEAD_ID,
    created_at: '2026-12-20T10:00:00Z',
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
    benchmark_data: {
      consent_version: 'v2_multi_firm',
      conflict_check: {
        employer_name: 'Meridian Logistics Ltd',
        signing_deadline: 'within_48h',
        has_draft_agreement: true,
      },
    },
    no_match_email_sent_at: null,
    closed_reason: null,
    closed_at: null,
    outcome: null,
    outcome_at: null,
    next_action: null,
    next_action_due: null,
    ...over,
  }
}

function makeClaim(over: Partial<LeadClaimRow> = {}): LeadClaimRow {
  return {
    id: CLAIM_ID,
    dossier_id: 'dossier_abc123',
    lead_id: LEAD_ID,
    panel_firm_id: FIRM_A_ID,
    status: 'claimed',
    locked_at: '2026-12-20T10:05:00Z',
    expires_at: '2026-12-21T16:00:00Z',
    claimed_at: '2026-12-20T10:30:00Z',
    notes: null,
    created_at: '2026-12-20T10:05:00Z',
    panel_firm_name: 'Avon Employment Solicitors LLP',
    ...over,
  }
}

// ---------------------------------------------------------------------------
// 1. Lead stage priority & tab placement for Instructed / Completed
// ---------------------------------------------------------------------------
{
  const claim = makeClaim({ status: 'contacted' })
  const instructedLead = makeLead({ outcome: 'instructed', outcome_at: '2026-12-21T09:00:00Z' })
  const completedLead = makeLead({ outcome: 'completed', outcome_at: '2026-12-21T10:00:00Z' })
  const closedCompleted = makeLead({
    outcome: 'completed',
    outcome_at: '2026-12-21T10:00:00Z',
    closed_reason: 'erased',
    closed_at: '2026-12-21T10:30:00Z',
  })

  assertEq(getLeadStage(instructedLead, [claim], NOW), 'instructed', 'outcome=instructed -> stage instructed')
  assertEq(getLeadStage(completedLead, [claim], NOW), 'completed', 'outcome=completed -> stage completed')
  assertEq(getLeadStage(closedCompleted, [claim], NOW), 'closed', 'closed takes priority over completed')
  assertEq(
    getStageStartedAt('instructed', instructedLead, [claim], [], NOW).toISOString(),
    '2026-12-21T09:00:00.000Z',
    'instructed stageStartedAt uses outcome_at'
  )
  assertEq(
    getStageStartedAt('completed', completedLead, [claim], [], NOW).toISOString(),
    '2026-12-21T10:00:00.000Z',
    'completed stageStartedAt uses outcome_at'
  )
  assertEq(currentFirmLabel('instructed', [claim], NOW), 'Avon Employment Solicitors LLP', 'instructed firm label')
  assertEq(currentFirmLabel('completed', [claim], NOW), 'Avon Employment Solicitors LLP', 'completed firm label')

  assert(leadTabs('instructed', false, [], false).includes('with_firm'), 'instructed appears in with_firm tab')
  assert(leadTabs('completed', false, [], false).includes('closed'), 'completed appears in closed tab')
  assert(!leadTabs('completed', false, [], false).includes('with_firm'), 'completed not in with_firm tab')
}

// ---------------------------------------------------------------------------
// 2. Needs action rules for Instructed / Completed
// ---------------------------------------------------------------------------
{
  const claim = makeClaim({ status: 'contacted' })
  const completedDue = makeLead({
    outcome: 'completed',
    outcome_at: '2026-12-21T09:00:00Z',
    next_action: 'Follow up',
    next_action_due: '2026-12-20',
  })
  assertEq(
    getNeedsActionReasons(
      { lead: completedDue, claims: [claim], events: [], stage: 'completed', stageStartedAt: NOW },
      NOW
    ).length,
    0,
    'completed stage never raises needs_action'
  )

  const instructedDue = makeLead({
    outcome: 'instructed',
    outcome_at: '2026-12-21T09:00:00Z',
    next_action: 'Check outcome',
    next_action_due: '2026-12-21',
  })
  const reasons = getNeedsActionReasons(
    { lead: instructedDue, claims: [claim], events: [], stage: 'instructed', stageStartedAt: NOW },
    NOW
  )
  assertEq(reasons.join(','), 'next_action_due', 'instructed raises only next_action_due when due')
}

// ---------------------------------------------------------------------------
// 3. Timeline formatting for firm_completed fee
// ---------------------------------------------------------------------------
{
  const ev: LeadEventRow = {
    id: '44444444-4444-4444-8444-444444444444',
    lead_id: LEAD_ID,
    type: 'firm_completed',
    panel_firm_id: FIRM_A_ID,
    firm_name: 'Avon Employment Solicitors LLP',
    actor: `firm:${FIRM_A_ID}`,
    details: { fee_gbp: 750 },
    created_at: '2026-12-21T10:00:00Z',
  }
  const entries = buildTimeline([], [ev])
  assertEq(entries.length, 1, 'timeline includes firm_completed')
  assertEq(entries[0].label, 'Matter completed', 'firm_completed timeline label')
  assertEq(entries[0].detail, 'Employer fee recorded: £750 + VAT', 'firm_completed fee detail')
}

// ---------------------------------------------------------------------------
// 4. Portal stage guard matrix
// ---------------------------------------------------------------------------
{
  assert(!parsePortalStageRequest(null).ok, 'reject null portal stage body')
  assert(!parsePortalStageRequest({ action: 'invalid' }).ok, 'reject unknown portal stage action')
  assert(!parsePortalStageRequest({ action: 'release', reason: '   ' }).ok, 'release requires reason')
  assert(!parsePortalStageRequest({ action: 'signed_billed', feeGbp: -10 }).ok, 'reject negative feeGbp')
  assert(!parsePortalStageRequest({ action: 'signed_billed', feeGbp: 999999 }).ok, 'reject excessive feeGbp')

  const okFee = parsePortalStageRequest({ action: 'signed_billed', feeGbp: 500 })
  assert(okFee.ok && okFee.request.feeGbp === 500, 'accept valid feeGbp')

  const closedRes = evaluatePortalStageTransition(
    { action: 'client_called' },
    { claimStatus: 'claimed', leadClosedAt: '2026-12-21T09:00:00Z', leadNoMatchEmailSentAt: null, leadOutcome: null }
  )
  assert(!closedRes.ok && closedRes.status === 410 && closedRes.message === PORTAL_REFUSALS.LEAD_CLOSED, 'refuse stage update on closed lead (410)')

  const unacceptedRes = evaluatePortalStageTransition(
    { action: 'conflict_cleared' },
    { claimStatus: 'locked', leadClosedAt: null, leadNoMatchEmailSentAt: null, leadOutcome: null }
  )
  assert(!unacceptedRes.ok && unacceptedRes.status === 409 && unacceptedRes.message === PORTAL_REFUSALS.NOT_ACCEPTED, 'refuse stage update before accept (409)')

  const releaseCompletedRes = evaluatePortalStageTransition(
    { action: 'release', reason: 'Conflict' },
    { claimStatus: 'contacted', leadClosedAt: null, leadNoMatchEmailSentAt: null, leadOutcome: 'completed' }
  )
  assert(!releaseCompletedRes.ok && releaseCompletedRes.status === 409 && releaseCompletedRes.message === PORTAL_REFUSALS.COMPLETED_CANNOT_RELEASE, 'refuse release after completed (409)')

  const releaseInstructedRes = evaluatePortalStageTransition(
    { action: 'release', reason: 'SRA Conflict of Interest' },
    { claimStatus: 'contacted', leadClosedAt: null, leadNoMatchEmailSentAt: null, leadOutcome: 'instructed' }
  )
  assert(releaseInstructedRes.ok && releaseInstructedRes.plan.clearOutcome && releaseInstructedRes.plan.nextClaimStatus === 'released', 'release from instructed clears outcome and sets released')

  const adviceRes = evaluatePortalStageTransition(
    { action: 'advice_issued' },
    { claimStatus: 'claimed', leadClosedAt: null, leadNoMatchEmailSentAt: null, leadOutcome: null }
  )
  assert(adviceRes.ok && adviceRes.plan.nextOutcome === 'instructed' && adviceRes.plan.nextClaimStatus === 'contacted' && adviceRes.plan.eventType === 'firm_instructed', 'advice_issued sets instructed and contacted')

  const completeRes = evaluatePortalStageTransition(
    { action: 'signed_billed', feeGbp: 650 },
    { claimStatus: 'contacted', leadClosedAt: null, leadNoMatchEmailSentAt: null, leadOutcome: 'instructed' }
  )
  assert(completeRes.ok && completeRes.plan.nextOutcome === 'completed' && completeRes.plan.eventType === 'firm_completed' && completeRes.plan.eventDetails.fee_gbp === 650, 'signed_billed sets completed and fee_gbp')

  assertEq(derivePortalMatterStage('locked', null, []), undefined, 'locked has no MatterStage')
  assertEq(derivePortalMatterStage('claimed', null, []), 'conflict_cleared', 'claimed defaults to conflict_cleared')
  assertEq(derivePortalMatterStage('contacted', null, []), 'client_called', 'contacted maps to client_called')
  assertEq(derivePortalMatterStage('contacted', 'instructed', []), 'advice_issued', 'instructed maps to advice_issued')
  assertEq(derivePortalMatterStage('contacted', 'completed', []), 'signed_billed', 'completed maps to signed_billed')
}

// ---------------------------------------------------------------------------
// 5. PortalMatterView preview privacy (zero PII & zero claim_token)
// ---------------------------------------------------------------------------
{
  const rawLead: RawPortalLead = {
    id: LEAD_ID,
    created_at: '2026-12-20T10:00:00Z',
    first_name: 'Claire',
    last_name: 'Bennett',
    email: 'claire.bennett@example.co.uk',
    phone: '07700 900123',
    postcode: 'BS8 1TH',
    postcode_region: 'South West',
    salary: 60000,
    age: 42,
    months_service: 60,
    years_service: 5,
    offer_amount: 6000,
    reason: 'redundancy',
    discrimination: null,
    discrimination_flag: false,
    benchmark_data: {
      conflict_check: {
        employer_name: 'Meridian Logistics Ltd',
        signing_deadline: 'within_48h',
        has_draft_agreement: true,
      },
    },
    closed_at: null,
    closed_reason: null,
    no_match_email_sent_at: null,
    outcome: null,
    outcome_at: null,
  }

  const lockedClaim: RawPortalClaim = {
    id: CLAIM_ID,
    dossier_id: 'dossier_live_test_1',
    lead_id: LEAD_ID,
    panel_firm_id: FIRM_A_ID,
    status: 'locked',
    locked_at: '2026-12-21T09:00:00Z',
    expires_at: '2026-12-21T15:00:00Z',
    claimed_at: null,
    notes: null,
    created_at: '2026-12-21T09:00:00Z',
  }

  const previewRes = buildPortalMatterView(lockedClaim, rawLead, [], NOW)
  assert(previewRes.ok, 'locked preview builds cleanly')
  if (previewRes.ok) {
    assertEq(previewRes.matter.detailsShared, false, 'locked preview detailsShared=false')
    assertEq(previewRes.matter.clientName, WITHHELD_TEXT, 'locked preview hides clientName')
    assertEq(previewRes.matter.email, null, 'locked preview hides email')
    assertEq(previewRes.matter.phone, null, 'locked preview hides phone')
    assertEq(previewRes.matter.postcode, 'BS8', 'locked preview uses outward postcode only')
    assert(!('claim_token' in (previewRes.matter as unknown as Record<string, unknown>)), 'PortalMatterView never contains claim_token')
    assert(
      !previewLeaksIdentity(previewRes.matter, {
        firstName: rawLead.first_name,
        lastName: rawLead.last_name,
        email: rawLead.email,
        phone: rawLead.phone,
        postcode: rawLead.postcode,
      }),
      'locked preview passes previewLeaksIdentity with zero leaks'
    )
    assert((previewRes.matter.statutoryFloor ?? 0) > 0, 'deterministic statutory floor computed')
  }

  const acceptedRes = buildPortalMatterView({ ...lockedClaim, status: 'claimed', claimed_at: NOW.toISOString() }, rawLead, [], NOW)
  assert(acceptedRes.ok, 'accepted matter builds cleanly')
  if (acceptedRes.ok) {
    assertEq(acceptedRes.matter.detailsShared, true, 'accepted matter detailsShared=true')
    assertEq(acceptedRes.matter.clientName, 'Claire Bennett', 'accepted matter reveals clientName')
    assertEq(acceptedRes.matter.email, 'claire.bennett@example.co.uk', 'accepted matter reveals email')
    assertEq(acceptedRes.matter.postcode, 'BS8 1TH', 'accepted matter reveals full postcode')
  }

  const erasedRes = buildPortalMatterView(lockedClaim, { ...rawLead, closed_reason: 'erased', closed_at: NOW.toISOString() }, [], NOW)
  assert(!erasedRes.ok, 'erased lead omitted from portal queue')

  const withdrawnRes = buildPortalMatterView(lockedClaim, { ...rawLead, closed_reason: 'consent_withdrawn', closed_at: NOW.toISOString() }, [], NOW)
  assert(!withdrawnRes.ok, 'consent_withdrawn lead omitted from portal queue')
}

// ---------------------------------------------------------------------------
// 6. Cockpit parity guards (firm_instructed & firm_completed)
// ---------------------------------------------------------------------------
{
  const parsedInst = parseLeadActionRequest({ action: 'firm_instructed', claimId: CLAIM_ID })
  assert(parsedInst.ok && parsedInst.request.action === 'firm_instructed', 'parse firm_instructed')

  const parsedComp = parseLeadActionRequest({ action: 'firm_completed', claimId: CLAIM_ID, feeGbp: 500 })
  assert(parsedComp.ok && parsedComp.request.action === 'firm_completed' && parsedComp.request.feeGbp === 500, 'parse firm_completed with fee')

  const badFee = parseLeadActionRequest({ action: 'firm_completed', claimId: CLAIM_ID, feeGbp: -1 })
  assert(!badFee.ok && badFee.message === REFUSALS.FEE_INVALID, 'cockpit firm_completed rejects negative fee')

  const ctx: GuardContext = {
    lead: makeLead(),
    claims: [makeClaim({ status: 'claimed' })],
    events: [],
    now: NOW,
    partnerFirm: null,
  }
  assert(checkFirmInstructed(ctx, CLAIM_ID).ok, 'checkFirmInstructed allows accepted claim')
  assert(checkFirmCompleted(ctx, CLAIM_ID).ok, 'checkFirmCompleted allows accepted claim')

  const alreadyDoneCtx: GuardContext = { ...ctx, lead: makeLead({ outcome: 'completed', outcome_at: NOW.toISOString() }) }
  assert(!checkFirmInstructed(alreadyDoneCtx, CLAIM_ID).ok, 'checkFirmInstructed refuses already completed lead')
  assert(!checkFirmCompleted(alreadyDoneCtx, CLAIM_ID).ok, 'checkFirmCompleted refuses already completed lead')
}

// ---------------------------------------------------------------------------
// 7. Sandbox air-gap checks
// ---------------------------------------------------------------------------
{
  assert(getSandboxDossierFixture('dossier_live_bristol_01', SANDBOX_DEMO_TOKEN) !== null, 'sandbox fixture resolves with demo token')
  assert(getSandboxDossierFixture('dossier_live_bristol_01', 'wrong_token') === null, 'sandbox rejects wrong token')
  assert(getSandboxDossierFixture('live_real_dossier_999', SANDBOX_DEMO_TOKEN) === null, 'sandbox rejects unknown dossierId')
}

// ---------------------------------------------------------------------------
// 8. Static security & multi-tenant contract checks
// ---------------------------------------------------------------------------
{
  const root = process.cwd()
  const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8')

  const mattersRoute = read('app/api/portal/matters/route.ts')
  assert(mattersRoute.includes('verifyPortalFirmRequest'), 'matters route enforces verifyPortalFirmRequest')
  assert(mattersRoute.includes(".eq('panel_firm_id', firm.firmId)"), 'matters route scopes claims strictly to firm.firmId')
  assert(!mattersRoute.includes("'claim_token'") && !mattersRoute.includes(', claim_token'), 'matters route never selects claim_token')

  const stageRoute = read('app/api/portal/matters/[id]/stage/route.ts')
  assert(stageRoute.includes('verifyPortalFirmRequest'), 'stage route enforces verifyPortalFirmRequest')
  assert(stageRoute.includes(".eq('panel_firm_id', firm.firmId)"), 'stage route scopes claims strictly to firm.firmId')
  assert(stageRoute.includes('application/json'), 'stage route enforces application/json Content-Type')

  const requestOtpRoute = read('app/api/portal/auth/request-otp/route.ts')
  assert(requestOtpRoute.includes('create_user: false'), 'request-otp disables self-signup (create_user: false)')

  const claimRoute = read('app/api/portal/claim/route.ts')
  assert(claimRoute.includes("type: 'firm_accepted'"), 'portal claim route writes firm_accepted event')
  assert(claimRoute.includes('verifyPortalFirmRequest'), 'portal claim route supports verified firm session')

  const middlewareSrc = read('middleware.ts')
  assert(middlewareSrc.includes("'/api/portal/auth/request-otp'"), 'middleware allowlists request-otp')
  assert(middlewareSrc.includes("'/api/portal/auth/verify-otp'"), 'middleware allowlists verify-otp')
  assert(middlewareSrc.includes("'/api/portal/seo-actions'"), 'middleware keeps seo-actions admin-only')

  const portalClient = read('app/portal/PortalClient.tsx')
  assert(!portalClient.includes('568912'), 'PortalClient has no leftover dev TOTP shortcut 568912')
  assert(!portalClient.includes('Command Center') && !portalClient.includes('Command Centre'), 'PortalClient removes Command Center/Centre copy')
}

console.log(`CRM Phase 2 evals: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
