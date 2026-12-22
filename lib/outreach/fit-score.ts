/**
 * Solicitor outreach, Phase 1: eligibility and fit score for a prospect firm.
 * Pure: no database, no network. Every point has a plain-English reason, so the owner can see
 * why a firm ranks where it does (docs/solicitor-outreach-plan.md, step 2).
 *
 * Eligibility rules (who may be emailed at all):
 * - PECR: only corporate subscribers (companies, LLPs, licensed bodies/ABSs). Sole practices and
 *   traditional partnerships count as individuals and need prior consent, so they are excluded.
 * - SRA: the firm must be authorised, in England and Wales.
 * - Firms known to act only for employers are excluded.
 * - Addresses or domains on the permanent suppression list are excluded.
 */

export type LegalForm = 'company' | 'llp' | 'abs' | 'partnership' | 'sole_practice' | 'unknown'
export type FirmSize = 'small' | 'medium' | 'large' | 'unknown'

export interface ProspectInput {
  firmName: string
  legalForm: LegalForm
  /** True only when the SRA record shows the firm as currently authorised. */
  sraAuthorised: boolean
  /** True when the firm practises in England and Wales. */
  englandAndWales: boolean
  /** null when the firm's website has not been checked yet. */
  actsForEmployees: boolean | null
  /** null when not checked. True if the site has a settlement agreement page or a fixed fee. */
  hasSettlementOffer: boolean | null
  firmSize: FirmSize
  /** null when unknown. False means the SRA watchdog found no live issue. */
  hasLiveSraIssue: boolean | null
  region: string | null
  /** Verified, consented enquiries from this region in the last 90 days (from `leads`). */
  regionEnquiries90d: number
  /** True when the contact address or its domain is on the suppression list. */
  suppressed: boolean
}

export interface FitResult {
  eligible: boolean
  ineligibleReason: string | null
  score: number
  reasons: string[]
  shortlisted: boolean
}

export const SHORTLIST_THRESHOLD = 60
export const MIN_REGION_COUNT_TO_STATE = 3
const ELIGIBLE_FORMS: readonly LegalForm[] = ['company', 'llp', 'abs']

export const POINTS = {
  regionDemandMax: 30,
  regionDemandPerEnquiry: 3,
  actsForEmployees: 25,
  settlementOffer: 20,
  smallOrMedium: 10,
  noLiveSraIssue: 15,
} as const

export function checkEligibility(p: ProspectInput): { eligible: boolean; reason: string | null } {
  if (p.suppressed) return { eligible: false, reason: 'On the do-not-contact list.' }
  if (!p.sraAuthorised) return { eligible: false, reason: 'Not currently authorised by the SRA.' }
  if (!p.englandAndWales) return { eligible: false, reason: 'Does not practise in England and Wales.' }
  if (p.legalForm === 'sole_practice' || p.legalForm === 'partnership') {
    return {
      eligible: false,
      reason: 'Sole practice or partnership: counts as an individual under PECR, so it needs consent before any email.',
    }
  }
  if (!ELIGIBLE_FORMS.includes(p.legalForm)) {
    return { eligible: false, reason: 'Organisation type unknown: check the SRA record by hand.' }
  }
  if (p.actsForEmployees === false) return { eligible: false, reason: 'Acts for employers only.' }
  return { eligible: true, reason: null }
}

function regionDemandPoints(count: number): number {
  const n = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0
  return Math.min(POINTS.regionDemandMax, n * POINTS.regionDemandPerEnquiry)
}

export function scoreProspect(p: ProspectInput): FitResult {
  const elig = checkEligibility(p)
  const reasons: string[] = []
  let score = 0

  const demand = regionDemandPoints(p.regionEnquiries90d)
  if (demand > 0) {
    score += demand
    const region = p.region?.trim() || 'this region'
    reasons.push(
      p.regionEnquiries90d >= MIN_REGION_COUNT_TO_STATE
        ? `+${demand}: ${Math.floor(p.regionEnquiries90d)} enquiries from ${region} in the last 90 days.`
        : `+${demand}: fewer than ${MIN_REGION_COUNT_TO_STATE} enquiries from ${region} in the last 90 days.`
    )
  } else {
    reasons.push('+0: no recent enquiries from this region.')
  }

  if (p.actsForEmployees === true) {
    score += POINTS.actsForEmployees
    reasons.push(`+${POINTS.actsForEmployees}: acts for employees.`)
  } else if (p.actsForEmployees === null) {
    reasons.push('+0: not yet checked whether it acts for employees.')
  }

  if (p.hasSettlementOffer === true) {
    score += POINTS.settlementOffer
    reasons.push(`+${POINTS.settlementOffer}: has a settlement agreement page or a fixed fee.`)
  } else if (p.hasSettlementOffer === null) {
    reasons.push('+0: settlement agreement page not yet checked.')
  }

  if (p.firmSize === 'small' || p.firmSize === 'medium') {
    score += POINTS.smallOrMedium
    reasons.push(`+${POINTS.smallOrMedium}: small or medium firm.`)
  }

  if (p.hasLiveSraIssue === false) {
    score += POINTS.noLiveSraIssue
    reasons.push(`+${POINTS.noLiveSraIssue}: no live SRA issue.`)
  } else if (p.hasLiveSraIssue === true) {
    reasons.push('+0: the SRA watchdog reports a live issue.')
  } else {
    reasons.push('+0: SRA watchdog check not yet run.')
  }

  score = Math.max(0, Math.min(100, score))
  return {
    eligible: elig.eligible,
    ineligibleReason: elig.reason,
    score,
    reasons,
    shortlisted: elig.eligible && score >= SHORTLIST_THRESHOLD,
  }
}

/** The daily list: eligible firms at or above the threshold, best first, then by name. */
export function buildShortlist<T extends { prospect: ProspectInput }>(
  items: T[],
  limit = 20
): Array<T & { result: FitResult }> {
  const cap = Number.isInteger(limit) && limit > 0 ? limit : 20
  return items
    .map((item) => ({ ...item, result: scoreProspect(item.prospect) }))
    .filter((x) => x.result.shortlisted)
    .sort((a, b) => b.result.score - a.result.score || a.prospect.firmName.localeCompare(b.prospect.firmName))
    .slice(0, cap)
}
