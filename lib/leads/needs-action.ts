/**
 * Needs action rules (plan 4.5). One rule set, used by the list, the lead page and the daily email.
 * Pure: no database, no network.
 *
 * Which rules apply depends on the stage:
 * - not_ready, test, closed: none
 * - available: 1, 2b, 4, 5, 6
 * - waiting: 2a, 4, 5
 * - accepted: 3, 4
 * - contacted: 4
 * - partner_referral: 4 only (the referring firm already has the details)
 */
import { addWorkingHours, WORKING_DAY_END, WORKING_DAY_START } from './claim-hold'
import {
  NEEDS_ACTION_REASONS,
  OPEN_CLAIM_STATUSES,
  type LeadClaimRow,
  type LeadEventSummary,
  type LeadRow,
  type LeadStage,
  type NeedsActionReason,
} from '@/lib/crm/crm-types'
import { getEstimatedDeadline, getConsentScope } from './lead-stage'
import { londonDateKey } from './london-time'

export const WORKING_DAY_HOURS =
  (WORKING_DAY_END.hour * 60 + WORKING_DAY_END.minute - (WORKING_DAY_START.hour * 60 + WORKING_DAY_START.minute)) / 60
export const AVAILABLE_ACTION_WORKING_HOURS = 4
export const HOLD_WARNING_WORKING_HOURS = 1
export const DEADLINE_WARNING_HOURS = 48

const HOUR_MS = 60 * 60 * 1000

function t(value: string | null | undefined): number | null {
  if (!value) return null
  const n = Date.parse(value)
  return Number.isNaN(n) ? null : n
}

function isOpen(c: LeadClaimRow): boolean {
  return (OPEN_CLAIM_STATUSES as readonly string[]).includes(c.status)
}

export function getNeedsActionReasons(
  input: {
    lead: LeadRow
    claims: LeadClaimRow[]
    events: Pick<LeadEventSummary, 'type' | 'created_at'>[]
    stage: LeadStage
    stageStartedAt: Date
  },
  now: Date
): NeedsActionReason[] {
  const { lead, claims, events, stage, stageStartedAt } = input
  const nowMs = now.getTime()
  const found = new Set<NeedsActionReason>()

  if (stage === 'not_ready' || stage === 'test' || stage === 'closed' || stage === 'completed') return []

  const isAvailable = stage === 'available'
  const isWaiting = stage === 'waiting'

  // 1. Available for more than 4 working hours (the clock restarts when the stage restarts).
  if (isAvailable && addWorkingHours(stageStartedAt, AVAILABLE_ACTION_WORKING_HOURS).getTime() < nowMs) {
    found.add('available_too_long')
  }

  // 2a. A hold ends within 1 working hour.
  if (isWaiting) {
    const warnAt = addWorkingHours(now, HOLD_WARNING_WORKING_HOURS).getTime()
    const ending = claims.some((c) => {
      const exp = t(c.expires_at)
      return isOpen(c) && exp !== null && exp > nowMs && warnAt >= exp
    })
    if (ending) found.add('hold_ending_soon')
  }

  // 2b. A hold has ended with no reply: either not yet swept, or already marked expired.
  //     Only raised when available (not while another firm already holds a live hold).
  if (isAvailable) {
    const overdueOpen = claims.some((c) => {
      const exp = t(c.expires_at)
      return isOpen(c) && exp !== null && exp <= nowMs
    })
    let latestExpired = false
    if (claims.length > 0) {
      const latest = [...claims].sort((a, b) => {
        const byLocked = (t(a.locked_at) ?? 0) - (t(b.locked_at) ?? 0)
        return byLocked !== 0 ? byLocked : (t(a.created_at) ?? 0) - (t(b.created_at) ?? 0)
      })[claims.length - 1]
      latestExpired = latest.status === 'expired'
    }
    if (overdueOpen || latestExpired) found.add('hold_ended_no_reply')
  }

  // 3. Accepted with no contact confirmed after 1 working day (8.5 working hours).
  if (stage === 'accepted' && addWorkingHours(stageStartedAt, WORKING_DAY_HOURS).getTime() < nowMs) {
    found.add('accepted_no_contact')
  }

  // 4. Next action due (London date, due today counts).
  if (lead.next_action_due && londonDateKey(now) >= lead.next_action_due) {
    found.add('next_action_due')
  }

  // 5. Estimated deadline within 48 hours (or passed) and no firm has accepted.
  if (isAvailable || isWaiting) {
    const est = t(getEstimatedDeadline(lead).estimatedAt)
    if (est !== null && est - nowMs <= DEADLINE_WARNING_HOURS * HOUR_MS) found.add('deadline_close')
  }

  // 6. One-firm consent and that firm declined: ask the employee before trying another firm.
  //    Only raised when available (clears if a live hold is active).
  if (isAvailable && getConsentScope(lead) === 'one_firm') {
    const declined = claims.some((c) => c.status === 'released') || events.some((e) => e.type === 'firm_declined')
    if (declined) found.add('one_firm_declined')
  }

  return NEEDS_ACTION_REASONS.filter((r) => found.has(r))
}
