/**
 * The calculator answers behind an enquiry, stored in leads.benchmark_data.calc_inputs.
 *
 * Every solicitor-facing screen (portal, case file, dossier email) works out its figures from these,
 * so a firm sees the same minimum the employee saw. Missing answers stay null: never guess a salary,
 * length of service, reason or fee. Erasing a lead wipes benchmark_data, and these answers with it.
 */
import { getMinimumShortfall, getVerdict, type Verdict, type VerdictResult } from '@/lib/calculations'

export interface LeadCalcInputs {
  age: number | null
  reason: string | null
  discrimination: 'yes' | 'no' | 'not_sure' | null
  contractual_notice_weeks: number | null
  offer_includes_notice: boolean | null
  jurisdiction: 'GB' | 'NI' | null
}

/** Used only when age is missing. No redundancy multiplier changes until 41. Always say so on screen. */
export const ASSUMED_AGE = 40

function wholeNumber(value: unknown, min: number, max: number): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) && n >= min && n <= max ? Math.floor(n) : null
}

function reasonCode(value: unknown): string | null {
  const code = typeof value === 'string' ? value.trim().toLowerCase() : ''
  return /^[a-z][a-z_]{1,39}$/.test(code) ? code : null
}

/** Cleans untrusted answers from the browser. Returns null when nothing usable was sent. */
export function parseCalcInputs(raw: unknown): LeadCalcInputs | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const included = r.offer_includes_notice ?? r.offerIncludesNotice
  const discrimination = r.discrimination
  const inputs: LeadCalcInputs = {
    age: wholeNumber(r.age, 16, 90),
    reason: reasonCode(r.reason),
    discrimination:
      discrimination === 'yes' || discrimination === 'no' || discrimination === 'not_sure' ? discrimination : null,
    contractual_notice_weeks: wholeNumber(r.contractual_notice_weeks ?? r.contractualNotice, 0, 104),
    offer_includes_notice:
      included === true || included === 'true' ? true : included === false || included === 'false' ? false : null,
    jurisdiction: r.jurisdiction === 'GB' || r.jurisdiction === 'NI' ? r.jurisdiction : null,
  }
  return Object.values(inputs).some((v) => v !== null) ? inputs : null
}

/** Leads from before calc_inputs was added keep the results-page answers in their source link. */
function inputsFromSourceUrl(sourceUrl: unknown): LeadCalcInputs | null {
  if (typeof sourceUrl !== 'string' || !sourceUrl.includes('?')) return null
  return parseCalcInputs(Object.fromEntries(new URLSearchParams(sourceUrl.slice(sourceUrl.indexOf('?') + 1).split('#')[0])))
}

/**
 * True when any answer differs from the saved one, so a correction always reaches the solicitor.
 * An answer that was never saved is not a change, except notice on top, which was assumed included.
 */
export function calcInputsChanged(saved: LeadCalcInputs | null, current: LeadCalcInputs | null): boolean {
  if (!current) return false
  if ((saved?.offer_includes_notice ?? true) !== (current.offer_includes_notice ?? true)) return true
  if (!saved) return false
  return (Object.keys(saved) as Array<keyof LeadCalcInputs>).some(
    (key) => saved[key] !== null && current[key] !== null && saved[key] !== current[key]
  )
}

/** Adds the saved answers to a results link, so a returning employee sees the same figures. */
export function addCalcInputsToParams(params: URLSearchParams, inputs: LeadCalcInputs | null): void {
  if (!inputs) return
  if (inputs.age !== null) params.set('age', String(inputs.age))
  if (inputs.reason) params.set('reason', inputs.reason)
  if (inputs.discrimination) params.set('discrimination', inputs.discrimination)
  if (inputs.contractual_notice_weeks !== null) params.set('contractualNotice', String(inputs.contractual_notice_weeks))
  if (inputs.offer_includes_notice !== null) params.set('offerIncludesNotice', String(inputs.offer_includes_notice))
  if (inputs.jurisdiction) params.set('jurisdiction', inputs.jurisdiction)
}

export type MatterReason =
  | 'redundancy'
  | 'redundancy_collective'
  | 'pip'
  | 'constructive_dismissal'
  | 'discrimination'
  | 'unfair_dismissal'
  | 'other'

/** An unknown reason is 'other', never 'redundancy': that would add redundancy pay nobody may be owed. */
export function toMatterReason(reason: string | null | undefined): MatterReason {
  const r = String(reason || '').trim().toLowerCase()
  if (r === 'redundancy' || r === 'redundancy_individual') return 'redundancy'
  if (r === 'redundancy_collective') return 'redundancy_collective'
  if (r === 'pip' || r === 'performance') return 'pip'
  if (r === 'constructive' || r === 'constructive_dismissal') return 'constructive_dismissal'
  if (r === 'discrimination') return 'discrimination'
  if (r === 'dismissal' || r === 'unfair_dismissal') return 'unfair_dismissal'
  return 'other'
}

export interface LeadFigures {
  salary: number | null
  months: number | null
  age: number | null
  offer: number
  reason: string | null
  isDiscrimination: boolean
  offerIncludesNotice: boolean
  contractualNoticeWeeks: number
  jurisdiction: 'GB' | 'NI'
  /** Null when salary or length of service is missing: show "Not calculated", never a guess. */
  result: VerdictResult | null
  shortfall: number
  /** True when age was not given and redundancy pay, which depends on it, is included. */
  redundancyAssumesAge: boolean
  /** True when there is an offer but nobody recorded whether notice pay is on top. It is treated as included. */
  noticeAssumed: boolean
}

