/**
 * Report-only 24-month lead retention evaluation.
 *
 * Pure module: no database calls, no network calls, no deletes or updates.
 * Output carries lead IDs and timestamps only (never names, emails, phones, or postcodes).
 *
 * Confirmed retention policy (report-only phase):
 * - The 24-month clock starts at the enquiry date (leads.created_at), evaluated in Europe/London.
 * - Leads still held by a firm (claim status in locked, offered, claimed, dispatched_pms, contacted)
 *   are flagged for review and not deleted.
 * - Minimal compliance records are kept for 6 years, pending legal confirmation.
 * - The deletion period for unverified leads (email_verified !== true) is still open, so they are
 *   reported separately with no action taken.
 */
import { escapeHtml } from '../security/html-sanitizer'
import { londonWallClockToUtc } from './london-time'

export const RETENTION_MONTHS = 24
export const MINIMAL_RECORD_YEARS_PENDING_LEGAL = 6

export const HELD_BY_FIRM_STATUSES = [
  'locked',
  'offered',
  'claimed',
  'dispatched_pms',
  'contacted',
] as const

const HELD_BY_FIRM_SET = new Set<string>(HELD_BY_FIRM_STATUSES)

const UK_TIME_ZONE = 'Europe/London'

const londonPartsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: UK_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

export interface RetentionLeadInput {
  id: string
  created_at: string
  closed_reason: string | null
  email_verified?: boolean | null
}

export interface RetentionClaimInput {
  lead_id: string | null
  status: string
}

export interface LeadRetentionEvaluation {
  id: string
  created_at: string
  isPast24Months: boolean
  heldByFirm: boolean
  isAlreadyClosed: boolean
  isUnverified: boolean
}

export interface LeadRetentionReport {
  mode: 'report_only'
  referenceDateIso: string
  cutoffIso: string
  policy: {
    clockStart: 'created_at'
    retentionMonths: number
    minimalRecordYearsPendingLegal: number
    unverifiedDeletionPeriod: 'open_report_only'
  }
  counts: {
    totalScanned: number
    due: number
    dueButHeldByFirm: number
    alreadyClosed: number
    unverified: number
    unverifiedPast24Months: number
  }
  groups: {
    due: string[]
    dueButHeldByFirm: string[]
    alreadyClosed: string[]
    unverified: string[]
  }
}

function pad(n: number, width = 2): string {
  return String(n).padStart(width, '0')
}

function daysInMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate()
}

function getLondonParts(date: Date): {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
} {
  const parts: Record<string, string> = {}
  for (const p of londonPartsFormatter.formatToParts(date)) {
    if (p.type !== 'literal') parts[p.type] = p.value
  }
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  }
}

/**
 * Subtracts whole calendar months from `referenceDate` in Europe/London wall-clock time.
 * If the resulting month has fewer days (for example 29 Feb minus 24 months -> 28 Feb),
 * the day is clamped to the last valid day of that month.
 */
export function subtractCalendarMonthsLondon(referenceDate: Date, months: number): Date {
  if (!Number.isInteger(months) || months < 0) {
    throw new Error('months must be a non-negative integer')
  }
  const p = getLondonParts(referenceDate)
  const totalMonths = p.year * 12 + (p.month - 1) - months
  const targetYear = Math.floor(totalMonths / 12)
  const targetMonth = (totalMonths % 12) + 1
  const targetDay = Math.min(p.day, daysInMonth(targetYear, targetMonth))
  const dateKey = `${pad(targetYear, 4)}-${pad(targetMonth)}-${pad(targetDay)}`

  const baseUtc = londonWallClockToUtc(dateKey, p.hour, p.minute)
  const ms = referenceDate.getUTCMilliseconds()
  return new Date(baseUtc.getTime() + p.second * 1000 + ms)
}

/**
 * Pure per-lead retention evaluation.
 * Returns only non-identifying fields: id, created_at, and boolean flags.
 */
export function evaluateLeadRetention(
  leads: readonly RetentionLeadInput[],
  claims: readonly RetentionClaimInput[],
  referenceDate: Date
): LeadRetentionEvaluation[] {
  const cutoffMs = subtractCalendarMonthsLondon(referenceDate, RETENTION_MONTHS).getTime()

  const heldLeadIds = new Set<string>()
  for (const claim of claims) {
    if (claim.lead_id && HELD_BY_FIRM_SET.has(claim.status)) {
      heldLeadIds.add(claim.lead_id)
    }
  }

  return leads.map((lead) => {
    const createdMs = Date.parse(lead.created_at)
    const isPast24Months = Number.isFinite(createdMs) && createdMs <= cutoffMs
    const heldByFirm = heldLeadIds.has(lead.id)
    const isAlreadyClosed = lead.closed_reason !== null && lead.closed_reason !== ''
    const isUnverified = lead.email_verified === false

    return {
      id: lead.id,
      created_at: lead.created_at,
      isPast24Months,
      heldByFirm,
      isAlreadyClosed,
      isUnverified,
    }
  })
}

