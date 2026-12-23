/**
 * Pure validation and state-transition guards for /api/portal/matters/[id]/stage/.
 * No database, no network. Tested directly by scripts/evals/crm-phase2-evals.ts.
 */
import {
  ACCEPTED_STATUS_LIST,
  CRM_TEXT_LIMITS,
  OPEN_CLAIM_STATUSES,
  type ClaimStatus,
  type LeadEventType,
  type LeadOutcome,
} from '@/lib/crm/crm-types'
import type { MatterStage } from '../portal-sandbox'

export const PORTAL_STAGE_ACTIONS = [
  'conflict_cleared',
  'client_called',
  'advice_issued',
  'signed_billed',
  'release',
] as const
export type PortalStageAction = (typeof PORTAL_STAGE_ACTIONS)[number]

export interface ParsedPortalStageRequest {
  action: PortalStageAction
  reason?: string
  feeGbp?: number | null
}

export const PORTAL_REFUSALS = {
  BAD_BODY: 'The request could not be read. Reload the page and try again.',
  UNKNOWN_ACTION: 'Choose a valid matter stage or release action.',
  REASON_REQUIRED: 'Select or enter a reason for releasing this matter.',
  REASON_TOO_LONG: `Keep the release reason under ${CRM_TEXT_LIMITS.reason} characters.`,
  FEE_INVALID: 'Enter a valid non-negative fee amount in GBP.',
  LEAD_CLOSED: 'This matter has closed and can no longer be updated.',
  NOT_ACCEPTED: 'Accept this matter before updating its progress stage.',
  ALREADY_RELEASED: 'This matter has already been released or its hold has ended.',
  COMPLETED_CANNOT_RELEASE: 'A completed matter cannot be released back to the pool.',
  NOT_FOUND: 'Matter not found for your firm.',
} as const

export const MAX_FEE_GBP = 500_000

export function parsePortalStageRequest(
  body: unknown
): { ok: true; request: ParsedPortalStageRequest } | { ok: false; message: string } {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, message: PORTAL_REFUSALS.BAD_BODY }
  }
  const b = body as Record<string, unknown>
  const action = b.action
  if (typeof action !== 'string' || !(PORTAL_STAGE_ACTIONS as readonly string[]).includes(action)) {
    return { ok: false, message: PORTAL_REFUSALS.UNKNOWN_ACTION }
  }

  if (action === 'release') {
    const reason = typeof b.reason === 'string' ? b.reason.trim() : ''
    if (!reason) return { ok: false, message: PORTAL_REFUSALS.REASON_REQUIRED }
    if (reason.length > CRM_TEXT_LIMITS.reason) return { ok: false, message: PORTAL_REFUSALS.REASON_TOO_LONG }
    return { ok: true, request: { action: 'release', reason } }
  }

  if (action === 'signed_billed') {
    let feeGbp: number | null = null
    if (b.feeGbp !== undefined && b.feeGbp !== null && b.feeGbp !== '') {
      const n = typeof b.feeGbp === 'number' ? b.feeGbp : Number(b.feeGbp)
      if (!Number.isFinite(n) || n < 0 || n > MAX_FEE_GBP) {
        return { ok: false, message: PORTAL_REFUSALS.FEE_INVALID }
      }
      feeGbp = Math.round(n * 100) / 100
    }
    return { ok: true, request: { action: 'signed_billed', feeGbp } }
  }

  return { ok: true, request: { action: action as PortalStageAction } }
}

export interface PortalStageGuardInput {
  claimStatus: ClaimStatus
  leadClosedAt: string | null
  leadNoMatchEmailSentAt: string | null
  leadOutcome: LeadOutcome | null
}

export interface PortalStagePlan {
  nextClaimStatus: ClaimStatus | null
  nextOutcome: LeadOutcome | null
  clearOutcome: boolean
  eventType: LeadEventType
  eventDetails: Record<string, unknown>
}

export type PortalStageGuardResult =
  | { ok: true; plan: PortalStagePlan }
  | { ok: false; status: 400 | 409 | 410; message: string }

export function evaluatePortalStageTransition(
  req: ParsedPortalStageRequest,
  ctx: PortalStageGuardInput
): PortalStageGuardResult {
  if (ctx.leadClosedAt || ctx.leadNoMatchEmailSentAt) {
    return { ok: false, status: 410, message: PORTAL_REFUSALS.LEAD_CLOSED }
  }

  const isAccepted = (ACCEPTED_STATUS_LIST as readonly string[]).includes(ctx.claimStatus)
  const isOpen = (OPEN_CLAIM_STATUSES as readonly string[]).includes(ctx.claimStatus)

  if (req.action === 'release') {
    if (ctx.leadOutcome === 'completed') {
      return { ok: false, status: 409, message: PORTAL_REFUSALS.COMPLETED_CANNOT_RELEASE }
    }
    if (!isOpen && !isAccepted) {
      return { ok: false, status: 409, message: PORTAL_REFUSALS.ALREADY_RELEASED }
    }
    return {
      ok: true,
      plan: {
        nextClaimStatus: 'released',
        nextOutcome: null,
        clearOutcome: ctx.leadOutcome === 'instructed',
        eventType: 'firm_declined',
        eventDetails: { reason: req.reason ?? '' },
      },
    }
  }

  if (!isAccepted) {
    return { ok: false, status: 409, message: PORTAL_REFUSALS.NOT_ACCEPTED }
  }

  switch (req.action) {
    case 'conflict_cleared':
      return {
        ok: true,
        plan: {
          nextClaimStatus: null,
          nextOutcome: null,
          clearOutcome: false,
          eventType: 'firm_conflict_cleared',
          eventDetails: {},
        },
      }
    case 'client_called':
      return {
        ok: true,
        plan: {
          nextClaimStatus: 'contacted',
          nextOutcome: null,
          clearOutcome: false,
          eventType: 'firm_contacted',
          eventDetails: {},
        },
      }
    case 'advice_issued':
      return {
        ok: true,
        plan: {
          nextClaimStatus: ctx.claimStatus === 'contacted' ? null : 'contacted',
          nextOutcome: 'instructed',
          clearOutcome: false,
          eventType: 'firm_instructed',
          eventDetails: {},
        },
      }
    case 'signed_billed':
      return {
        ok: true,
        plan: {
          nextClaimStatus: ctx.claimStatus === 'contacted' ? null : 'contacted',
          nextOutcome: 'completed',
          clearOutcome: false,
          eventType: 'firm_completed',
          eventDetails: req.feeGbp !== null && req.feeGbp !== undefined ? { fee_gbp: req.feeGbp } : {},
        },
      }
  }
}

/**
 * Derives the portal dropdown MatterStage for an accepted claim from live DB state.
 */
export function derivePortalMatterStage(
  claimStatus: ClaimStatus,
  leadOutcome: LeadOutcome | null | undefined,
  firmEventTypes: readonly string[]
): MatterStage | undefined {
  if (!(ACCEPTED_STATUS_LIST as readonly string[]).includes(claimStatus)) {
    return undefined
  }
  if (leadOutcome === 'completed' || firmEventTypes.includes('firm_completed')) {
    return 'signed_billed'
  }
  if (leadOutcome === 'instructed' || firmEventTypes.includes('firm_instructed')) {
    return 'advice_issued'
  }
  if (claimStatus === 'contacted' || firmEventTypes.includes('firm_contacted')) {
    return 'client_called'
  }
  return 'conflict_cleared'
}
