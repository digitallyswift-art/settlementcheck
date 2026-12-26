/**
 * UK GDPR Art. 15 Subject Access Request (SAR) JSON bundle builder and Art. 15(4) third-party redaction.
 * Pure TypeScript: no database, no network.
 *
 * Security invariants:
 * - Never includes `claim_token` from `lead_claims` or `code` from `otp_codes`.
 * - Redacts third-party solicitor email addresses from `lead_claims.notes`, `lead_events.details`,
 *   and `lead_events.actor` per UK GDPR Art. 15(4) / DPA 2018 Sch. 2 para. 16.
 */
import type { LeadClaimRow, LeadEventRow, LeadRow } from '@/lib/crm/crm-types'

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi
const CLAIMED_BY_EMAIL_RE = /Claimed by\s+[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi

/**
 * Redacts third-party email addresses from free-text fields.
 * Specifically rewrites `Claimed by <solicitorEmail>` to `Claimed by firm`,
 * and replaces any remaining third-party email addresses with `[redacted third-party email]`.
 */
export function redactThirdPartyText(text: string | null | undefined, subjectEmail?: string | null): string | null {
  if (text === null || text === undefined) return null
  const normalizedSubject = subjectEmail ? subjectEmail.trim().toLowerCase() : null

  let out = text.replace(CLAIMED_BY_EMAIL_RE, 'Claimed by firm')
  out = out.replace(EMAIL_RE, (match) => {
    if (normalizedSubject && match.trim().toLowerCase() === normalizedSubject) {
      return match
    }
    return '[redacted third-party email]'
  })
  return out
}

function redactUnknownValue(value: unknown, subjectEmail?: string | null): unknown {
  if (typeof value === 'string') return redactThirdPartyText(value, subjectEmail)
  if (Array.isArray(value)) return value.map((item) => redactUnknownValue(item, subjectEmail))
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k === 'claim_token' || k === 'code') continue
      out[k] = redactUnknownValue(v, subjectEmail)
    }
    return out
  }
  return value
}

function redactActor(actor: string, subjectEmail?: string | null): string {
  if (!actor) return 'system'
  if (actor === 'system' || actor.startsWith('firm:')) return actor
  if (EMAIL_RE.test(actor)) {
    EMAIL_RE.lastIndex = 0
    const normalizedSubject = subjectEmail ? subjectEmail.trim().toLowerCase() : null
    if (normalizedSubject && actor.trim().toLowerCase() === normalizedSubject) return actor
    return 'admin'
  }
  return actor
}

export interface SarEmailCaptureRow {
  id: string
  created_at: string
  email: string
  salary?: number | null
  years_service?: number | null
  months_service?: number | null
  age?: number | null
  offer_amount?: number | null
  reason?: string | null
  discrimination?: string | boolean | null
  contractual_notice?: number | null
  verdict?: string | null
  minimum?: number | null
  typical_low?: number | null
  typical_high?: number | null
  estimated_net?: number | null
  jurisdiction?: string | null
}

export interface SarOtpCodeRow {
  id: string
  email: string
  form_type?: string | null
  expires_at?: string | null
  attempts?: number | null
  used?: boolean | null
  created_at: string
  /** Never exported even if passed in by mistake. */
  code?: unknown
}

export interface SarWaitlistRow {
  id: string
  email: string
  verified_at?: string | null
  created_at: string
}

export interface BuildSarExportArgs {
  lead: LeadRow
  claims: (LeadClaimRow & { claim_token?: unknown })[]
  events: LeadEventRow[]
  emailCaptures: SarEmailCaptureRow[]
  otpCodes: SarOtpCodeRow[]
  employeeWaitlist: SarWaitlistRow[]
  firmsWithDetails: string[]
  firmsWithSummary: string[]
  partnerFirm: { reference: string; firmName: string | null } | null
  exportedAt: Date
}

