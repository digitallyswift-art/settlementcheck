/** Builds the one-lead view for the cockpit. Pure: no database, no network. */
import {
  CLAIM_STATUS_LABELS,
  CLOSED_REASON_LABELS,
  ACCEPTED_STATUS_LIST,
  DAY5_CLOSED_LABEL,
  LEAD_OUTCOME_LABELS,
  OPEN_CLAIM_STATUSES,
  LEAD_STAGE_LABELS,
  type DuplicateLeadMatch,
  type LeadClaimRow,
  type LeadClaimView,
  type LeadDetail,
  type LeadEventRow,
  type LeadRow,
} from '@/lib/crm/crm-types'
import { evaluateLead } from './lead-evaluation'
import { buildWithheldSummary } from './lead-summary-text'
import { claimFirmLabel, isManualClaim, leadArea, readSigningDeadlineAnswer } from './lead-stage'
import { buildTimeline } from './lead-timeline'
import { SIGNING_DEADLINE_ANSWER_LABELS } from '@/lib/crm/crm-types'
import { workingMinutesBetween, formatWorkingDuration } from './working-time-elapsed'

export interface BuildLeadDetailArgs {
  lead: LeadRow
  claims: LeadClaimRow[]
  events: LeadEventRow[]
  now: Date
  partnerFirm: { panelFirmId: string | null; firmName: string | null } | null
  partnerLookupError: string | null
  panelFirms: { id: string; firmName: string }[]
  duplicates?: DuplicateLeadMatch[]
}

function toClaimView(c: LeadClaimRow, now: Date): LeadClaimView {
  const canDecline = (OPEN_CLAIM_STATUSES as readonly string[]).includes(c.status)
  const isLive = Date.parse(c.expires_at) > now.getTime()
  const isOpen = canDecline && isLive
  const isOverdue = canDecline && !isLive
  return {
    id: c.id,
    status: c.status,
    statusLabel: CLAIM_STATUS_LABELS[c.status] ?? c.status,
    firmLabel: claimFirmLabel(c),
    panelFirmId: c.panel_firm_id,
    lockedAt: c.locked_at,
    expiresAt: c.expires_at,
    claimedAt: c.claimed_at,
    isManual: isManualClaim(c),
    isOpen,
    isOverdue,
    canDecline,
    isAccepted: (ACCEPTED_STATUS_LIST as readonly string[]).includes(c.status),
  }
}

