/**
 * Pure builder that converts a live (lead_claims, leads, lead_events) tuple into a
 * client-safe PortalMatterView for /portal/.
 *
 * Security invariants:
 * - Never includes `claim_token`.
 * - For unaccepted matters (`locked` / `offered`), withholds name, email, phone, and inward postcode,
 *   and runs `previewLeaksIdentity()` fail-closed before returning.
 * - Computes statutory floor and tax-free split deterministically via `lib/calculations.ts`.
 */
import { getLeadFigures } from './calc-inputs'
import {
  ACCEPTED_CLAIM_STATUSES,
  PREVIEW_CLAIM_STATUSES,
  WITHHELD_TEXT,
  outwardCodeOnly,
  previewLeaksIdentity,
} from './dossier-preview'
import { derivePortalMatterStage } from './portal-guards'
import {
  SIGNING_DEADLINE_ANSWER_LABELS,
  type ClaimStatus,
  type LeadBenchmarkData,
  type LeadOutcome,
  type SigningDeadlineAnswer,
} from '@/lib/crm/crm-types'
import type { MatterStage } from '../portal-sandbox'

export interface PortalMatterView {
  id: string
  claimId: string
  leadId: string
  detailsShared: boolean
  clientName: string
  email: string | null
  phone: string | null
  postcode: string
  cityArea: string
  employerName?: string
  employerNameSource?: 'draft_extracted' | 'employee_provided'
  signingDeadlineLabel: string
  isUrgentDeadline: boolean
  hasDraftAgreement: boolean
  clientGoal: 'Negotiate Higher' | 'Fast s.203 Sign-Off'
  disputeReasonLabel: string
  salary: number
  /** Null when not given. */
  yearsOfService: number | null
  /** Null when not given. */
  age: number | null
  employerOffer: number
  /** The offer plus notice pay, when notice is paid on top. */
  effectiveOffer: number
  offerIncludesNotice: boolean
  /** Null when salary or length of service was not given. */
  statutoryFloor: number | null
  /** True when age was not given and the minimum includes redundancy pay, which depends on it. */
  redundancyAssumesAge: boolean
  /** True when nobody recorded whether the offer includes notice pay. */
  noticeAssumed: boolean
  /** Null when salary or length of service was not given: the split needs notice pay. */
  taxFreeAmount: number | null
  taxableExcess: number | null
  /** Null when not recorded. Never assume a figure. */
  employerLegalFee: number | null
  captiveSteering: boolean
  status: 'locked' | 'offered' | 'claimed' | 'released' | 'completed' | 'expired'
  claimStatus: ClaimStatus
  releaseReason?: string
  stage?: MatterStage
  expiresAt?: string
  timeRemainingSec?: number
  receivedAt: string
  receivedAtIso: string
}

export interface RawPortalClaim {
  id: string
  dossier_id: string
  lead_id: string | null
  panel_firm_id: string | null
  status: ClaimStatus
  locked_at: string
  expires_at: string
  claimed_at: string | null
  notes: string | null
  created_at: string
}

export interface RawPortalLead {
  id: string
  created_at: string
  first_name: string | null
  last_name?: string | null
  email: string
  phone: string | null
  postcode: string | null
  postcode_region: string | null
  salary: number | null
  age: number | null
  months_service: number | null
  years_service: number | null
  offer_amount: number | null
  reason: string | null
  dispute_category?: string | null
  discrimination: string | boolean | null
  discrimination_flag: boolean | null
  employer_legal_fee?: number | null
  benchmark_data: LeadBenchmarkData | null
  source_url?: string | null
  closed_at: string | null
  closed_reason: string | null
  no_match_email_sent_at: string | null
  outcome?: LeadOutcome | null
  outcome_at?: string | null
}

const VALID_CALC_REASONS = new Set<string>([
  'redundancy',
  'redundancy_collective',
  'dismissal',
  'constructive',
  'performance',
  'pip',
  'restructure',
  'mutual',
  'discrimination',
  'grievance',
  'whistleblowing',
  'ill_health',
  'other',
])

const DISPUTE_LABELS: Record<string, string> = {
  redundancy: 'Redundancy',
  redundancy_collective: 'Collective Redundancy',
  dismissal: 'Dismissal',
  constructive: 'Constructive Dismissal',
  performance: 'Performance / PIP Exit',
  pip: 'Performance / PIP Exit',
  restructure: 'Restructure / Role Change',
  mutual: 'Mutual Agreement',
  discrimination: 'Discrimination / Equality Act',
  grievance: 'Grievance / Dispute',
  whistleblowing: 'Whistleblowing / Protected Disclosure',
  ill_health: 'Ill-Health Termination',
  other: 'Settlement Agreement',
}

function formatRelativeReceived(iso: string, now: Date): string {
  const ms = Date.parse(iso)
  if (Number.isNaN(ms)) return 'Recently'
  const diffMin = Math.max(0, Math.floor((now.getTime() - ms) / 60_000))
  if (diffMin < 1) return 'Just now'
  if (diffMin < 60) return `${diffMin} min${diffMin === 1 ? '' : 's'} ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr} hour${diffHr === 1 ? '' : 's'} ago`
  const diffDays = Math.floor(diffHr / 24)
  if (diffDays === 1) return 'Yesterday'
  return `${diffDays} days ago`
}

