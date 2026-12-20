/**
 * Dossier preview (client details withheld) for panel firms that have not yet accepted a matter.
 * This is NOT anonymous data: employer name, age, salary and postcode area together can identify
 * the employee, so it is still personal data under UK GDPR. It only withholds direct identifiers.
 *
 * Rule: a firm sees the employee's name, email, phone and full postcode only after it
 * accepts the matter (lead_claims status 'claimed', 'dispatched_pms' or 'contacted').
 * Before that it sees the case figures, the issues found and the employer name, which it
 * needs for an SRA conflict check before accepting.
 *
 * Two layers, so a gap in one is caught by the other:
 *  1. The route builds the preview dossier without name, email or phone (they never enter it).
 *  2. redactDossierForPreview() blanks every known identity field, removes verbatim quotes
 *     from the agreement and the Clio export, then masks any remaining copy of the
 *     employee's name, email or phone found anywhere in the dossier text.
 */
import type { SolicitorPreFlightDossier } from '@/lib/agentic-engine/types'

/** Statuses at which a firm has accepted the matter and may see contact details. */
export const ACCEPTED_CLAIM_STATUSES = new Set(['claimed', 'dispatched_pms', 'contacted'])
/** Open statuses at which a firm may see the client-details-withheld preview. */
export const PREVIEW_CLAIM_STATUSES = new Set(['locked', 'offered'])

export const WITHHELD_TEXT = 'Shared once you accept'
const MASK = '[withheld]'

export interface EmployeeIdentity {
  firstName?: string | null
  lastName?: string | null
  email?: string | null
  phone?: string | null
  postcode?: string | null
}

/** "BS8 1TH" -> "BS8". Returns '' when there is no usable postcode. */
export function outwardCodeOnly(postcode?: string | null): string {
  const trimmed = String(postcode || '').trim().toUpperCase()
  if (!trimmed) return ''
  const parts = trimmed.split(/\s+/)
  if (parts.length > 1) return parts[0]
  // No space: the inward code is always the last 3 characters of a full UK postcode.
  return trimmed.length > 4 ? trimmed.slice(0, -3) : trimmed
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Builds the patterns for identity values that must never appear in a preview. */
function identityPatterns(identity: EmployeeIdentity): RegExp[] {
  const patterns: RegExp[] = []
  const first = String(identity.firstName || '').trim()
  const last = String(identity.lastName || '').trim()
  const email = String(identity.email || '').trim()
  const phoneDigits = String(identity.phone || '').replace(/\D/g, '')
  const postcode = String(identity.postcode || '').trim()

  if (email) patterns.push(new RegExp(escapeRegExp(email), 'gi'))
  if (first && last) patterns.push(new RegExp(`\\b${escapeRegExp(first)}\\s+${escapeRegExp(last)}\\b`, 'gi'))
  // Single names and multi-word name tokens: case-sensitive and at least 3 letters,
  // so ordinary words ("will", "may") are not masked.
  const nameTokens = new Set<string>()
  for (const raw of [last, first]) {
    if (raw.length >= 3) nameTokens.add(raw)
    for (const part of raw.split(/\s+/)) {
      if (part.length >= 3) nameTokens.add(part)
    }
  }
  for (const name of nameTokens) {
    patterns.push(new RegExp(`\\b${escapeRegExp(name)}\\b`, 'g'))
  }
  if (phoneDigits.length >= 7) {
    // Match the number with any spacing or punctuation between digits, and with +44 in place of the leading 0.
    const national = phoneDigits.startsWith('44') ? phoneDigits.slice(2) : phoneDigits.replace(/^0/, '')
    const sep = '[\\s().-]*'
    const body = national.split('').join(sep)
    patterns.push(new RegExp(`(?:\\+?44${sep}(?:\\(0\\))?${sep}|0${sep})?${body}`, 'g'))
  }
  if (postcode) {
    const compact = postcode.replace(/\s+/g, '')
    if (compact.length >= 5) {
      const inward = compact.slice(-3)
      const outward = compact.slice(0, -3)
      patterns.push(new RegExp(`\\b${escapeRegExp(outward)}\\s*${escapeRegExp(inward)}\\b`, 'gi'))
    }
  }
  return patterns
}

function maskValue(value: unknown, patterns: RegExp[]): unknown {
  if (typeof value === 'string') {
    let out = value
    for (const re of patterns) out = out.replace(re, MASK)
    return out
  }
  if (Array.isArray(value)) return value.map((item) => maskValue(item, patterns))
  if (value && typeof value === 'object') {
    const result: Record<string, unknown> = {}
    for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
      result[key] = maskValue(inner, patterns)
    }
    return result
  }
  return value
}

/** Returns a client-details-withheld copy of the dossier. The input is not modified. */
export function redactDossierForPreview(
  dossier: SolicitorPreFlightDossier,
  identity: EmployeeIdentity
): SolicitorPreFlightDossier {
  const copy: SolicitorPreFlightDossier = JSON.parse(JSON.stringify(dossier))
  const area = outwardCodeOnly(identity.postcode || copy.matterSummary?.clientContact?.postcode)

  copy.matterSummary.clientName = WITHHELD_TEXT
  copy.matterSummary.clientContact = { email: '', phone: '', postcode: area }

  // The Clio export is built for intake after acceptance and holds full contact details.
  copy.crmPayload = {
    leadSource: copy.crmPayload?.leadSource || 'SettlementCheck',
    matterTitle: 'Matter summary (client details withheld)',
    clioMatterPayload: {},
  }

  if (copy.territorialRouting) {
    copy.territorialRouting.postcode = area
    copy.territorialRouting.normalizedPostcode = area
    delete copy.territorialRouting.claimToken
    delete copy.territorialRouting.claimUrl
    delete copy.territorialRouting.matchedFirmEmail
  }

  // Verbatim text from the agreement can name the employee. Keep the findings, drop the quotes.
  if (copy.threatAssessment) {
    delete copy.threatAssessment.captiveClauseExcerpt
    delete copy.threatAssessment.counterNoticeDraft
  }
  if (copy.contractAudit?.redFlags) {
    copy.contractAudit.redFlags = copy.contractAudit.redFlags.map((flag) => {
      const { clauseSnippet: _omitted, ...rest } = flag
      return rest
    })
  }

  // Last layer: mask any remaining copy of the employee's identity anywhere in the text.
  const patterns = identityPatterns(identity)
  const masked = maskValue(copy, patterns) as SolicitorPreFlightDossier
  // Restore the deliberate placeholders and area code, which the mask must not touch.
  masked.matterSummary.clientName = WITHHELD_TEXT
  masked.matterSummary.clientContact = { email: '', phone: '', postcode: area }
  return masked
}

/** True if any identity value still appears in the serialised dossier. Used by tests and the route. */
export function previewLeaksIdentity(dossier: unknown, identity: EmployeeIdentity): boolean {
  const text = JSON.stringify(dossier)
  return identityPatterns(identity).some((re) => {
    re.lastIndex = 0
    return re.test(text)
  })
}
