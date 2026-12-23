/**
 * Daily leads email (8am Europe/London on working days). Pure: no database, no network.
 * The email carries lead references (SC-<8 hex>), needs-action reasons and links by lead ID only.
 * It never carries names, postcodes, email addresses or phone numbers.
 */
import { NEEDS_ACTION_LABELS, type NeedsActionReason } from '@/lib/crm/crm-types'
import { escapeHtml } from '../security/html-sanitizer'
import { addDaysToDateKey, isLondonWorkingDay, londonDateKey, londonHour, londonWallClockToUtc } from './london-time'

export const DIGEST_MAX_ITEMS = 50

export interface DigestItem {
  leadId: string
  reasons: NeedsActionReason[]
}

export interface DigestComplianceAlert {
  firmName: string
  item: string
  dueDate: string | null
}

export interface DigestInput {
  now: Date
  appUrl: string
  items: DigestItem[]
  counts: { newSinceLastEmail: number; available: number; withFirm: number } | null
  errors: string[]
  /** 30-day panel firm compliance expiry alerts (firm name + expiring item + date only, zero employee PII). */
  complianceAlerts?: DigestComplianceAlert[]
}

const EMAIL_SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
const EMAIL_SERIF = "Georgia, 'Times New Roman', serif"
const CRIMSON = '#A8341F' // brand crimson (tailwind crimson.DEFAULT)
const HOUR_MS = 60 * 60 * 1000

/** 08:00 London on the previous working day (before the London day containing `now`). */
export function previousDigestInstant(now: Date): Date {
  let key = londonDateKey(now)
  for (let i = 0; i < 14; i++) {
    key = addDaysToDateKey(key, -1)
    const at = londonWallClockToUtc(key, 8, 0)
    if (isLondonWorkingDay(at)) return at
  }
  throw new Error('No working day found in the 14 days before the digest.')
}

/**
 * The intended run instant is the latest instant at or before `now` whose UTC hour is the slot
 * (minute 0). Send only when that instant is 8am in London on a working day and the run is
 * less than 6 hours late.
 */
export function shouldSendDigestNow(now: Date, slotUtcHour: 7 | 8): { send: boolean; reason: string } {
  const intended = new Date(now.getTime())
  intended.setUTCMinutes(0, 0, 0)
  while (intended.getUTCHours() !== slotUtcHour) {
    intended.setTime(intended.getTime() - HOUR_MS)
  }
  if (londonHour(intended) !== 8) {
    return { send: false, reason: `The ${String(slotUtcHour).padStart(2, '0')}:00 UTC slot is not 8am in London today.` }
  }
  if (!isLondonWorkingDay(intended)) {
    return { send: false, reason: 'Not a working day in London.' }
  }
  if (now.getTime() - intended.getTime() >= 6 * HOUR_MS) {
    return { send: false, reason: 'The run started more than 6 hours after its slot.' }
  }
  return { send: true, reason: 'Slot matches 8am in London on a working day.' }
}

function reasonLabels(reasons: NeedsActionReason[]): string[] {
  return reasons.map((r) => NEEDS_ACTION_LABELS[r])
}

function itemRef(item: DigestItem): string {
  const shortId = item.leadId.replace(/-/g, '').slice(0, 8).toUpperCase()
  return shortId ? `Lead SC-${shortId}` : 'Lead'
}

