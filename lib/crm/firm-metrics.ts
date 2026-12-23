/**
 * Deterministic per-firm performance metrics and 30-day compliance expiry alerts.
 * Pure TypeScript: no database, no network, no wall-clock calls (uses `now` passed in).
 * All working-time calculations delegate to `lib/leads/working-time-elapsed.ts`.
 */
import { ACCEPTED_STATUS_LIST, type LeadClaimRow, type LeadEventRow } from './crm-types'
import { londonDateKey } from '@/lib/leads/london-time'
import { formatWorkingDuration, workingMinutesBetween } from '@/lib/leads/working-time-elapsed'

export const COMPLIANCE_ALERT_WINDOW_DAYS = 30
export const SRA_CHECK_MAX_AGE_DAYS = 365

export const PANEL_FIRM_COLUMNS =
  'id, firm_name, sra_number, contact_name, email, phone, office_postcode, office_region, tier, status, ' +
  'sra_status, sra_last_verified_at, sra_checked_at, pii_expiry_date, terms_version, terms_signed_at, ' +
  'weekly_capacity, coverage_radius_miles, exclusive_outward_codes, created_at'

export interface PanelFirmRow {
  id: string
  firm_name: string
  sra_number: string
  contact_name: string
  email: string
  phone: string
  office_postcode: string
  office_region: string | null
  tier: string
  status: string
  sra_status: string | null
  sra_last_verified_at: string | null
  sra_checked_at: string | null
  pii_expiry_date: string | null
  terms_version: string | null
  terms_signed_at: string | null
  weekly_capacity: number | null
  coverage_radius_miles: number | null
  exclusive_outward_codes: string[] | null
  created_at: string
}

export type ComplianceAlertKind =
  | 'pii_expired'
  | 'pii_expiring_soon'
  | 'pii_missing'
  | 'sra_check_overdue'
  | 'sra_check_due_soon'
  | 'sra_check_missing'
  | 'terms_missing'

export type ComplianceAlertSeverity = 'expired' | 'warning'

export interface ComplianceAlert {
  firmId: string
  firmName: string
  kind: ComplianceAlertKind
  severity: ComplianceAlertSeverity
  item: string
  dueDate: string | null
  daysRemaining: number | null
}

export interface DeclineReasonCount {
  reason: string
  count: number
}

export interface FirmMetricsRow {
  id: string
  firmName: string
  sraNumber: string
  contactName: string
  email: string
  officePostcode: string
  officeRegion: string | null
  tier: string
  status: string
  sraStatus: string | null
  coverageRadiusMiles: number | null
  exclusiveOutwardCodes: string[]
  compliance: {
    sraCheckedAt: string | null
    piiExpiryDate: string | null
    termsVersion: string | null
    termsSignedAt: string | null
  }
  metrics: {
    leadsSent: number
    accepted: number
    declined: number
    expired: number
    declineReasons: DeclineReasonCount[]
    medianAcceptWorkingMinutes: number | null
    medianAcceptLabel: string
  }
  alerts: ComplianceAlert[]
}

export interface FirmsDirectoryResponseData {
  firms: FirmMetricsRow[]
  alerts: ComplianceAlert[]
  generatedAt: string
}

const MS_PER_DAY = 24 * 60 * 60 * 1000
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/

/** Whole calendar days from `fromDateKey` to `toDateKey` (negative if `toDateKey` is in the past). */
export function daysBetweenDateKeys(fromDateKey: string, toDateKey: string): number | null {
  if (!DATE_KEY_RE.test(fromDateKey) || !DATE_KEY_RE.test(toDateKey)) return null
  const [fy, fm, fd] = fromDateKey.split('-').map(Number)
  const [ty, tm, td] = toDateKey.split('-').map(Number)
  const fromUtc = Date.UTC(fy, fm - 1, fd)
  const toUtc = Date.UTC(ty, tm - 1, td)
  return Math.round((toUtc - fromUtc) / MS_PER_DAY)
}

function addDaysUtc(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days))
  const yy = dt.getUTCFullYear()
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(dt.getUTCDate()).padStart(2, '0')
  return `${yy}-${mm}-${dd}`
}

