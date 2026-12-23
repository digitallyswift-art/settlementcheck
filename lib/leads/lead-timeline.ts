/**
 * Timeline for one lead: lead_events rows plus entries derived from lead_claims rows.
 *
 * Important limit: lead_claims has no status history and no updated_at, only the row's current
 * status. Changes made in the cockpit appear through their lead_events rows. Changes made by
 * automated flows (the watchdog expiring a hold, a firm accepting in the portal) show only as the
 * row's current status, with the times the row itself records (locked_at, claimed_at, expires_at).
 * Pure: no database, no network.
 */
import { formatHoldEnd } from './claim-hold'
import {
  CLAIM_STATUS_LABELS,
  CLOSED_REASON_LABELS,
  LEAD_EVENT_LABELS,
  type ClosedReason,
  type LeadClaimRow,
  type LeadEventRow,
  type TimelineEntry,
} from '@/lib/crm/crm-types'
import { claimFirmLabel, isManualClaim } from './lead-stage'

const CLAIM_ACTOR = 'system (claim record)'

function str(v: unknown): string | null {
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : null
}

function eventDetail(event: LeadEventRow): string | null {
  const d = (event.details ?? {}) as Record<string, unknown>
  if (d.erased === true) return 'Details erased on request'
  switch (event.type) {
    case 'firm_declined':
      return str(d.reason)
    case 'note_added':
      return str(d.note)
    case 'next_action_set': {
      const text = str(d.text)
      const due = str(d.due)
      if (text && due) return `${text} (due ${due})`
      return text ?? (due ? `Due ${due}` : 'Next action cleared')
    }
    case 'lead_closed': {
      const reason = str(d.reason)
      const label = reason ? CLOSED_REASON_LABELS[reason as ClosedReason] ?? reason : null
      const note = str(d.note)
      return [label, note].filter(Boolean).join('. ') || null
    }
    case 'lead_reopened': {
      const prev = str(d.previous_reason)
      return prev ? `Previously closed: ${CLOSED_REASON_LABELS[prev as ClosedReason] ?? prev}` : null
    }
    case 'details_exported': {
      const fields = Array.isArray(d.fields) ? d.fields.filter((f): f is string => typeof f === 'string') : []
      return fields.length ? `Copied: ${fields.join(', ')}` : null
    }
    case 'summary_sent': {
      const exp = str(d.expires_at)
      return exp ? `Hold ends ${formatHoldEnd(new Date(exp))}` : null
    }
    case 'firm_completed': {
      const fee = typeof d.fee_gbp === 'number' && Number.isFinite(d.fee_gbp) && d.fee_gbp > 0 ? d.fee_gbp : null
      return fee !== null ? `Employer fee recorded: £${fee.toLocaleString('en-GB')} + VAT` : null
    }
    case 'fee_recorded': {
      const fee = typeof d.fee_gbp === 'number' && Number.isFinite(d.fee_gbp) ? d.fee_gbp : null
      const note = str(d.note)
      const feeText = fee !== null ? `Operational fee: £${fee.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : null
      return [feeText, note].filter(Boolean).join('. ') || null
    }
    case 'credit_issued': {
      const credit = typeof d.credit_gbp === 'number' && Number.isFinite(d.credit_gbp) ? d.credit_gbp : null
      const reason = str(d.reason)
      const creditText = credit !== null ? `Credit: £${credit.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : null
      return [creditText, reason].filter(Boolean).join('. ') || null
    }
    case 'sar_exported': {
      const fmt = str(d.format)
      return fmt ? `Format: ${fmt.toUpperCase()}` : 'UK GDPR Art. 15 export'
    }
    default:
      return null
  }
}

export function buildTimeline(claims: LeadClaimRow[], events: LeadEventRow[]): TimelineEntry[] {
  const entries: TimelineEntry[] = []

  for (const e of events) {
    entries.push({
      at: e.created_at,
      source: 'event',
      label: LEAD_EVENT_LABELS[e.type] ?? e.type,
      actor: e.actor,
      firmName: e.firm_name,
      detail: eventDetail(e),
      sourceId: e.id,
    })
  }

  for (const c of claims) {
    const firm = claimFirmLabel(c)
    const statusLabel = CLAIM_STATUS_LABELS[c.status] ?? c.status
    const acceptedAtCreation = c.claimed_at !== null && c.claimed_at === c.locked_at

    entries.push({
      at: c.locked_at,
      source: 'claim',
      label:
        acceptedAtCreation && isManualClaim(c)
          ? `Accepted by ${firm} (recorded)`
          : `Hold or offer for ${firm} started`,
      actor: CLAIM_ACTOR,
      firmName: firm,
      detail: `Current status: ${statusLabel}`,
      sourceId: c.id,
    })

    if (c.claimed_at && c.claimed_at !== c.locked_at) {
      entries.push({
        at: c.claimed_at,
        source: 'claim',
        label: `Accepted by ${firm}`,
        actor: CLAIM_ACTOR,
        firmName: firm,
        detail: `Current status: ${statusLabel}`,
        sourceId: c.id,
      })
    }

    if (c.status === 'expired') {
      entries.push({
        at: c.expires_at,
        source: 'claim',
        label: 'Hold ended, no reply',
        actor: CLAIM_ACTOR,
        firmName: firm,
        detail: null,
        sourceId: c.id,
      })
    }
  }

  return entries.sort((a, b) => {
    const diff = Date.parse(a.at) - Date.parse(b.at)
    if (diff !== 0) return diff
    if (a.sourceId !== b.sourceId) return a.sourceId < b.sourceId ? -1 : 1
    return a.label < b.label ? -1 : a.label > b.label ? 1 : 0
  })
}
