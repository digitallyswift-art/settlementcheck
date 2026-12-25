import { escapeHtml, sanitizeString } from '@/lib/security/html-sanitizer'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const VERDICTS: Record<string, string> = {
  BELOW_MINIMUM: 'Below the calculated minimum',
  BELOW_TYPICAL: 'Below the typical range',
  WITHIN_RANGE: 'Within the typical range',
  ABOVE_TYPICAL: 'Above the typical range',
}

const REASONS: Record<string, string> = {
  redundancy_individual: 'Redundancy',
  redundancy_collective: 'Redundancy, 20 or more people',
  performance: 'Performance or disciplinary process',
  constructive: 'Constructive dismissal',
  mutual: 'Mutual agreement',
  unsure: 'Not sure',
}

const DISCRIMINATION: Record<string, string> = { yes: 'Yes', no: 'No', not_sure: 'Not sure' }

export interface WidgetEnquiry {
  name: string
  email: string
  phone: string
  rows: Array<[string, string]>
}

function money(value: unknown): string {
  const n = Number(value)
  return value !== null && value !== '' && Number.isFinite(n) && n >= 0 && n < 1e9
    ? `£${Math.round(n).toLocaleString('en-GB')}`
    : 'Not given'
}

/** Checks a widget submission. Consent must be an explicit true: a missing value is never assumed. */
export function parseWidgetEnquiry(body: any): { enquiry: WidgetEnquiry } | { error: string } {
  if (!body || typeof body !== 'object') return { error: 'Invalid request' }
  if (body.consent !== true) return { error: 'Consent is required' }

  const name = sanitizeString(body.name, 100)
  const email = sanitizeString(body.email, 254).toLowerCase()
  const phone = sanitizeString(body.phone, 30)
  if (!name) return { error: 'Name is required' }
  if (!EMAIL.test(email)) return { error: 'A valid email address is required' }

  const a = body.answers && typeof body.answers === 'object' ? body.answers : {}
  const r = body.result && typeof body.result === 'object' ? body.result : {}
  const months = Number(a.totalMonths)
  const age = Number(a.age)
  const offer = Number(a.offer)

  return {
    enquiry: {
      name,
      email,
      phone,
      rows: [
        ['Offer', offer > 0 ? money(offer) : 'No offer yet'],
        ['Result', offer > 0 ? VERDICTS[r.verdict] || 'Not given' : 'No offer to compare'],
        ['Calculated minimum', money(r.minimum)],
        ['Typical range', r.typicalHighUncapped === true ? `From ${money(r.typicalLow)}, no upper figure` : `${money(r.typicalLow)} to ${money(r.typicalHigh)}`],
        ['Salary', money(a.salary)],
        ['Service', Number.isFinite(months) && months >= 0 && months < 1000 ? `${Math.floor(months / 12)} years ${Math.floor(months % 12)} months` : 'Not given'],
        ['Age', Number.isFinite(age) && age >= 16 && age <= 80 ? String(age) : 'Not given'],
        ['Reason for leaving', REASONS[a.reason] || 'Not given'],
        ['Discrimination involved', DISCRIMINATION[a.discrimination] || 'Not given'],
      ],
    },
  }
}

/** The email the firm receives. The subject carries no personal details. */
export function buildWidgetEnquiryEmail(firmName: string, e: WidgetEnquiry) {
  const contact: Array<[string, string]> = [
    ['Name', e.name],
    ['Email', `${e.email} (not verified)`],
    ['Phone', e.phone || 'Not given'],
  ]
  const intro = `Someone used the settlement calculator on ${firmName}'s website and asked you to contact them. Reply to this email to write to them directly.`
  const consent = `They ticked: "I agree to ${firmName} receiving these details and my calculator answers, including my answer about discrimination, so it can respond to me."`
  const note = 'The figures come from their own answers and have not been checked against documents. SettlementCheck supplies the calculator. It has not added this enquiry to its own enquiry records.'
  const table = (rows: Array<[string, string]>) =>
    `<table style="border-collapse:collapse;margin:0 0 20px">${rows
      .map(([k, v]) => `<tr><td style="padding:6px 16px 6px 0;color:#5B6577">${escapeHtml(k)}</td><td style="padding:6px 0;font-weight:600">${escapeHtml(v)}</td></tr>`)
      .join('')}</table>`

  return {
    subject: 'New enquiry from your website calculator',
    text: [intro, '', ...contact.map(([k, v]) => `${k}: ${v}`), '', ...e.rows.map(([k, v]) => `${k}: ${v}`), '', consent, '', note].join('\n'),
    html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#0B1F3A;max-width:560px"><p>${escapeHtml(intro)}</p>${table(contact)}${table(e.rows)}<p style="font-size:13px;color:#5B6577">${escapeHtml(consent)}</p><p style="font-size:13px;color:#5B6577">${escapeHtml(note)}</p></div>`,
  }
}
