/**
 * Plain-text case summary with the employee's identity withheld, for pasting into an email to a firm
 * before it accepts. Matches the consent wording: figures, age, postcode area, type of issue, employer
 * name if given. Never the name, email, phone or full postcode.
 *
 * Fails closed: if the finished text still contains any identity value, no summary is returned.
 */
import {
  ESTIMATED_DEADLINE_HOURS,
  ESTIMATED_DEADLINE_NOTE,
  SIGNING_DEADLINE_ANSWERS,
  SIGNING_DEADLINE_ANSWER_LABELS,
  type LeadRow,
  type SigningDeadlineAnswer,
} from '@/lib/crm/crm-types'
import { outwardCodeOnly, previewLeaksIdentity } from './dossier-preview'

export type WithheldSummaryResult = { ok: true; text: string } | { ok: false; reason: string }

const LEAK_REASON = 'The summary could not be built without client details. Write it by hand.'

function gbp(n: number | null | undefined): string | null {
  if (typeof n !== 'number' || !Number.isFinite(n)) return null
  return `£${Math.round(n).toLocaleString('en-GB')}`
}

function clean(s: unknown): string {
  return String(s ?? '')
    .replace(/\u2014/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
}

function formatService(lead: LeadRow): string | null {
  const months = lead.months_service
  if (typeof months === 'number' && Number.isFinite(months) && months >= 0) {
    const y = Math.floor(months / 12)
    const m = Math.round(months % 12)
    const parts: string[] = []
    if (y) parts.push(`${y} year${y === 1 ? '' : 's'}`)
    if (m || !y) parts.push(`${m} month${m === 1 ? '' : 's'}`)
    return parts.join(' ')
  }
  const years = lead.years_service
  if (typeof years === 'number' && Number.isFinite(years) && years >= 0) return `${years} year${years === 1 ? '' : 's'}`
  return null
}

function formatLondonDate(d: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d)
}

function deadlineLine(lead: LeadRow): string | null {
  const bd = lead.benchmark_data
  const raw = bd?.conflict_check?.signing_deadline ?? bd?.signing_urgency
  if (typeof raw !== 'string' || !(SIGNING_DEADLINE_ANSWERS as readonly string[]).includes(raw)) return null
  const answer = raw as SigningDeadlineAnswer
  const label = SIGNING_DEADLINE_ANSWER_LABELS[answer]
  const hours = ESTIMATED_DEADLINE_HOURS[answer]
  const created = Date.parse(lead.created_at)
  if (hours === undefined || !Number.isFinite(created)) return `Signing deadline: ${label}`
  const estimated = new Date(created + hours * 3600 * 1000)
  return `Signing deadline: ${label} (${formatLondonDate(estimated)}, ${ESTIMATED_DEADLINE_NOTE})`
}

export function buildWithheldSummary(lead: LeadRow): WithheldSummaryResult {
  const lines: string[] = []
  lines.push('Case summary (client details withheld)')
  lines.push(`Reference: SC-${String(lead.id).slice(0, 8)}`)
  lines.push('')

  const area = outwardCodeOnly(lead.postcode)
  if (area) lines.push(`Area: ${area}`)
  if (typeof lead.age === 'number') lines.push(`Age: ${lead.age}`)
  const salary = gbp(lead.salary)
  if (salary) lines.push(`Salary: ${salary} a year`)
  const service = formatService(lead)
  if (service) lines.push(`Length of service: ${service}`)

  const offer = gbp(lead.offer_amount)
  lines.push(offer ? `Employer's offer: ${offer}` : 'Employer offer: none recorded')
  if (lead.verdict) lines.push(`Verdict: ${clean(lead.verdict)}`)
  const min = gbp(lead.minimum_estimate)
  if (min) lines.push(`Calculated minimum: ${min}`)
  const low = gbp(lead.typical_low)
  const high = gbp(lead.typical_high)
  if (low && high) lines.push(`Typical range: ${low} to ${high}`)

  const issues: string[] = []
  if (lead.reason) issues.push(clean(lead.reason))
  if (lead.discrimination_flag === true || lead.discrimination === true || lead.discrimination === 'yes') {
    issues.push('discrimination raised')
  }
  if (issues.length) lines.push(`Type of issue: ${issues.join(', ')}`)

  const employer = clean(lead.benchmark_data?.conflict_check?.employer_name)
  if (employer) lines.push(`Employer: ${employer}`)
  const deadline = deadlineLine(lead)
  if (deadline) lines.push(deadline)
  const draft = lead.benchmark_data?.conflict_check?.has_draft_agreement
  if (typeof draft === 'boolean') lines.push(`Draft agreement received: ${draft ? 'yes' : 'no'}`)

  const text = lines.join('\n')
  const leaks = previewLeaksIdentity(text, {
    firstName: lead.first_name,
    email: lead.email,
    phone: lead.phone,
    postcode: lead.postcode,
  })
  if (leaks) return { ok: false, reason: LEAK_REASON }
  return { ok: true, text }
}