export interface SarExportBundle {
  schemaVersion: 'uk-gdpr-art15-v1'
  exportedAt: string
  subjectReference: string
  supplementaryInformation: {
    purposesOfProcessing: string
    categoriesOfPersonalData: string[]
    retentionPeriod: string
    rightsAndComplaint: string
    dataSource: string
    internationalTransfers: string
    independentControllersNote: string
  }
  recipients: {
    firmsWithDetails: string[]
    firmsWithSummary: string[]
    partnerFirm: { reference: string; firmName: string | null } | null
    subProcessors: string[]
  }
  lead: LeadRow
  claims: Array<{
    id: string
    dossier_id: string
    lead_id: string | null
    panel_firm_id: string | null
    firm_name: string | null
    status: string
    locked_at: string
    expires_at: string
    claimed_at: string | null
    notes: string | null
    created_at: string
  }>
  events: Array<{
    id: string
    lead_id: string
    type: string
    firm_name: string | null
    actor: string
    details: Record<string, unknown>
    created_at: string
  }>
  emailCaptures: SarEmailCaptureRow[]
  otpCodes: Array<{
    id: string
    email: string
    form_type: string | null
    expires_at: string | null
    attempts: number | null
    used: boolean | null
    created_at: string
  }>
  employeeWaitlist: SarWaitlistRow[]
}

export function leadReferenceCode(leadId: string): string {
  const shortId = leadId.replace(/-/g, '').slice(0, 8).toUpperCase()
  return shortId ? `SC-${shortId}` : 'SC-UNKNOWN'
}

export function buildSarExportBundle(args: BuildSarExportArgs): SarExportBundle {
  const {
    lead,
    claims,
    events,
    emailCaptures,
    otpCodes,
    employeeWaitlist,
    firmsWithDetails,
    firmsWithSummary,
    partnerFirm,
    exportedAt,
  } = args

  const subjectEmail = lead.email

  return {
    schemaVersion: 'uk-gdpr-art15-v1',
    exportedAt: exportedAt.toISOString(),
    subjectReference: leadReferenceCode(lead.id),
    supplementaryInformation: {
      purposesOfProcessing:
        'Calculating illustrative UK settlement agreement figures and introducing you, at your request, to an SRA-regulated employment solicitor.',
      categoriesOfPersonalData: [
        'Contact details (first name, email address, phone number, postcode)',
        'Employment and settlement figures (salary, service length, age, offer amount, statutory estimates)',
        'Special category indicators where provided (reason for leaving, discrimination indicator)',
        'Consent, verification, and firm introduction records',
      ],
      retentionPeriod: 'Up to 3 months from the date of enquiry unless you request earlier erasure. A short record without your name, contact details, or figures is kept for 6 years (Privacy Policy section 6).',
      rightsAndComplaint:
        'You have the right to rectification, erasure, restriction of processing, objection, and to lodge a complaint with the Information Commissioner\'s Office at https://ico.org.uk.',
      dataSource: partnerFirm
        ? `Submitted via partner firm referral widget (${partnerFirm.firmName ?? partnerFirm.reference}).`
        : 'Provided directly by you on settlementcheck.co.uk.',
      internationalTransfers:
        'Sub-processor transfers outside the UK rely on the UK-US Data Bridge or UK International Data Transfer Agreement (Privacy Policy section 9).',
      independentControllersNote:
        'Any SRA-regulated solicitor firm that received your summary or contact details acts as an independent data controller and may be contacted directly regarding data it holds.',
    },
    recipients: {
      firmsWithDetails,
      firmsWithSummary,
      partnerFirm,
      subProcessors: ['Supabase (database hosting)', 'Vercel (application hosting)', 'Resend (transactional email)'],
    },
    lead,
    claims: claims.map((c) => ({
      id: c.id,
      dossier_id: c.dossier_id,
      lead_id: c.lead_id,
      panel_firm_id: c.panel_firm_id,
      firm_name: c.panel_firm_name,
      status: c.status,
      locked_at: c.locked_at,
      expires_at: c.expires_at,
      claimed_at: c.claimed_at,
      notes: redactThirdPartyText(c.notes, subjectEmail),
      created_at: c.created_at,
    })),
    events: events.map((e) => ({
      id: e.id,
      lead_id: e.lead_id,
      type: e.type,
      firm_name: e.firm_name,
      actor: redactActor(e.actor, subjectEmail),
      details: (redactUnknownValue(e.details ?? {}, subjectEmail) as Record<string, unknown>) ?? {},
      created_at: e.created_at,
    })),
    emailCaptures,
    otpCodes: otpCodes.map((o) => ({
      id: o.id,
      email: o.email,
      form_type: o.form_type ?? null,
      expires_at: o.expires_at ?? null,
      attempts: o.attempts ?? null,
      used: o.used ?? null,
      created_at: o.created_at,
    })),
    employeeWaitlist,
  }
}