function isoToLondonDateKey(iso: string | null | undefined): string | null {
  if (!iso) return null
  if (DATE_KEY_RE.test(iso.trim())) return iso.trim()
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return null
  return londonDateKey(parsed)
}

/**
 * Evaluates 30-day compliance expiry alerts for one panel firm.
 * Alerts apply to active and pending_verification firms (paused/suspended firms are excluded).
 */
export function evaluateFirmComplianceAlerts(firm: PanelFirmRow, now: Date): ComplianceAlert[] {
  if (firm.status !== 'active' && firm.status !== 'pending_verification') return []

  const todayKey = londonDateKey(now)
  const alerts: ComplianceAlert[] = []

  // 1. Professional indemnity insurance (PII) expiry
  const piiKey = firm.pii_expiry_date ? firm.pii_expiry_date.trim() : ''
  if (!piiKey) {
    alerts.push({
      firmId: firm.id,
      firmName: firm.firm_name,
      kind: 'pii_missing',
      severity: 'warning',
      item: 'Indemnity insurance expiry date not recorded',
      dueDate: null,
      daysRemaining: null,
    })
  } else {
    const daysLeft = daysBetweenDateKeys(todayKey, piiKey)
    if (daysLeft !== null && daysLeft < 0) {
      alerts.push({
        firmId: firm.id,
        firmName: firm.firm_name,
        kind: 'pii_expired',
        severity: 'expired',
        item: 'Indemnity insurance expired',
        dueDate: piiKey,
        daysRemaining: daysLeft,
      })
    } else if (daysLeft !== null && daysLeft <= COMPLIANCE_ALERT_WINDOW_DAYS) {
      alerts.push({
        firmId: firm.id,
        firmName: firm.firm_name,
        kind: 'pii_expiring_soon',
        severity: daysLeft === 0 ? 'expired' : 'warning',
        item:
          daysLeft === 0
            ? 'Indemnity insurance expires today'
            : `Indemnity insurance expires in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`,
        dueDate: piiKey,
        daysRemaining: daysLeft,
      })
    }
  }

  // 2. SRA authorisation check age (annual review: 365 days; alert within 30 days)
  const effectiveSraChecked = firm.sra_checked_at || firm.sra_last_verified_at
  const checkedKey = isoToLondonDateKey(effectiveSraChecked)
  if (!checkedKey) {
    alerts.push({
      firmId: firm.id,
      firmName: firm.firm_name,
      kind: 'sra_check_missing',
      severity: 'warning',
      item: 'SRA check date not recorded',
      dueDate: null,
      daysRemaining: null,
    })
  } else {
    const nextDueKey = addDaysUtc(checkedKey, SRA_CHECK_MAX_AGE_DAYS)
    const daysLeft = daysBetweenDateKeys(todayKey, nextDueKey)
    if (daysLeft !== null && daysLeft <= 0) {
      alerts.push({
        firmId: firm.id,
        firmName: firm.firm_name,
        kind: 'sra_check_overdue',
        severity: 'expired',
        item: 'Annual SRA check overdue',
        dueDate: nextDueKey,
        daysRemaining: daysLeft,
      })
    } else if (daysLeft !== null && daysLeft <= COMPLIANCE_ALERT_WINDOW_DAYS) {
      alerts.push({
        firmId: firm.id,
        firmName: firm.firm_name,
        kind: 'sra_check_due_soon',
        severity: 'warning',
        item: `Annual SRA check due in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`,
        dueDate: nextDueKey,
        daysRemaining: daysLeft,
      })
    }
  }

  // 3. Signed panel terms (including fee-shield covenant)
  const hasTermsVersion = Boolean(firm.terms_version && firm.terms_version.trim())
  const hasTermsSigned = Boolean(firm.terms_signed_at)
  if (!hasTermsVersion || !hasTermsSigned) {
    alerts.push({
      firmId: firm.id,
      firmName: firm.firm_name,
      kind: 'terms_missing',
      severity: 'warning',
      item: !hasTermsVersion && !hasTermsSigned
        ? 'Signed panel terms not recorded'
        : !hasTermsVersion
          ? 'Panel terms version missing'
          : 'Panel terms signed date missing',
      dueDate: null,
      daysRemaining: null,
    })
  }

  return alerts
}