export function buildLeadDetail(args: BuildLeadDetailArgs): LeadDetail {
  const { lead, claims, events, now } = args
  // The detail page always shows the lead, test or not, so test leads are included here.
  const ev = evaluateLead({ lead, claims, events }, now, { includeTest: true })
  const elapsed = workingMinutesBetween(ev.stageStartedAt, now)
  const bd = lead.benchmark_data
  const answer = readSigningDeadlineAnswer(lead)
  const summaryBlocked =
    lead.consent !== true ||
    lead.email_verified !== true ||
    lead.closed_reason === 'consent_withdrawn' ||
    lead.closed_reason === 'erased'
  const summary = summaryBlocked
    ? { ok: false as const, reason: 'Summary is unavailable because consent is missing, unverified, withdrawn or erased.' }
    : buildWithheldSummary(lead)

  let closed: LeadDetail['closed'] = null
  if (lead.closed_at) {
    closed = {
      reason: lead.closed_reason,
      reasonLabel: lead.closed_reason ? CLOSED_REASON_LABELS[lead.closed_reason] ?? lead.closed_reason : 'Closed',
      at: lead.closed_at,
      byDay5Email: false,
    }
  } else if (lead.no_match_email_sent_at) {
    closed = { reason: null, reasonLabel: DAY5_CLOSED_LABEL, at: lead.no_match_email_sent_at, byDay5Email: true }
  }

  const accepted = claims.filter((c) => (ACCEPTED_STATUS_LIST as readonly string[]).includes(c.status))
  const firmsWithDetails = Array.from(new Set(accepted.map(claimFirmLabel)))
  const detailsSet = new Set(firmsWithDetails.map((f) => f.toLowerCase()))

  // UK GDPR Art. 19: track every firm that received a summary (even if not accepted).
  const summaryFirmSet = new Set<string>()
  const firmEventTypes = new Set([
    'summary_sent',
    'firm_declined',
    'firm_accepted',
    'firm_conflict_cleared',
    'firm_contacted',
    'firm_instructed',
    'firm_completed',
  ])
  for (const c of claims) {
    const label = claimFirmLabel(c)
    if (label && label !== 'Firm not recorded' && !detailsSet.has(label.toLowerCase())) {
      summaryFirmSet.add(label)
    }
  }
  for (const e of events) {
    if (firmEventTypes.has(e.type) && e.firm_name && e.firm_name.trim()) {
      const label = e.firm_name.trim()
      if (!detailsSet.has(label.toLowerCase())) summaryFirmSet.add(label)
    }
  }
  const firmsWithSummary = Array.from(summaryFirmSet)

  let partnerFirm: LeadDetail['partnerFirm'] = null
  const ref = (lead.partner_id || '').trim()
  if (ref) {
    partnerFirm = {
      reference: ref,
      firmName: args.partnerFirm?.firmName ?? null,
      lookupError: args.partnerLookupError,
    }
  }

  const firmLabel =
    ev.stage === 'partner_referral' ? (partnerFirm?.firmName ?? ev.firmLabel) : ev.firmLabel

  return {
    lead: {
      id: lead.id,
      receivedAt: lead.created_at,
      firstName: lead.first_name,
      email: lead.email,
      phone: lead.phone,
      postcode: lead.postcode,
      area: leadArea(lead),
      region: lead.postcode_region,
      contactTime: lead.contact_time || lead.preferred_time || null,
      sourceUrl: lead.source_url,
      partnerId: lead.partner_id,
    },
    figures: {
      salary: lead.salary,
      age: lead.age,
      monthsService: lead.months_service,
      yearsService: lead.years_service,
      offerAmount: lead.offer_amount,
      verdict: lead.verdict,
      minimumEstimate: lead.minimum_estimate,
      typicalLow: lead.typical_low,
      typicalHigh: lead.typical_high,
      reason: lead.reason,
      discrimination:
        lead.discrimination_flag === true || lead.discrimination === true || lead.discrimination === 'yes',
    },
    conflictCheck: {
      employerName: bd?.conflict_check?.employer_name?.trim() || null,
      signingDeadlineAnswer: answer,
      signingDeadlineLabel: answer ? SIGNING_DEADLINE_ANSWER_LABELS[answer] : null,
      hasDraftAgreement:
        typeof bd?.conflict_check?.has_draft_agreement === 'boolean' ? bd.conflict_check.has_draft_agreement : null,
    },
    stage: ev.stage,
    stageLabel: LEAD_STAGE_LABELS[ev.stage],
    firmLabel,
    isTest: ev.isTest,
    needsAction: ev.needsAction,
    timeInStage: {
      since: ev.stageStartedAt.toISOString(),
      workingMinutes: elapsed.minutes,
      capped: elapsed.capped,
      label: formatWorkingDuration(elapsed.minutes, elapsed.capped),
    },
    estimatedDeadline: ev.estimatedDeadline,
    consent: {
      version: bd?.consent_version ?? null,
      recordedAt: bd?.consent_recorded_at ?? null,
      scope: ev.consentScope,
    },
    closed,
    outcome:
      lead.outcome && lead.outcome_at
        ? {
            value: lead.outcome,
            label: LEAD_OUTCOME_LABELS[lead.outcome] ?? lead.outcome,
            at: lead.outcome_at,
          }
        : null,
    nextAction: { text: lead.next_action, due: lead.next_action_due },
    claims: claims.map((c) => toClaimView(c, now)),
    events,
    timeline: buildTimeline(claims, events),
    partnerFirm,
    firmsWithDetails,
    firmsWithSummary,
    panelFirms: args.panelFirms,
    summary: summary.ok ? { text: summary.text, error: null } : { text: null, error: summary.reason },
    ledger: {
      introductionFeeGbp:
        typeof lead.introduction_fee_gbp === 'number'
          ? lead.introduction_fee_gbp
          : lead.introduction_fee_gbp !== null && lead.introduction_fee_gbp !== undefined
            ? Number(lead.introduction_fee_gbp)
            : null,
      creditGbp:
        typeof lead.credit_gbp === 'number'
          ? lead.credit_gbp
          : lead.credit_gbp !== null && lead.credit_gbp !== undefined
            ? Number(lead.credit_gbp)
            : null,
      creditReason: lead.credit_reason ?? null,
      creditedAt: lead.credited_at ?? null,
    },
    duplicates: args.duplicates ?? [],
  }
}
