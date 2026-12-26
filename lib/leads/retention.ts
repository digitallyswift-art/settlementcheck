/**
 * Report-only lead retention evaluation (3 months from enquiry, Privacy Policy section 6).
 *
 * Pure module: no database calls, no network calls, no deletes or updates.
 * Output carries lead IDs and timestamps only (never names, emails, phones, or postcodes).
 *
 * Policy (owner approved 26 Dec 2026, replacing the 24-month rule):
 * - Every lead is erased within 3 months of the enquiry date (leads.created_at, Europe/London),
 *   including closed leads, unverified leads, and leads a firm has its own copy of.
 * - The weekly report flags a lead ERASURE_NOTICE_DAYS before its deadline, so there is time to act.
 * - Minimal compliance records are kept for 6 years.
 */
import { escapeHtml } from '../security/html-sanitizer'
import { londonWallClockToUtc } from './london-time'

export const RETENTION_MONTHS = 3
/** The report is weekly, so two weeks of notice gives at least one reminder before the deadline. */
export const ERASURE_NOTICE_DAYS = 14
export const MINIMAL_RECORD_YEARS = 6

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
  isDue: boolean
  heldByFirm: boolean
  isErased: boolean
  isUnverified: boolean
}

export interface LeadRetentionReport {
  mode: 'report_only'
  referenceDateIso: string
  cutoffIso: string
  policy: {
    clockStart: 'created_at'
    retentionMonths: number
    minimalRecordYears: number
    noticeDays: number
  }
  counts: {
    totalScanned: number
    due: number
    dueButHeldByFirm: number
    alreadyErased: number
    unverified: number
    unverifiedDue: number
  }
  groups: {
    due: string[]
    dueButHeldByFirm: string[]
    alreadyErased: string[]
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

/** Leads created at or before this moment reach their 3-month deadline within the notice period. */
function erasureCutoff(referenceDate: Date): Date {
  const noticeEnd = new Date(referenceDate.getTime() + ERASURE_NOTICE_DAYS * 24 * 60 * 60 * 1000)
  return subtractCalendarMonthsLondon(noticeEnd, RETENTION_MONTHS)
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
  const cutoffMs = erasureCutoff(referenceDate).getTime()

  const heldLeadIds = new Set<string>()
  for (const claim of claims) {
    if (claim.lead_id && HELD_BY_FIRM_SET.has(claim.status)) {
      heldLeadIds.add(claim.lead_id)
    }
  }

  return leads.map((lead) => {
    const createdMs = Date.parse(lead.created_at)
    const isDue = Number.isFinite(createdMs) && createdMs <= cutoffMs
    const heldByFirm = heldLeadIds.has(lead.id)
    const isErased = lead.closed_reason === 'erased'
    const isUnverified = lead.email_verified === false

    return {
      id: lead.id,
      created_at: lead.created_at,
      isDue,
      heldByFirm,
      isErased,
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
  const cutoff = erasureCutoff(referenceDate)
  const evaluated = evaluateLeadRetention(leads, claims, referenceDate)

  const due: string[] = []
  const dueButHeldByFirm: string[] = []
  const alreadyErased: string[] = []
  const unverified: string[] = []
  let unverifiedDue = 0

  for (const item of evaluated) {
    if (item.isUnverified && !item.isErased) {
      unverified.push(item.id)
      if (item.isDue) unverifiedDue += 1
    }

    if (!item.isDue) continue

    if (item.isErased) {
      alreadyErased.push(item.id)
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
      minimalRecordYears: MINIMAL_RECORD_YEARS,
      noticeDays: ERASURE_NOTICE_DAYS,
    },
    counts: {
      totalScanned: evaluated.length,
      due: due.length,
      dueButHeldByFirm: dueButHeldByFirm.length,
      alreadyErased: alreadyErased.length,
      unverified: unverified.length,
      unverifiedDue,
    },
    groups: {
      due,
      dueButHeldByFirm,
      alreadyErased,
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
      : 'Lead retention report: none due for erasure'

  const headline =
    actionable > 0
      ? `${counts.due} ${counts.due === 1 ? 'lead' : 'leads'} to erase within ${ERASURE_NOTICE_DAYS} days`
      : 'No leads need erasing in the next 14 days'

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
    'Policy: erase within 3 months of the enquiry. Open each lead below and use Erase.',
    `Includes enquiries made up to (UTC): ${report.cutoffIso}`,
    '',
    `Total leads scanned: ${counts.totalScanned}`,
    `Due for erasure: ${counts.due}`,
    `Due, and a firm has its own copy: ${counts.dueButHeldByFirm}`,
    `Already erased: ${counts.alreadyErased}`,
    `Unverified leads not yet erased: ${counts.unverified} (${counts.unverifiedDue} due)`,
    '',
    ...formatTextSection('Due for erasure', groups.due),
    ...formatTextSection('Due, and a firm has its own copy', groups.dueButHeldByFirm),
    ...formatTextSection('Already erased', groups.alreadyErased),
    ...formatTextSection('Unverified leads not yet erased', groups.unverified),
    'Minimal compliance records are retained for 6 years.',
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
              <p style="color: #1A2F4E; font-size: 14px; line-height: 1.5; margin: 0 0 16px;">Report only. No records were deleted or modified. Policy: erase within 3 months of the enquiry. Includes enquiries made up to (UTC) <strong>${escapeHtml(report.cutoffIso)}</strong>.</p>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 0 0 16px; width: 100%;">
                <tr><td style="padding: 4px 0; color: #1A2F4E; font-size: 14px;">Total leads scanned: <strong>${counts.totalScanned}</strong></td></tr>
                <tr><td style="padding: 4px 0; color: #1A2F4E; font-size: 14px;">Due for erasure: <strong>${counts.due}</strong></td></tr>
                <tr><td style="padding: 4px 0; color: #1A2F4E; font-size: 14px;">Due, and a firm has its own copy: <strong>${counts.dueButHeldByFirm}</strong></td></tr>
                <tr><td style="padding: 4px 0; color: #1A2F4E; font-size: 14px;">Already erased: <strong>${counts.alreadyErased}</strong></td></tr>
                <tr><td style="padding: 4px 0; color: #1A2F4E; font-size: 14px;">Unverified leads not yet erased: <strong>${counts.unverified}</strong> (${counts.unverifiedDue} due)</td></tr>
              </table>
              ${formatHtmlSection('Due for erasure', groups.due)}
              ${formatHtmlSection('Due, and a firm has its own copy', groups.dueButHeldByFirm)}
              ${formatHtmlSection('Already erased', groups.alreadyErased)}
              ${formatHtmlSection('Unverified leads not yet erased', groups.unverified)}
              <p style="color: #6B7280; font-size: 12px; line-height: 1.5; margin: 20px 0 0; padding-top: 14px; border-top: 1px solid #E2DCCE;">Minimal compliance records are retained for 6 years. SettlementCheck leads, internal compliance report.</p>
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