/** Computes the exact median of a non-empty array of numbers (rounded to whole working minutes). */
export function medianMinutes(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return Math.round(sorted[mid])
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2)
}

export interface BuildFirmsDirectoryArgs {
  firms: PanelFirmRow[]
  claims: LeadClaimRow[]
  declineEvents: Pick<LeadEventRow, 'panel_firm_id' | 'type' | 'details'>[]
  testLeadIds: Set<string>
  now: Date
}

export function buildFirmsDirectory(args: BuildFirmsDirectoryArgs): FirmsDirectoryResponseData {
  const { firms, claims, declineEvents, testLeadIds, now } = args
  const nowMs = now.getTime()

  // Group non-test claims by panel_firm_id
  const claimsByFirm = new Map<string, LeadClaimRow[]>()
  for (const c of claims) {
    if (!c.panel_firm_id) continue
    if (c.lead_id && testLeadIds.has(c.lead_id)) continue
    const list = claimsByFirm.get(c.panel_firm_id)
    if (list) list.push(c)
    else claimsByFirm.set(c.panel_firm_id, [c])
  }

  // Group decline reasons by panel_firm_id
  const declineReasonMapByFirm = new Map<string, Map<string, number>>()
  for (const e of declineEvents) {
    if (e.type !== 'firm_declined' || !e.panel_firm_id) continue
    const rawReason = typeof e.details?.reason === 'string' ? e.details.reason.trim() : ''
    const reason = rawReason || 'No reason recorded'
    let map = declineReasonMapByFirm.get(e.panel_firm_id)
    if (!map) {
      map = new Map<string, number>()
      declineReasonMapByFirm.set(e.panel_firm_id, map)
    }
    map.set(reason, (map.get(reason) ?? 0) + 1)
  }

  const allAlerts: ComplianceAlert[] = []
  const rows: FirmMetricsRow[] = firms.map((firm) => {
    const firmClaims = claimsByFirm.get(firm.id) ?? []
    let accepted = 0
    let declined = 0
    let expired = 0
    const acceptMinutes: number[] = []

    for (const c of firmClaims) {
      if ((ACCEPTED_STATUS_LIST as readonly string[]).includes(c.status)) {
        accepted++
        if (c.claimed_at && c.locked_at) {
          const from = new Date(c.locked_at)
          const to = new Date(c.claimed_at)
          if (!Number.isNaN(from.getTime()) && !Number.isNaN(to.getTime()) && to.getTime() >= from.getTime()) {
            const elapsed = workingMinutesBetween(from, to)
            acceptMinutes.push(elapsed.minutes)
          }
        }
      } else if (c.status === 'released') {
        declined++
      } else if (
        c.status === 'expired' ||
        ((c.status === 'locked' || c.status === 'offered') && Date.parse(c.expires_at) <= nowMs)
      ) {
        expired++
      }
    }

    const reasonMap = declineReasonMapByFirm.get(firm.id)
    const declineReasons: DeclineReasonCount[] = reasonMap
      ? Array.from(reasonMap.entries())
          .map(([reason, count]) => ({ reason, count }))
          .sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason))
      : []

    const medianAccept = medianMinutes(acceptMinutes)
    const medianAcceptLabel =
      medianAccept === null ? 'No acceptances yet' : formatWorkingDuration(medianAccept, false)

    const alerts = evaluateFirmComplianceAlerts(firm, now)
    allAlerts.push(...alerts)

    return {
      id: firm.id,
      firmName: firm.firm_name,
      sraNumber: firm.sra_number,
      contactName: firm.contact_name,
      email: firm.email,
      officePostcode: firm.office_postcode,
      officeRegion: firm.office_region,
      tier: firm.tier,
      status: firm.status,
      sraStatus: firm.sra_status,
      coverageRadiusMiles: firm.coverage_radius_miles,
      exclusiveOutwardCodes: firm.exclusive_outward_codes ?? [],
      compliance: {
        sraCheckedAt: firm.sra_checked_at || firm.sra_last_verified_at || null,
        piiExpiryDate: firm.pii_expiry_date,
        termsVersion: firm.terms_version,
        termsSignedAt: firm.terms_signed_at,
      },
      metrics: {
        leadsSent: firmClaims.length,
        accepted,
        declined,
        expired,
        declineReasons,
        medianAcceptWorkingMinutes: medianAccept,
        medianAcceptLabel,
      },
      alerts,
    }
  })

  // Sort alerts: expired first, then fewest days remaining, then firm name
  allAlerts.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === 'expired' ? -1 : 1
    const aDays = a.daysRemaining ?? 9999
    const bDays = b.daysRemaining ?? 9999
    if (aDays !== bDays) return aDays - bDays
    return a.firmName.localeCompare(b.firmName)
  })

  return {
    firms: rows,
    alerts: allAlerts,
    generatedAt: now.toISOString(),
  }
}