export function buildPortalMatterView(
  claim: RawPortalClaim,
  lead: RawPortalLead,
  firmEvents: ReadonlyArray<{ type: string; details?: Record<string, unknown> }>,
  now: Date = new Date()
): { ok: true; matter: PortalMatterView } | { ok: false; reason: string } {
  // Never surface erased or consent-withdrawn leads in the portal queue.
  if (lead.closed_reason === 'erased' || lead.closed_reason === 'consent_withdrawn') {
    return { ok: false, reason: 'Lead is erased or consent withdrawn.' }
  }

  const isAccepted = ACCEPTED_CLAIM_STATUSES.has(claim.status)
  const isPreview = PREVIEW_CLAIM_STATUSES.has(claim.status)
  const nowMs = now.getTime()
  const expiresAtMs = Date.parse(claim.expires_at)
  const isExpiredPreview = isPreview && (!Number.isFinite(expiresAtMs) || expiresAtMs <= nowMs)

  // Deterministic statutory calculation via lib/calculations.ts
  const figures = getLeadFigures(lead)
  const yearsOfService = figures.months === null ? null : Math.floor(figures.months / 12)
  const rawReason = figures.reason ?? 'other'
  const calcReason: string = VALID_CALC_REASONS.has(rawReason) ? rawReason : 'other'

  const bd = lead.benchmark_data
  const conflict = bd?.conflict_check
  const rawDeadline = String(conflict?.signing_deadline || bd?.signing_urgency || '')
  const signingDeadlineLabel =
    rawDeadline in SIGNING_DEADLINE_ANSWER_LABELS
      ? SIGNING_DEADLINE_ANSWER_LABELS[rawDeadline as SigningDeadlineAnswer]
      : 'Not specified'
  const isUrgentDeadline = rawDeadline === 'within_48h' || rawDeadline === 'this_week'
  const employerName =
    typeof conflict?.employer_name === 'string' && conflict.employer_name.trim()
      ? conflict.employer_name.trim()
      : undefined

  const area = outwardCodeOnly(lead.postcode) || lead.postcode_region || 'UK'
  const fullName = [lead.first_name, lead.last_name].filter((v) => typeof v === 'string' && v.trim()).join(' ').trim()

  const stage = derivePortalMatterStage(
    claim.status,
    lead.outcome ?? null,
    firmEvents.map((e) => e.type)
  )

  let uiStatus: PortalMatterView['status']
  if (stage === 'signed_billed' || lead.outcome === 'completed') {
    uiStatus = 'completed'
  } else if (isAccepted) {
    uiStatus = 'claimed'
  } else if (claim.status === 'released') {
    uiStatus = 'released'
  } else if (claim.status === 'expired' || isExpiredPreview || lead.closed_at || lead.no_match_email_sent_at) {
    uiStatus = 'expired'
  } else if (claim.status === 'offered') {
    uiStatus = 'offered'
  } else {
    uiStatus = 'locked'
  }

  const lastDecline = [...firmEvents].reverse().find((e) => e.type === 'firm_declined')
  const releaseReason =
    typeof lastDecline?.details?.reason === 'string' && lastDecline.details.reason.trim()
      ? lastDecline.details.reason.trim()
      : undefined

  const timeRemainingSec =
    (uiStatus === 'locked' || uiStatus === 'offered') && Number.isFinite(expiresAtMs)
      ? Math.max(0, Math.floor((expiresAtMs - nowMs) / 1000))
      : undefined

  const matter: PortalMatterView = {
    id: claim.dossier_id,
    claimId: claim.id,
    leadId: lead.id,
    detailsShared: isAccepted,
    clientName: isAccepted ? fullName || 'Verified Employee' : WITHHELD_TEXT,
    email: isAccepted ? lead.email : null,
    phone: isAccepted ? lead.phone : null,
    postcode: isAccepted ? (lead.postcode || area) : area,
    cityArea: lead.postcode_region || area,
    employerName,
    employerNameSource: employerName ? 'employee_provided' : undefined,
    signingDeadlineLabel,
    isUrgentDeadline,
    hasDraftAgreement: Boolean(conflict?.has_draft_agreement),
    clientGoal: figures.shortfall > 0 ? 'Negotiate Higher' : 'Fast s.203 Sign-Off',
    disputeReasonLabel: DISPUTE_LABELS[calcReason] || 'Settlement Agreement',
    salary: figures.salary ?? 0,
    yearsOfService,
    age: figures.age,
    employerOffer: figures.offer,
    effectiveOffer: figures.result?.effectiveOffer ?? figures.offer,
    offerIncludesNotice: figures.offerIncludesNotice,
    statutoryFloor: figures.result?.minimum ?? null,
    redundancyAssumesAge: figures.redundancyAssumesAge,
    noticeAssumed: figures.noticeAssumed,
    taxFreeAmount: figures.result?.taxFreeAmount ?? null,
    taxableExcess: figures.result?.taxableTermination ?? null,
    employerLegalFee:
      typeof lead.employer_legal_fee === 'number' && lead.employer_legal_fee > 0 ? lead.employer_legal_fee : null,
    captiveSteering: false,
    status: uiStatus,
    claimStatus: claim.status,
    releaseReason,
    stage,
    expiresAt: uiStatus === 'locked' || uiStatus === 'offered' ? claim.expires_at : undefined,
    timeRemainingSec,
    receivedAt: formatRelativeReceived(claim.created_at || lead.created_at, now),
    receivedAtIso: claim.created_at || lead.created_at,
  }

  // Fail-closed privacy assertion: unaccepted matter previews must never leak direct identity.
  if (!isAccepted) {
    const identity = {
      firstName: lead.first_name,
      lastName: lead.last_name,
      email: lead.email,
      phone: lead.phone,
      postcode: lead.postcode,
    }
    if (previewLeaksIdentity(matter, identity)) {
      return { ok: false, reason: 'Preview failed client-details-withheld check.' }
    }
  }

  return { ok: true, matter }
}