export function buildLeadsDailyDigestEmail(input: DigestInput): { subject: string; text: string; html: string } {
  const { appUrl, items, counts, errors } = input
  const complianceAlerts = input.complianceAlerts ?? []
  const hasErrors = errors.length > 0
  const shown = items.slice(0, DIGEST_MAX_ITEMS)
  const more = items.length - shown.length
  const listUrl = `${appUrl}/cockpit/leads/?tab=needs_action`
  const firmsUrl = `${appUrl}/cockpit/firms/`

  let subject: string
  if (hasErrors) subject = 'Leads today: check needed, the lead list could not be loaded'
  else if (items.length === 0 && complianceAlerts.length > 0) {
    subject = `Leads today: none need action, ${complianceAlerts.length} firm compliance ${complianceAlerts.length === 1 ? 'alert' : 'alerts'}`
  } else if (items.length === 0) subject = 'Leads today: none need action'
  else if (complianceAlerts.length > 0) {
    subject = `Leads today: ${items.length} need action, ${complianceAlerts.length} firm compliance ${complianceAlerts.length === 1 ? 'alert' : 'alerts'}`
  } else subject = `Leads today: ${items.length} need action`

  const headline = hasErrors
    ? 'The lead list could not be loaded'
    : items.length === 0
      ? 'No leads need action today'
      : `${items.length} ${items.length === 1 ? 'lead needs' : 'leads need'} action today`

  const countLines: string[] = counts
    ? [
        `New since the last email: ${counts.newSinceLastEmail}`,
        `Available: ${counts.available}`,
        `With a firm: ${counts.withFirm}`,
      ]
    : []

  // ---- plain text ----
  const text: string[] = [headline, '']
  if (hasErrors) {
    text.push('Something went wrong:')
    for (const e of errors) text.push(`- ${e}`)
    text.push('')
  }
  if (shown.length > 0) {
    for (const item of shown) {
      text.push(itemRef(item))
      for (const label of reasonLabels(item.reasons)) text.push(`  - ${label}`)
      text.push(`  ${appUrl}/cockpit/leads/${item.leadId}/`)
      text.push('')
    }
    if (more > 0) text.push(`and ${more} more. See the full list below.`, '')
  }
  if (countLines.length > 0) text.push(...countLines, '')
  if (complianceAlerts.length > 0) {
    text.push('Firm compliance alerts (30-day window):')
    for (const alert of complianceAlerts) {
      const datePart = alert.dueDate ? ` (${alert.dueDate})` : ''
      text.push(`- ${alert.firmName}: ${alert.item}${datePart}`)
    }
    text.push(`Open firms directory: ${firmsUrl}`, '')
  }
  text.push(`Open the list: ${listUrl}`, '', 'SettlementCheck leads, internal email.')

  // ---- html ----
  const linkStyle = 'color: #D9603B; text-decoration: none; font-weight: 600;'
  const errorHtml = hasErrors
    ? `<div style="border: 1px solid ${CRIMSON}; background-color: #F4E1DC; border-radius: 8px; padding: 12px 16px; margin: 0 0 20px;">
                <p style="color: ${CRIMSON}; font-size: 13px; font-weight: 700; margin: 0 0 6px;">Something went wrong</p>
                ${errors
                  .map((e) => `<p style="color: ${CRIMSON}; font-size: 14px; line-height: 1.5; margin: 0 0 4px;">${escapeHtml(e)}</p>`)
                  .join('\n                ')}
              </div>`
    : ''

  const itemsHtml = shown
    .map((item) => {
      const url = `${appUrl}/cockpit/leads/${item.leadId}/`
      const reasonsHtml = reasonLabels(item.reasons)
        .map((l) => `<li style="margin-bottom: 2px;">${escapeHtml(l)}</li>`)
        .join('')
      return `<tr>
                <td style="padding: 12px 0; border-top: 1px solid #E2DCCE;">
                  <p style="color: #0B1F3A; font-size: 15px; font-weight: 700; margin: 0 0 4px;">${escapeHtml(itemRef(item))}</p>
                  <ul style="margin: 0 0 6px; padding-left: 18px; color: #1A2F4E; font-size: 14px; line-height: 1.5;">${reasonsHtml}</ul>
                  <a href="${escapeHtml(url)}" style="${linkStyle}">Open this lead</a>
                </td>
              </tr>`
    })
    .join('\n              ')

  const moreHtml =
    more > 0
      ? `<p style="color: #1A2F4E; font-size: 14px; margin: 12px 0 0;">and ${more} more. See the full list.</p>`
      : ''

  const countsHtml = counts
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 20px 0;">
                ${countLines
                  .map((l) => `<tr><td style="padding: 3px 0; color: #1A2F4E; font-size: 14px;">${escapeHtml(l)}</td></tr>`)
                  .join('\n                ')}
              </table>`
    : ''

  const complianceHtml =
    complianceAlerts.length > 0
      ? `<div style="border: 1px solid #D9603B; background-color: #FDF2EE; border-radius: 8px; padding: 14px 16px; margin: 20px 0;">
                <p style="color: #0B1F3A; font-size: 14px; font-weight: 700; margin: 0 0 8px;">Firm compliance alerts (30-day window)</p>
                <ul style="margin: 0 0 10px; padding-left: 18px; color: #1A2F4E; font-size: 13px; line-height: 1.5;">
                  ${complianceAlerts
                    .map((a) => {
                      const datePart = a.dueDate ? ` (${a.dueDate})` : ''
                      return `<li style="margin-bottom: 4px;"><strong>${escapeHtml(a.firmName)}</strong>: ${escapeHtml(a.item)}${escapeHtml(datePart)}</li>`
                    })
                    .join('\n                  ')}
                </ul>
                <a href="${escapeHtml(firmsUrl)}" style="${linkStyle}">Review panel firms</a>
              </div>`
      : ''

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin: 0; padding: 0; background-color: #ffffff;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #ffffff;">
    <tr>
      <td align="center" style="padding: 32px 20px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 540px; text-align: left; font-family: ${EMAIL_SANS};">
          <tr>
            <td style="padding-bottom: 24px; border-bottom: 1px solid #E2DCCE;">
              <span style="font-family: ${EMAIL_SERIF}; font-size: 18px; font-weight: 700; color: #0B1F3A;">SettlementCheck</span>
            </td>
          </tr>
          <tr>
            <td style="padding-top: 28px;">
              <h1 style="font-family: ${EMAIL_SERIF}; font-size: 24px; font-weight: 700; color: #0B1F3A; margin: 0 0 16px; line-height: 1.25;">${escapeHtml(headline)}</h1>
              ${errorHtml}
              ${
                shown.length > 0
                  ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              ${itemsHtml}
              </table>
              ${moreHtml}`
                  : ''
              }
              ${countsHtml}
              ${complianceHtml}
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 8px 0 28px;">
                <tr>
                  <td align="center" style="background-color: #D9603B; border-radius: 8px;">
                    <a href="${escapeHtml(listUrl)}" style="display: inline-block; padding: 12px 24px; font-size: 15px; font-weight: 700; color: #ffffff !important; text-decoration: none; border-radius: 8px;">
                      <span style="color: #ffffff;">Open the leads list &rarr;</span>
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding-top: 16px; border-top: 1px solid #E2DCCE;">
              <p style="color: #8A93A3; font-size: 11px; line-height: 1.5; margin: 0;">SettlementCheck leads, internal email.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`

  return { subject, text: text.join('\n'), html }
}