/**
 * Builds the report-only JSON summary with zero personal data (lead IDs only).
 */
export function buildRetentionReport(
  leads: readonly RetentionLeadInput[],
  claims: readonly RetentionClaimInput[],
  referenceDate: Date
): LeadRetentionReport {
  const cutoff = subtractCalendarMonthsLondon(referenceDate, RETENTION_MONTHS)
  const evaluated = evaluateLeadRetention(leads, claims, referenceDate)

  const due: string[] = []
  const dueButHeldByFirm: string[] = []
  const alreadyClosed: string[] = []
  const unverified: string[] = []
  let unverifiedPast24Months = 0

  for (const item of evaluated) {
    if (item.isUnverified && !item.isAlreadyClosed) {
      unverified.push(item.id)
      if (item.isPast24Months) unverifiedPast24Months += 1
    }

    if (!item.isPast24Months) continue

    if (item.isAlreadyClosed) {
      alreadyClosed.push(item.id)
    } else if (item.heldByFirm) {
      dueButHeldByFirm.push(item.id)
    } else {
      due.push(item.id)
    }
  }

  return {
    mode: 'report_only',
    referenceDateIso: referenceDate.toISOString(),
    cutoffIso: cutoff.toISOString(),
    policy: {
      clockStart: 'created_at',
      retentionMonths: RETENTION_MONTHS,
      minimalRecordYearsPendingLegal: MINIMAL_RECORD_YEARS_PENDING_LEGAL,
      unverifiedDeletionPeriod: 'open_report_only',
    },
    counts: {
      totalScanned: evaluated.length,
      due: due.length,
      dueButHeldByFirm: dueButHeldByFirm.length,
      alreadyClosed: alreadyClosed.length,
      unverified: unverified.length,
      unverifiedPast24Months,
    },
    groups: {
      due,
      dueButHeldByFirm,
      alreadyClosed,
      unverified,
    },
  }
}

const EMAIL_MAX_IDS_PER_GROUP = 50
const EMAIL_SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
const EMAIL_SERIF = "Georgia, 'Times New Roman', serif"

function shortRef(id: string): string {
  const hex = id.replace(/-/g, '').slice(0, 8).toUpperCase()
  return hex ? `SC-${hex}` : id
}

/**
 * Builds the internal owner retention report email (lead IDs and counts only, zero personal data).
 */
