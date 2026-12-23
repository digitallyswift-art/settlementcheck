/**
 * Lead stage, estimated deadline and firm labels for the Leads CRM (plan 3.2 and 3.4).
 * Pure: no database, no network.
 */
import { consentAllowsMultipleFirms } from './consent-version'
import { outwardCodeOnly } from './dossier-preview'
import {
  ACCEPTED_STATUS_LIST,
  ESTIMATED_DEADLINE_HOURS,
  ESTIMATED_DEADLINE_NOTE,
  MANUAL_DOSSIER_PREFIX,
  MANUAL_HANDOFF_NOTE_PREFIX,
  MANUAL_SUMMARY_NOTE_PREFIX,
  OPEN_CLAIM_STATUSES,
  SIGNING_DEADLINE_ANSWERS,
  SIGNING_DEADLINE_ANSWER_LABELS,
  type ConsentScope,
  type EstimatedDeadline,
  type LeadClaimRow,
  type LeadEventSummary,
  type LeadRow,
  type LeadStage,
  type SigningDeadlineAnswer,
} from '@/lib/crm/crm-types'

const HOUR_MS = 60 * 60 * 1000

export function isNotReady(lead: LeadRow): boolean {
  return lead.consent !== true || lead.email_verified !== true
}

export function isTestLead(lead: LeadRow): boolean {
  return lead.benchmark_data?.is_test === true
}

function isOpenStatus(status: string): boolean {
  return (OPEN_CLAIM_STATUSES as readonly string[]).includes(status)
}

function isAcceptedStatus(status: string): boolean {
  return (ACCEPTED_STATUS_LIST as readonly string[]).includes(status)
}

function ms(value: string | null | undefined): number | null {
  if (!value) return null
  const t = Date.parse(value)
  return Number.isNaN(t) ? null : t
}

/** Priority table, plan 3.2. First match wins. */
export function getLeadStage(
  lead: LeadRow,
  claims: LeadClaimRow[],
  now: Date = new Date(),
  options: { includeTest?: boolean } = {}
): LeadStage {
  if (isNotReady(lead)) return 'not_ready'
  if (!options.includeTest && isTestLead(lead)) return 'test'
  if (lead.closed_at || lead.no_match_email_sent_at) return 'closed'
  if (lead.outcome === 'completed') return 'completed'
  if (lead.outcome === 'instructed') return 'instructed'
  if (claims.some((c) => c.status === 'contacted')) return 'contacted'
  if (claims.some((c) => c.status === 'claimed' || c.status === 'dispatched_pms')) return 'accepted'
  const nowMs = now.getTime()
  if (claims.some((c) => isOpenStatus(c.status) && (ms(c.expires_at) ?? -Infinity) > nowMs)) return 'waiting'
  if (typeof lead.partner_id === 'string' && lead.partner_id.trim() !== '') return 'partner_referral'
  return 'available'
}

/**
 * When the lead entered its current stage. lead_claims has no updated_at and no status history,
 * so after automated changes this is the best available estimate (see lead-timeline.ts).
 */
export function getStageStartedAt(
  stage: LeadStage,
  lead: LeadRow,
  claims: LeadClaimRow[],
  events: Pick<LeadEventSummary, 'type' | 'created_at'>[],
  now: Date
): Date {
  const created = ms(lead.created_at) ?? now.getTime()
  const nowMs = now.getTime()

  switch (stage) {
    case 'available': {
      const candidates: number[] = [created]
      for (const c of claims) {
        const expires = ms(c.expires_at)
        if (c.status === 'expired' && expires !== null) candidates.push(Math.min(expires, nowMs))
        else if (isOpenStatus(c.status) && expires !== null && expires <= nowMs) candidates.push(expires)
        else if (c.status === 'released') {
          const locked = ms(c.locked_at)
          if (locked !== null) candidates.push(locked)
        }
      }
      for (const e of events) {
        if (e.type === 'firm_declined' || e.type === 'lead_reopened') {
          const t = ms(e.created_at)
          if (t !== null) candidates.push(t)
        }
      }
      return new Date(Math.max(...candidates))
    }
    case 'waiting': {
      const times = claims
        .filter((c) => isOpenStatus(c.status) && (ms(c.expires_at) ?? -Infinity) > nowMs)
        .map((c) => ms(c.locked_at))
        .filter((t): t is number => t !== null)
      return new Date(times.length ? Math.min(...times) : created)
    }
    case 'accepted': {
      const times = claims
        .filter((c) => c.status === 'claimed' || c.status === 'dispatched_pms')
        .map((c) => ms(c.claimed_at) ?? ms(c.locked_at))
        .filter((t): t is number => t !== null)
      return new Date(times.length ? Math.max(...times) : created)
    }
    case 'contacted': {
      const eventTimes = events
        .filter((e) => e.type === 'firm_contacted')
        .map((e) => ms(e.created_at))
        .filter((t): t is number => t !== null)
      if (eventTimes.length) return new Date(Math.max(...eventTimes))
      const times = claims
        .filter((c) => c.status === 'contacted')
        .map((c) => ms(c.claimed_at) ?? ms(c.locked_at))
        .filter((t): t is number => t !== null)
      return new Date(times.length ? Math.max(...times) : created)
    }
    case 'completed': {
      const outcomeAt = ms(lead.outcome_at)
      if (outcomeAt !== null) return new Date(outcomeAt)
      const eventTimes = events
        .filter((e) => e.type === 'firm_completed')
        .map((e) => ms(e.created_at))
        .filter((t): t is number => t !== null)
      return new Date(eventTimes.length ? Math.max(...eventTimes) : created)
    }
    case 'instructed': {
      const outcomeAt = ms(lead.outcome_at)
      if (outcomeAt !== null) return new Date(outcomeAt)
      const eventTimes = events
        .filter((e) => e.type === 'firm_instructed')
        .map((e) => ms(e.created_at))
        .filter((t): t is number => t !== null)
      return new Date(eventTimes.length ? Math.max(...eventTimes) : created)
    }
    case 'closed': {
      const t = ms(lead.closed_at) ?? ms(lead.no_match_email_sent_at)
      return new Date(t ?? created)
    }
    default:
      return new Date(created)
  }
}