/** Reads a lead row and calculates its figures. The only place solicitor-facing screens should do this. */
export function getLeadFigures(lead: Record<string, any>): LeadFigures {
  const bd = lead.benchmark_data && typeof lead.benchmark_data === 'object' ? lead.benchmark_data : {}
  const inputs = parseCalcInputs(bd.calc_inputs) ?? inputsFromSourceUrl(lead.source_url)

  const salaryNum = Number(lead.salary)
  const salary = Number.isFinite(salaryNum) && salaryNum > 0 ? salaryNum : null
  const months =
    wholeNumber(lead.months_service, 0, 1200) ??
    (typeof lead.years_service === 'number' || typeof lead.years_service === 'string'
      ? wholeNumber(Number(lead.years_service || NaN) * 12, 0, 1200)
      : null)
  const offerNum = Number(lead.offer_amount)
  const offer = Number.isFinite(offerNum) && offerNum > 0 ? offerNum : 0
  const age = inputs?.age ?? wholeNumber(lead.age, 16, 90)
  // Older leads have no calc_inputs. Their reason survives only in the email snapshot.
  const reason =
    inputs?.reason ??
    reasonCode(lead.dispute_category) ??
    reasonCode(lead.reason) ??
    reasonCode(bd.dossier_snapshot?.disputeReason)
  const isDiscrimination =
    inputs?.discrimination === 'yes' ||
    lead.discrimination_flag === true ||
    lead.discrimination === true ||
    lead.discrimination === 'yes' ||
    bd.dossier_snapshot?.hasDiscrimination === true ||
    reason === 'discrimination'
  const offerIncludesNotice = inputs?.offer_includes_notice ?? true
  const contractualNoticeWeeks = inputs?.contractual_notice_weeks ?? 0
  const jurisdiction = inputs?.jurisdiction ?? 'GB'

  const result =
    salary !== null && months !== null
      ? getVerdict(
          salary,
          months,
          age ?? ASSUMED_AGE,
          offer,
          reason === 'redundancy_individual' ? 'redundancy' : reason ?? 'other',
          isDiscrimination ? 'yes' : 'no',
          contractualNoticeWeeks,
          jurisdiction,
          offerIncludesNotice
        )
      : null

  return {
    salary,
    months,
    age,
    offer,
    reason,
    isDiscrimination,
    offerIncludesNotice,
    contractualNoticeWeeks,
    jurisdiction,
    result,
    shortfall: result && offer > 0 ? getMinimumShortfall(result) : 0,
    redundancyAssumesAge: age === null && (result?.redundancy ?? 0) > 0,
    noticeAssumed: offer > 0 && inputs?.offer_includes_notice == null,
  }
}

export type StrategicVerdict =
  | 'CRITICAL_STATUTORY_DEFICIT'
  | 'BELOW_MARKET_BENCHMARK'
  | 'FAIR_MARKET_RANGE'
  | 'ABOVE_MARKET_STANDARD'

/** The employee's own result in solicitor wording. Never a second opinion that could contradict it. */
export function toStrategicVerdict(verdict: Verdict): StrategicVerdict {
  return {
    BELOW_MINIMUM: 'CRITICAL_STATUTORY_DEFICIT',
    BELOW_TYPICAL: 'BELOW_MARKET_BENCHMARK',
    WITHIN_RANGE: 'FAIR_MARKET_RANGE',
    ABOVE_TYPICAL: 'ABOVE_MARKET_STANDARD',
  }[verdict] as StrategicVerdict
}

/** The figures quoted in the solicitor email. Rebuilt for every email, never reused from an old one. */
export function getEmailFigures(figures: LeadFigures) {
  return {
    strategicVerdict: figures.result && figures.offer > 0 ? toStrategicVerdict(figures.result.verdict) : null,
    statutoryMinimum: figures.result?.minimum ?? null,
    statutoryShortfallDelta: figures.shortfall,
    noticePaidOnTop: figures.offerIncludesNotice ? null : figures.result?.pilon ?? null,
    redundancyAssumesAge: figures.redundancyAssumesAge,
    noticeAssumed: figures.noticeAssumed,
  }
}

/** The case file's input for one lead, shared by the intake and the portal. */
export function getDossierFigures(figures: LeadFigures) {
  return {
    salary: figures.salary ?? 0,
    yearsOfService: Math.floor((figures.months ?? 0) / 12),
    monthsOfService: figures.months ?? undefined,
    serviceMissing: figures.months === null,
    figuresMissing: figures.result === null,
    age: figures.age ?? ASSUMED_AGE,
    ageAssumed: figures.age === null,
    employerOffer: figures.offer,
    offerIncludesNotice: figures.offerIncludesNotice,
    noticeAssumed: figures.noticeAssumed,
    noticeWeeks: figures.contractualNoticeWeeks,
    jurisdiction: figures.jurisdiction,
    disputeReason: toMatterReason(figures.reason),
    isDiscrimination: figures.isDiscrimination,
  }
}