export function buildRetentionReportEmail(
  report: LeadRetentionReport,
  appUrl: string
): { subject: string; text: string; html: string } {
  const cleanUrl = appUrl.replace(/\/+$/, '')
  const { counts, groups } = report
  const actionable = counts.due + counts.dueButHeldByFirm

  const subject =
    actionable > 0
      ? `Lead retention report: ${counts.due} due, ${counts.dueButHeldByFirm} held by firm`
      : 'Lead retention report: none due for 24-month review'

  const headline =
    actionable > 0
      ? `${counts.due} ${counts.due === 1 ? 'lead' : 'leads'} due for 24-month erasure review`
      : 'No leads are currently due for 24-month erasure review'

  const formatTextSection = (title: string, ids: string[]): string[] => {
    if (ids.length === 0) return []
    const shown = ids.slice(0, EMAIL_MAX_IDS_PER_GROUP)
    const lines = [`${title} (${ids.length}):`]
    for (const id of shown) {
      lines.push(`- ${shortRef(id)} (${id}) ${cleanUrl}/cockpit/leads/${id}/`)
    }
    if (ids.length > shown.length) {
      lines.push(`  and ${ids.length - shown.length} more.`)
    }
    lines.push('')
    return lines
  }

  const textLines: string[] = [
    headline,
    '',
    'Mode: report only (no data was deleted or modified).',
    `Reference date (UTC): ${report.referenceDateIso}`,
    `24-month cutoff (Europe/London): ${report.cutoffIso}`,
    '',
    `Total leads scanned: ${counts.totalScanned}`,
    `Due (past 24 months, open, not held by a firm): ${counts.due}`,
    `Due but held by a firm (flagged for review, not deleted): ${counts.dueButHeldByFirm}`,
    `Already closed or erased (past 24 months): ${counts.alreadyClosed}`,
    `Unverified leads (open, deletion period still undecided): ${counts.unverified} (${counts.unverifiedPast24Months} past 24 months)`,
    '',
    ...formatTextSection('Due for erasure review', groups.due),
    ...formatTextSection('Due but held by a firm (review required)', groups.dueButHeldByFirm),
    ...formatTextSection('Already closed or erased (past 24 months)', groups.alreadyClosed),
    ...formatTextSection('Unverified leads (report only, no action taken)', groups.unverified),
    'Minimal compliance records are retained for 6 years, pending legal confirmation.',
    'SettlementCheck leads, internal compliance report.',
  ]

  const formatHtmlSection = (title: string, ids: string[]): string => {
    if (ids.length === 0) return ''
    const shown = ids.slice(0, EMAIL_MAX_IDS_PER_GROUP)
    const items = shown
      .map(
        (id) =>
          `<li style="margin: 0 0 4px;"><a href="${escapeHtml(`${cleanUrl}/cockpit/leads/${id}/`)}" style="color: #D9603B; text-decoration: none; font-weight: 600;">${escapeHtml(shortRef(id))}</a> <span style="color: #6B7280; font-size: 12px;">(${escapeHtml(id)})</span></li>`
      )
      .join('')
    const more =
      ids.length > shown.length
        ? `<p style="color: #1A2F4E; font-size: 13px; margin: 6px 0 0;">and ${ids.length - shown.length} more.</p>`
        : ''
    return `<div style="margin: 18px 0; padding-top: 14px; border-top: 1px solid #E2DCCE;">
      <p style="color: #0B1F3A; font-size: 14px; font-weight: 700; margin: 0 0 8px;">${escapeHtml(title)} (${ids.length})</p>
      <ul style="margin: 0; padding-left: 18px; color: #1A2F4E; font-size: 13px; line-height: 1.5;">${items}</ul>
      ${more}
    </div>`
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin: 0; padding: 0; background-color: #F7F4EE;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #F7F4EE;">
    <tr>
      <td align="center" style="padding: 32px 20px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 580px; background-color: #ffffff; border: 1px solid #E2DCCE; border-radius: 8px; padding: 28px; text-align: left; font-family: ${EMAIL_SANS};">
          <tr>
            <td style="padding-bottom: 18px; border-bottom: 1px solid #E2DCCE;">
              <span style="font-family: ${EMAIL_SERIF}; font-size: 18px; font-weight: 700; color: #0B1F3A;">SettlementCheck</span>
            </td>
          </tr>
          <tr>
            <td style="padding-top: 20px;">
              <h1 style="font-family: ${EMAIL_SERIF}; font-size: 22px; font-weight: 700; color: #0B1F3A; margin: 0 0 12px; line-height: 1.3;">${escapeHtml(headline)}</h1>
              <p style="color: #1A2F4E; font-size: 14px; line-height: 1.5; margin: 0 0 16px;">Report only. No records were deleted or modified. 24-month cutoff (Europe/London): <strong>${escapeHtml(report.cutoffIso)}</strong>.</p>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 0 0 16px; width: 100%;">
                <tr><td style="padding: 4px 0; color: #1A2F4E; font-size: 14px;">Total leads scanned: <strong>${counts.totalScanned}</strong></td></tr>
                <tr><td style="padding: 4px 0; color: #1A2F4E; font-size: 14px;">Due (past 24 months, open, not held by a firm): <strong>${counts.due}</strong></td></tr>
                <tr><td style="padding: 4px 0; color: #1A2F4E; font-size: 14px;">Due but held by a firm (review required): <strong>${counts.dueButHeldByFirm}</strong></td></tr>
                <tr><td style="padding: 4px 0; color: #1A2F4E; font-size: 14px;">Already closed or erased (past 24 months): <strong>${counts.alreadyClosed}</strong></td></tr>
                <tr><td style="padding: 4px 0; color: #1A2F4E; font-size: 14px;">Unverified leads (open, policy undecided): <strong>${counts.unverified}</strong> (${counts.unverifiedPast24Months} past 24 months)</td></tr>
              </table>
              ${formatHtmlSection('Due for erasure review', groups.due)}
              ${formatHtmlSection('Due but held by a firm (review required)', groups.dueButHeldByFirm)}
              ${formatHtmlSection('Already closed or erased (past 24 months)', groups.alreadyClosed)}
              ${formatHtmlSection('Unverified leads (report only, no action taken)', groups.unverified)}
              <p style="color: #6B7280; font-size: 12px; line-height: 1.5; margin: 20px 0 0; padding-top: 14px; border-top: 1px solid #E2DCCE;">Minimal compliance records are retained for 6 years, pending legal confirmation. SettlementCheck leads, internal compliance report.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`

  return { subject, text: textLines.join('\n'), html }
}
