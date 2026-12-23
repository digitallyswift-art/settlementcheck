/**
 * Rules for the cockpit lead actions. Pure: no database, no clock except the `now` passed in.
 * The route loads the lead, runs parseLeadActionRequest, then one check function, then writes.
 * Messages are plain English and shown to the admin word for word; evals compare them through REFUSALS.
 *
 * Owner decision (20 Dec 2026): one-firm consent refuses a different firm for BOTH summary_sent and
 * firm_accepted. The npm lead:handoff script stays warning-only and is the fallback once the employee
 * has agreed to another firm.
 */
import { formatHoldEnd } from './claim-hold'
import { consentAllowsMultipleFirms } from './consent-version'
import {
  ACCEPTED_STATUS_LIST,
  CLOSED_REASONS,
  CRM_TEXT_LIMITS,
  EXPORTABLE_FIELDS,
  LEAD_ACTION_NAMES,
  MANUAL_HANDOFF_NOTE_PREFIX,
  MANUAL_SUMMARY_NOTE_PREFIX,
  OPEN_CLAIM_STATUSES,
  type ClosedReason,
  type ExportableField,
  type LeadActionRequest,
  type LeadClaimRow,
  type LeadEventSummary,
  type LeadRow,
} from '@/lib/crm/crm-types'
import { sameFirm, type FirmRef } from '@/lib/crm/firm-name'

export type GuardResult = { ok: true } | { ok: false; status: 400 | 404 | 409; message: string }

export interface GuardContext {
  lead: LeadRow
  claims: LeadClaimRow[]
  events: Pick<LeadEventSummary, 'type' | 'firm_name' | 'panel_firm_id' | 'created_at'>[]
  now: Date
  partnerFirm: { panelFirmId: string | null; firmName: string | null } | null
}

export const REFUSALS = {
  NOT_READY: 'This lead has no consent recorded, or its email address is not verified. Do not pass it to a firm.',
  CLOSED: 'This lead is closed. Reopen it before recording firm activity.',
  DAY5_SENT: (at: string) =>
    `This lead was sent the "no solicitor found" email on ${at}. Contact the employee before introducing them to a firm.`,
  ALREADY_ACCEPTED: (firm: string) => `This lead is already recorded as accepted by ${firm}. Nothing to do.`,
  FIRM_NAME_REQUIRED: 'Enter the firm name.',
  FIRM_NAME_TOO_LONG: 'Keep the firm name under 200 characters.',
  SRA_NUMBER_TOO_LONG: 'Keep the SRA number under 30 characters.',
  PARTNER_UNKNOWN: (ref: string) =>
    `This lead was referred by a partner firm (reference ${ref}) that could not be found. Check the referral before recording a firm.`,
  PARTNER_ONLY: (name: string) => `This lead was referred by ${name}. Only that firm can be recorded for it.`,
  ONE_FIRM: (firm: string) =>
    `This person agreed to one firm only, and ${firm} is already recorded. Ask the employee before trying another firm.`,
  OPEN_HOLD_SAME_FIRM: (firm: string, end: string) => `${firm} already has an open hold until ${end}.`,
  CLAIM_NOT_FOUND: 'That firm record was not found on this lead. Reload the page.',
  CLAIM_NOT_OPEN: "That firm's hold is no longer open. Reload the page.",
  REASON_REQUIRED: 'Give the reason the firm declined.',
  NOT_ACCEPTED_ROW: 'Contact can only be confirmed for a firm that has accepted.',
  ALREADY_CONTACTED: 'Contact is already confirmed for this firm.',
  ALREADY_INSTRUCTED: 'This lead is already marked as instructed.',
  ALREADY_COMPLETED: 'This lead is already marked as completed.',
  FEE_INVALID: 'Enter a valid non-negative fee amount in GBP.',
  CREDIT_INVALID: 'Enter a valid credit amount greater than £0 in GBP.',
  CREDIT_REASON_REQUIRED: 'Give the reason for issuing the credit.',
  CLOSE_REASON_INVALID: 'Choose a reason for closing.',
  CLOSE_NOTE_REQUIRED: 'Add a note when the reason is Other.',
  ERASE_NO_NOTE: 'Do not add a note when closing as erased. The erasure record must stay minimal.',
  ALREADY_CLOSED: 'This lead is already closed.',
  CLOSE_OPEN_HOLD: (firm: string) => `${firm} still has an open hold. Record that it declined before closing the lead.`,
  NOT_CLOSED: 'This lead is not closed.',
  REOPEN_DAY5: 'This lead was closed by the "no solicitor found" email, so it cannot be reopened here.',
  REOPEN_ERASED: 'An erased lead cannot be reopened.',
  REOPEN_CONSENT_WITHDRAWN: 'A lead closed for consent withdrawal cannot be reopened. The employee must submit fresh consent.',
  LOCKED_AFTER_ERASED: 'This lead has been erased. No further notes, actions or exports are allowed.',
  LOCKED_AFTER_WITHDRAWN: 'Consent was withdrawn for this lead. Do not set next actions or copy contact details.',
  NOTE_REQUIRED: 'Write a note first.',
  NOTE_TOO_LONG: (limit: number) => `Keep the note under ${limit} characters.`,
  REASON_TOO_LONG: (limit: number) => `Keep the reason under ${limit} characters.`,
  NEXT_ACTION_TOO_LONG: 'Keep the next action under 200 characters.',
  DUE_INVALID: 'Enter the due date as a date.',
  DUE_WITHOUT_TEXT: 'Describe the next action before setting a due date.',
  EXPORT_FIELDS: 'Choose which details to copy.',
  UNKNOWN_ACTION: 'Choose an action.',
  BAD_BODY: 'The request could not be read. Reload the page and try again.',
  CLAIM_ID_INVALID: 'That firm record is not valid. Reload the page.',
  PANEL_FIRM_INVALID: 'That panel firm is not valid. Reload the page.',
  STATE_CHANGED: 'This lead changed while you were working on it. Reload the page and try again.',
} as const

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function isValidDateKey(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d, 12))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