/** The employee's signing-deadline answer, or null if missing or not a known value. */
export function readSigningDeadlineAnswer(lead: LeadRow): SigningDeadlineAnswer | null {
  const bd = lead.benchmark_data
  const raw = bd?.conflict_check?.signing_deadline ?? bd?.signing_urgency
  if (typeof raw !== 'string') return null
  return (SIGNING_DEADLINE_ANSWERS as readonly string[]).includes(raw) ? (raw as SigningDeadlineAnswer) : null
}

/** Estimated date from the answer, in calendar hours after the lead arrived (plan 3.4). */
export function getEstimatedDeadline(lead: LeadRow): EstimatedDeadline {
  const answer = readSigningDeadlineAnswer(lead)
  const hours = answer ? ESTIMATED_DEADLINE_HOURS[answer] : undefined
  const created = ms(lead.created_at)
  const estimatedAt =
    hours !== undefined && created !== null ? new Date(created + hours * HOUR_MS).toISOString() : null
  return {
    answer,
    answerLabel: answer ? SIGNING_DEADLINE_ANSWER_LABELS[answer] : null,
    estimatedAt,
    note: ESTIMATED_DEADLINE_NOTE,
  }
}

export function getConsentScope(lead: LeadRow): ConsentScope {
  return consentAllowsMultipleFirms(lead.benchmark_data?.consent_version) ? 'several_firms' : 'one_firm'
}

export function isManualClaim(claim: LeadClaimRow): boolean {
  return typeof claim.dossier_id === 'string' && claim.dossier_id.startsWith(MANUAL_DOSSIER_PREFIX)
}

export function claimFirmLabel(claim: LeadClaimRow): string {
  if (claim.panel_firm_name && claim.panel_firm_name.trim()) return claim.panel_firm_name.trim()
  const notes = (claim.notes ?? '').trim()
  for (const prefix of [MANUAL_SUMMARY_NOTE_PREFIX, MANUAL_HANDOFF_NOTE_PREFIX]) {
    if (notes.startsWith(prefix)) {
      const name = notes.slice(prefix.length).trim()
      if (name) return name
    }
  }
  return 'Firm not recorded'
}

export function currentFirmLabel(stage: LeadStage, claims: LeadClaimRow[], now: Date = new Date()): string | null {
  if (stage === 'completed' || stage === 'instructed' || stage === 'contacted' || stage === 'accepted') {
    const accepted = claims.filter((c) => isAcceptedStatus(c.status))
    const preferred = stage === 'contacted' ? accepted.filter((c) => c.status === 'contacted') : accepted
    const row = (preferred.length ? preferred : accepted)[0]
    return row ? claimFirmLabel(row) : null
  }
  if (stage === 'waiting') {
    const nowMs = now.getTime()
    const labels = claims
      .filter((c) => isOpenStatus(c.status) && (ms(c.expires_at) ?? -Infinity) > nowMs)
      .map(claimFirmLabel)
    return labels.length ? Array.from(new Set(labels)).join(', ') : null
  }
  if (stage === 'partner_referral') return 'Referring firm'
  return null
}

/** Area shown in lists and exports: outward code only. */
export function leadArea(lead: LeadRow): string {
  return outwardCodeOnly(lead.postcode) || lead.postcode_region || ''
}