export interface CompliancePatchInput {
  sraCheckedAt?: string | null
  piiExpiryDate?: string | null
  termsVersion?: string | null
  termsSignedAt?: string | null
}

type CompliancePatchParseResult =
  | { ok: true; patch: Record<string, string | null> }
  | { ok: false; message: string }

function isValidCalendarDate(s: string): boolean {
  if (!DATE_KEY_RE.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d, 12))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

function parseOptionalIsoOrDate(raw: unknown, fieldLabel: string): { ok: true; value: string | null } | { ok: false; message: string } {
  if (raw === null || raw === '') return { ok: true, value: null }
  if (typeof raw !== 'string') return { ok: false, message: `${fieldLabel} must be a valid date.` }
  const trimmed = raw.trim()
  if (!trimmed) return { ok: true, value: null }
  if (DATE_KEY_RE.test(trimmed)) {
    if (!isValidCalendarDate(trimmed)) return { ok: false, message: `${fieldLabel} is not a valid calendar date.` }
    return { ok: true, value: `${trimmed}T12:00:00.000Z` }
  }
  const parsed = new Date(trimmed)
  if (Number.isNaN(parsed.getTime())) return { ok: false, message: `${fieldLabel} is not a valid date.` }
  return { ok: true, value: parsed.toISOString() }
}

/** Validates PATCH /api/cockpit/firms/[id]/compliance/ payloads. */
export function parseCompliancePatch(body: unknown): CompliancePatchParseResult {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, message: 'The request body must be a JSON object.' }
  }
  const b = body as Record<string, unknown>
  const patch: Record<string, string | null> = {}

  if ('sraCheckedAt' in b) {
    const res = parseOptionalIsoOrDate(b.sraCheckedAt, 'SRA check date')
    if (!res.ok) return res
    patch.sra_checked_at = res.value
  }

  if ('piiExpiryDate' in b) {
    const raw = b.piiExpiryDate
    if (raw === null || raw === '') {
      patch.pii_expiry_date = null
    } else if (typeof raw === 'string' && isValidCalendarDate(raw.trim())) {
      patch.pii_expiry_date = raw.trim()
    } else {
      return { ok: false, message: 'Indemnity insurance expiry must be a valid YYYY-MM-DD date.' }
    }
  }

  if ('termsVersion' in b) {
    const raw = b.termsVersion
    if (raw === null || raw === '') {
      patch.terms_version = null
    } else if (typeof raw === 'string') {
      const trimmed = raw.trim()
      if (trimmed.length > 60) return { ok: false, message: 'Terms version must be 60 characters or fewer.' }
      patch.terms_version = trimmed || null
    } else {
      return { ok: false, message: 'Terms version must be text.' }
    }
  }

  if ('termsSignedAt' in b) {
    const res = parseOptionalIsoOrDate(b.termsSignedAt, 'Terms signed date')
    if (!res.ok) return res
    patch.terms_signed_at = res.value
  }

  if (Object.keys(patch).length === 0) {
    return { ok: false, message: 'Provide at least one compliance field to update.' }
  }

  return { ok: true, patch }
}