function fail(status: 400 | 404 | 409, message: string): GuardResult {
  return { ok: false, status, message }
}

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------
type ParseResult = { ok: true; request: LeadActionRequest } | { ok: false; message: string }

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

export function parseLeadActionRequest(body: unknown): ParseResult {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return { ok: false, message: REFUSALS.BAD_BODY }
  const b = body as Record<string, unknown>
  const action = b.action
  if (typeof action !== 'string' || !(LEAD_ACTION_NAMES as readonly string[]).includes(action)) {
    return { ok: false, message: REFUSALS.UNKNOWN_ACTION }
  }

  switch (action) {
    case 'summary_sent': {
      const firmName = str(b.firmName)
      if (!firmName) return { ok: false, message: REFUSALS.FIRM_NAME_REQUIRED }
      if (firmName.length > CRM_TEXT_LIMITS.firmName) return { ok: false, message: REFUSALS.FIRM_NAME_TOO_LONG }
      const sraNumber = str(b.sraNumber) || null
      if (sraNumber && sraNumber.length > CRM_TEXT_LIMITS.sraNumber) return { ok: false, message: REFUSALS.SRA_NUMBER_TOO_LONG }
      const rawId = b.panelFirmId
      if (rawId === undefined || rawId === null || rawId === '') {
        return { ok: true, request: { action, firmName, panelFirmId: null, sraNumber } }
      }
      if (typeof rawId !== 'string' || !UUID_RE.test(rawId.trim())) return { ok: false, message: REFUSALS.PANEL_FIRM_INVALID }
      return { ok: true, request: { action, firmName, panelFirmId: rawId.trim(), sraNumber } }
    }
    case 'firm_accepted': {
      const firmName = str(b.firmName)
      if (!firmName) return { ok: false, message: REFUSALS.FIRM_NAME_REQUIRED }
      if (firmName.length > CRM_TEXT_LIMITS.firmName) return { ok: false, message: REFUSALS.FIRM_NAME_TOO_LONG }
      const sraNumber = str(b.sraNumber) || null
      if (sraNumber && sraNumber.length > CRM_TEXT_LIMITS.sraNumber) return { ok: false, message: REFUSALS.SRA_NUMBER_TOO_LONG }
      return { ok: true, request: { action, firmName, sraNumber } }
    }
    case 'firm_declined': {
      const claimId = str(b.claimId)
      if (!UUID_RE.test(claimId)) return { ok: false, message: REFUSALS.CLAIM_ID_INVALID }
      const reason = str(b.reason)
      if (!reason) return { ok: false, message: REFUSALS.REASON_REQUIRED }
      if (reason.length > CRM_TEXT_LIMITS.reason) return { ok: false, message: REFUSALS.REASON_TOO_LONG(CRM_TEXT_LIMITS.reason) }
      return { ok: true, request: { action, claimId, reason } }
    }
    case 'firm_contacted': {
      const claimId = str(b.claimId)
      if (!UUID_RE.test(claimId)) return { ok: false, message: REFUSALS.CLAIM_ID_INVALID }
      return { ok: true, request: { action, claimId } }
    }
    case 'firm_instructed': {
      const claimId = str(b.claimId)
      if (!UUID_RE.test(claimId)) return { ok: false, message: REFUSALS.CLAIM_ID_INVALID }
      return { ok: true, request: { action, claimId } }
    }
    case 'firm_completed': {
      const claimId = str(b.claimId)
      if (!UUID_RE.test(claimId)) return { ok: false, message: REFUSALS.CLAIM_ID_INVALID }
      let feeGbp: number | null = null
      if (b.feeGbp !== undefined && b.feeGbp !== null && b.feeGbp !== '') {
        const n = typeof b.feeGbp === 'number' ? b.feeGbp : Number(b.feeGbp)
        if (!Number.isFinite(n) || n < 0 || n > 500_000) return { ok: false, message: REFUSALS.FEE_INVALID }
        feeGbp = Math.round(n * 100) / 100
      }
      return { ok: true, request: { action, claimId, feeGbp } }
    }
    case 'close': {
      const reason = b.reason
      if (typeof reason !== 'string' || !(CLOSED_REASONS as readonly string[]).includes(reason)) {
        return { ok: false, message: REFUSALS.CLOSE_REASON_INVALID }
      }
      const note = str(b.note)
      if (note.length > CRM_TEXT_LIMITS.note) return { ok: false, message: REFUSALS.NOTE_TOO_LONG(CRM_TEXT_LIMITS.note) }
      if (reason === 'other' && !note) return { ok: false, message: REFUSALS.CLOSE_NOTE_REQUIRED }
      if (reason === 'erased' && note) return { ok: false, message: REFUSALS.ERASE_NO_NOTE }
      return { ok: true, request: note ? { action, reason: reason as ClosedReason, note } : { action, reason: reason as ClosedReason } }
    }
    case 'reopen':
      return { ok: true, request: { action } }
    case 'note': {
      const note = str(b.note)
      if (!note) return { ok: false, message: REFUSALS.NOTE_REQUIRED }
      if (note.length > CRM_TEXT_LIMITS.note) return { ok: false, message: REFUSALS.NOTE_TOO_LONG(CRM_TEXT_LIMITS.note) }
      return { ok: true, request: { action, note } }
    }
    case 'set_next_action': {
      const text = str(b.text)
      if (text.length > CRM_TEXT_LIMITS.nextAction) return { ok: false, message: REFUSALS.NEXT_ACTION_TOO_LONG }
      const rawDue = b.due
      let due: string | null = null
      if (rawDue !== undefined && rawDue !== null && rawDue !== '') {
        if (!isValidDateKey(rawDue)) return { ok: false, message: REFUSALS.DUE_INVALID }
        due = rawDue
      }
      if (due && !text) return { ok: false, message: REFUSALS.DUE_WITHOUT_TEXT }
      return { ok: true, request: { action, text, due } }
    }
    case 'details_exported': {
      const raw = b.fields
      if (!Array.isArray(raw) || raw.length === 0) return { ok: false, message: REFUSALS.EXPORT_FIELDS }
      const fields: ExportableField[] = []
      for (const f of raw) {
        if (typeof f !== 'string' || !(EXPORTABLE_FIELDS as readonly string[]).includes(f)) {
          return { ok: false, message: REFUSALS.EXPORT_FIELDS }
        }
        if (!fields.includes(f as ExportableField)) fields.push(f as ExportableField)
      }
      return { ok: true, request: { action, fields } }
    }
    case 'fee_recorded': {
      const raw = b.feeGbp
      if (raw === undefined || raw === null || raw === '') {
        return { ok: false, message: REFUSALS.FEE_INVALID }
      }
      const n = typeof raw === 'number' ? raw : Number(raw)
      if (!Number.isFinite(n) || n < 0 || n > 500_000) {
        return { ok: false, message: REFUSALS.FEE_INVALID }
      }
      const feeGbp = Math.round(n * 100) / 100
      const note = str(b.note)
      if (note.length > CRM_TEXT_LIMITS.reason) {
        return { ok: false, message: REFUSALS.REASON_TOO_LONG(CRM_TEXT_LIMITS.reason) }
      }
      return { ok: true, request: note ? { action, feeGbp, note } : { action, feeGbp } }
    }
    case 'credit_issued': {
      const raw = b.creditGbp
      if (raw === undefined || raw === null || raw === '') {
        return { ok: false, message: REFUSALS.CREDIT_INVALID }
      }
      const n = typeof raw === 'number' ? raw : Number(raw)
      if (!Number.isFinite(n) || n <= 0 || n > 500_000) {
        return { ok: false, message: REFUSALS.CREDIT_INVALID }
      }
      const creditGbp = Math.round(n * 100) / 100
      const reason = str(b.reason)
      if (!reason) return { ok: false, message: REFUSALS.CREDIT_REASON_REQUIRED }
      if (reason.length > CRM_TEXT_LIMITS.reason) {
        return { ok: false, message: REFUSALS.REASON_TOO_LONG(CRM_TEXT_LIMITS.reason) }
      }
      return { ok: true, request: { action, creditGbp, reason } }
    }
    default:
      return { ok: false, message: REFUSALS.UNKNOWN_ACTION }
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function claimFirmName(claim: LeadClaimRow): string | null {
  if (claim.panel_firm_name) return claim.panel_firm_name
  const notes = claim.notes || ''
  for (const prefix of [MANUAL_SUMMARY_NOTE_PREFIX, MANUAL_HANDOFF_NOTE_PREFIX]) {
    if (notes.startsWith(prefix)) {
      const name = notes.slice(prefix.length).trim()
      return name || null
    }
  }
  return null
}

function firmLabel(ref: FirmRef): string {
  return ref.firmName || 'a firm'
}

/** Firms recorded on a lead: every claim row whatever its status, plus firm events. */
export function recordedFirms(
  claims: LeadClaimRow[],
  events: Pick<LeadEventSummary, 'type' | 'firm_name' | 'panel_firm_id'>[]
): FirmRef[] {
  const out: FirmRef[] = []
  for (const c of claims) out.push({ firmName: claimFirmName(c), panelFirmId: c.panel_firm_id })
  const firmEvents = new Set([
    'summary_sent',
    'firm_accepted',
    'firm_declined',
    'firm_conflict_cleared',
    'firm_contacted',
    'firm_instructed',
    'firm_completed',
  ])
  for (const e of events) {
    if (firmEvents.has(e.type)) out.push({ firmName: e.firm_name, panelFirmId: e.panel_firm_id })
  }
  return out
}

function isOneFirmConsent(lead: LeadRow): boolean {
  return !consentAllowsMultipleFirms(lead.benchmark_data?.consent_version)
}

function isOpenAndLive(claim: LeadClaimRow, now: Date): boolean {
  return (OPEN_CLAIM_STATUSES as readonly string[]).includes(claim.status) && Date.parse(claim.expires_at) > now.getTime()
}

function isDay5Sent(lead: LeadRow): boolean {
  return Boolean(lead.no_match_email_sent_at)
}

/** Checks shared by summary_sent and firm_accepted, in the documented order. */
function checkFirmRecording(
  ctx: GuardContext,
  firm: { firmName: string; panelFirmId: string | null },
  kind: 'summary_sent' | 'firm_accepted'
): GuardResult {
  const { lead, claims, events, now } = ctx
  if (lead.consent !== true || lead.email_verified !== true) return fail(409, REFUSALS.NOT_READY)
  if (lead.closed_at) return fail(409, REFUSALS.CLOSED)
  if (isDay5Sent(lead)) {
    return fail(409, REFUSALS.DAY5_SENT(formatHoldEnd(new Date(lead.no_match_email_sent_at as string))))
  }
  const accepted = claims.find((c) => (ACCEPTED_STATUS_LIST as readonly string[]).includes(c.status))
  if (accepted) return fail(409, REFUSALS.ALREADY_ACCEPTED(claimFirmName(accepted) || 'a firm'))

  const firmName = (firm.firmName || '').trim()
  if (!firmName) return fail(400, REFUSALS.FIRM_NAME_REQUIRED)
  if (firmName.length > CRM_TEXT_LIMITS.firmName) return fail(400, REFUSALS.FIRM_NAME_TOO_LONG)
  const newFirm: FirmRef = { firmName, panelFirmId: firm.panelFirmId }

  const partnerRef = (lead.partner_id || '').trim()
  if (partnerRef) {
    const partner = ctx.partnerFirm
    if (!partner || (!partner.firmName && !partner.panelFirmId)) return fail(409, REFUSALS.PARTNER_UNKNOWN(partnerRef))
    if (!sameFirm(newFirm, partner)) return fail(409, REFUSALS.PARTNER_ONLY(partner.firmName || 'the referring firm'))
  }

  if (isOneFirmConsent(lead)) {
    const other = recordedFirms(claims, events).find((r) => !sameFirm(newFirm, r))
    if (other) return fail(409, REFUSALS.ONE_FIRM(firmLabel(other)))
  }

  if (kind === 'summary_sent') {
    const open = claims.find((c) => isOpenAndLive(c, now) && sameFirm(newFirm, { firmName: claimFirmName(c), panelFirmId: c.panel_firm_id }))
    if (open) return fail(409, REFUSALS.OPEN_HOLD_SAME_FIRM(firmName, formatHoldEnd(new Date(open.expires_at))))
  }
  return { ok: true }
}

export function checkSummarySent(ctx: GuardContext, firm: { firmName: string; panelFirmId: string | null }): GuardResult {
  return checkFirmRecording(ctx, firm, 'summary_sent')
}

export function checkFirmAccepted(ctx: GuardContext, firm: { firmName: string; panelFirmId: string | null }): GuardResult {
  return checkFirmRecording(ctx, firm, 'firm_accepted')
}

export function checkFirmDeclined(ctx: GuardContext, claimId: string, reason: string): GuardResult {
  if (ctx.lead.closed_at) return fail(409, REFUSALS.CLOSED)
  const claim = ctx.claims.find((c) => c.id === claimId && c.lead_id === ctx.lead.id)
  if (!claim) return fail(404, REFUSALS.CLAIM_NOT_FOUND)
  // An overdue hold that the watchdog has not yet swept is still open, so it can be declined.
  if (!(OPEN_CLAIM_STATUSES as readonly string[]).includes(claim.status)) return fail(409, REFUSALS.CLAIM_NOT_OPEN)
  if (!String(reason || '').trim()) return fail(400, REFUSALS.REASON_REQUIRED)
  return { ok: true }
}

export function checkFirmContacted(ctx: GuardContext, claimId: string): GuardResult {
  if (ctx.lead.closed_at) return fail(409, REFUSALS.CLOSED)
  const claim = ctx.claims.find((c) => c.id === claimId && c.lead_id === ctx.lead.id)
  if (!claim) return fail(404, REFUSALS.CLAIM_NOT_FOUND)
  if (claim.status === 'contacted') return fail(409, REFUSALS.ALREADY_CONTACTED)
  if (claim.status !== 'claimed' && claim.status !== 'dispatched_pms') return fail(409, REFUSALS.NOT_ACCEPTED_ROW)
  return { ok: true }
}

export function checkFirmInstructed(ctx: GuardContext, claimId: string): GuardResult {
  if (ctx.lead.closed_at || ctx.lead.no_match_email_sent_at) return fail(409, REFUSALS.CLOSED)
  if (ctx.lead.outcome === 'completed') return fail(409, REFUSALS.ALREADY_COMPLETED)
  if (ctx.lead.outcome === 'instructed') return fail(409, REFUSALS.ALREADY_INSTRUCTED)
  const claim = ctx.claims.find((c) => c.id === claimId && c.lead_id === ctx.lead.id)
  if (!claim) return fail(404, REFUSALS.CLAIM_NOT_FOUND)
  if (!(ACCEPTED_STATUS_LIST as readonly string[]).includes(claim.status)) return fail(409, REFUSALS.NOT_ACCEPTED_ROW)
  return { ok: true }
}

export function checkFirmCompleted(ctx: GuardContext, claimId: string): GuardResult {
  if (ctx.lead.closed_at || ctx.lead.no_match_email_sent_at) return fail(409, REFUSALS.CLOSED)
  if (ctx.lead.outcome === 'completed') return fail(409, REFUSALS.ALREADY_COMPLETED)
  const claim = ctx.claims.find((c) => c.id === claimId && c.lead_id === ctx.lead.id)
  if (!claim) return fail(404, REFUSALS.CLAIM_NOT_FOUND)
  if (!(ACCEPTED_STATUS_LIST as readonly string[]).includes(claim.status)) return fail(409, REFUSALS.NOT_ACCEPTED_ROW)
  return { ok: true }
}

const BYPASS_OPEN_HOLD_REASONS = new Set<ClosedReason>([
  'consent_withdrawn',
  'erased',
  'employee_withdrew',
  'own_solicitor',
  'duplicate',
  'spam',
])

export function checkClose(ctx: GuardContext, reason: string, note?: string): GuardResult {
  if (!(CLOSED_REASONS as readonly string[]).includes(reason)) return fail(400, REFUSALS.CLOSE_REASON_INVALID)
  if (reason === 'other' && !String(note || '').trim()) return fail(400, REFUSALS.CLOSE_NOTE_REQUIRED)
  if (reason === 'erased' && String(note || '').trim()) return fail(400, REFUSALS.ERASE_NO_NOTE)

  const currentReason = ctx.lead.closed_reason
  const isClosed = Boolean(ctx.lead.closed_at || ctx.lead.no_match_email_sent_at)
  if (isClosed) {
    // Allow transitioning an already-closed lead (e.g. day-5 email or employee_withdrew) to erased,
    // or to consent_withdrawn (unless already withdrawn or erased).
    const canTransition =
      (reason === 'erased' && currentReason !== 'erased') ||
      (reason === 'consent_withdrawn' && currentReason !== 'erased' && currentReason !== 'consent_withdrawn')
    if (!canTransition) return fail(409, REFUSALS.ALREADY_CLOSED)
  }

  if (!BYPASS_OPEN_HOLD_REASONS.has(reason as ClosedReason)) {
    const hold = ctx.claims.find((c) => isOpenAndLive(c, ctx.now))
    if (hold) return fail(409, REFUSALS.CLOSE_OPEN_HOLD(claimFirmName(hold) || 'A firm'))
  }
  return { ok: true }
}

export function checkReopen(ctx: GuardContext): GuardResult {
  const { lead } = ctx
  if (!lead.closed_at && !lead.no_match_email_sent_at) return fail(409, REFUSALS.NOT_CLOSED)
  if (lead.no_match_email_sent_at) return fail(409, REFUSALS.REOPEN_DAY5)
  if (lead.closed_reason === 'erased') return fail(409, REFUSALS.REOPEN_ERASED)
  if (lead.closed_reason === 'consent_withdrawn') return fail(409, REFUSALS.REOPEN_CONSENT_WITHDRAWN)
  return { ok: true }
}

export function checkNote(ctx: GuardContext): GuardResult {
  if (ctx.lead.closed_reason === 'erased') return fail(409, REFUSALS.LOCKED_AFTER_ERASED)
  return { ok: true }
}

export function checkSetNextAction(ctx: GuardContext): GuardResult {
  if (ctx.lead.closed_reason === 'erased') return fail(409, REFUSALS.LOCKED_AFTER_ERASED)
  if (ctx.lead.closed_reason === 'consent_withdrawn') return fail(409, REFUSALS.LOCKED_AFTER_WITHDRAWN)
  return { ok: true }
}

export function checkDetailsExported(ctx: GuardContext): GuardResult {
  if (ctx.lead.closed_reason === 'erased') return fail(409, REFUSALS.LOCKED_AFTER_ERASED)
  if (ctx.lead.closed_reason === 'consent_withdrawn') return fail(409, REFUSALS.LOCKED_AFTER_WITHDRAWN)
  return { ok: true }
}

export function checkFeeRecorded(ctx: GuardContext): GuardResult {
  if (ctx.lead.closed_reason === 'erased') return fail(409, REFUSALS.LOCKED_AFTER_ERASED)
  return { ok: true }
}

export function checkCreditIssued(ctx: GuardContext, reason: string): GuardResult {
  if (ctx.lead.closed_reason === 'erased') return fail(409, REFUSALS.LOCKED_AFTER_ERASED)
  if (!String(reason || '').trim()) return fail(400, REFUSALS.CREDIT_REASON_REQUIRED)
  return { ok: true }
}
