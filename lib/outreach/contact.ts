/**
 * Solicitor outreach, Phase 1: contact-address helpers. Pure.
 * - Normalises addresses and domains the same way the suppression table stores them (lower case, trimmed).
 * - Classifies an address as a generic team inbox or a named person. Named addresses are personal data
 *   under UK GDPR, so they need a legitimate interests assessment before use (docs/solicitor-outreach-plan.md).
 */

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const GENERIC_LOCAL_PARTS = new Set([
  'employment', 'employmentlaw', 'employment.law', 'employment-law', 'info', 'enquiries', 'enquiry',
  'hello', 'contact', 'office', 'reception', 'admin', 'mail', 'law', 'legal', 'team', 'newenquiries',
  'new.enquiries', 'clientservices', 'client.services',
])

export function normaliseEmail(raw: string | null | undefined): string | null {
  const v = (raw ?? '').trim().toLowerCase()
  return EMAIL_SHAPE.test(v) && v.length <= 320 ? v : null
}

export function domainOf(email: string | null | undefined): string | null {
  const e = normaliseEmail(email)
  return e ? e.slice(e.lastIndexOf('@') + 1) : null
}

export function contactType(email: string | null | undefined): 'generic' | 'named' | null {
  const e = normaliseEmail(email)
  if (!e) return null
  const local = e.slice(0, e.lastIndexOf('@'))
  if (GENERIC_LOCAL_PARTS.has(local) || local.includes('employment')) return 'generic'
  return 'named'
}

/** True when the exact address, or its whole domain, is on the suppression list. */
export function isSuppressed(
  email: string | null | undefined,
  list: { emails: ReadonlySet<string>; domains: ReadonlySet<string> }
): boolean {
  const e = normaliseEmail(email)
  if (!e) return false
  const d = e.slice(e.lastIndexOf('@') + 1)
  return list.emails.has(e) || list.domains.has(d)
}
