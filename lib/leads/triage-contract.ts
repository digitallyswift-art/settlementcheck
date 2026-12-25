/**
 * SRA Solicitor Triage Contract & Intake Qualification Engine
 *
 * Implements deterministic qualification criteria for SRA-regulated employment solicitors:
 * 1. Continuous Service Tenure: Section 108 Employment Rights Act 1996 (2-year threshold)
 * 2. Statutory Legal Fee Contribution: Section 203(3) ERA 1996 (£350 - £750 + VAT benchmark)
 * 3. Limitation Period & Acas Early Conciliation: Section 111(2) ERA 1996 (6 months less 1 day from a
 *    termination on or after 1 October 2026, 3 months less 1 day if earlier; S.I. 2026/954)
 * 4. Document Readiness & Negotiation Stage Triage
 * 5. Structured CRM Ingestion Payloads (Clio & LEAP schemas)
 */

import { COMPENSATORY_AWARD_LIMIT_NI_2026_27, calculateTribunalDeadline, getUnfairDismissalRules } from '../statutory-rates'

// Enum names are historical: 'QUALIFIED_2_PLUS_YEARS' now means "has the ordinary unfair dismissal
// qualifying period" (6 months where the EDT is on or after 1 January 2027, 2 years before).
export type TenureClassification = 'UNDER_2_YEARS' | 'QUALIFIED_2_PLUS_YEARS'

export type LegalFeeStatus =
  | 'STANDARD_COVERED' // Employer contribution >= £500 + VAT
  | 'PARTIAL_COVERED'  // Employer contribution >= £350 and < £500 + VAT
  | 'MISSING_OR_ZERO'  // Employer contribution is £0 or omitted
  | 'UNSPECIFIED'      // Fee term not yet discussed

export type LimitationRisk =
  | 'URGENT_UNDER_30_DAYS' // 30 days or fewer left before the primary limitation date; immediate Acas notification required
  | 'STANDARD'             // More than 30 days left within the primary limitation period
  | 'OUT_OF_TIME_RISK'     // Primary limitation date passed (before any Acas extension); needs urgent review
  | 'ACTIVE_EMPLOYMENT'    // Still employed; limitation clock has not commenced

export type DocumentReadiness =
  | 'FORMAL_AGREEMENT_IN_HAND' // Draft settlement agreement received from HR
  | 'PROTECTED_OFFER_EMAIL'    // Verbal or email proposal under ERA 1996 s.111A
  | 'DISPUTE_OR_PIP'           // Ongoing performance plan or grievance, no offer yet
  | 'PRE_RESIGNATION'          // Considering resignation (constructive dismissal risk)
  | 'EXPLORATORY'              // General valuation check

export type MatterTier =
  | 'HIGH_VALUE_EXECUTIVE' // Salary >= £100k or offer >= £50k
  | 'STANDARD_COMPLEX'     // 2+ yrs tenure with discrimination or group redundancy
  | 'STANDARD_STATUTORY'   // Standard redundancy / mutual exit with fee contribution
  | 'TACTICAL_SUB_2_YEAR'  // Under 2 years tenure requiring Day-1 claim analysis

export interface SraLeadTriageInput {
  firstName: string
  email: string
  phone: string
  preferredContactTime?: 'Morning' | 'Afternoon' | 'Evening'
  postcode?: string
  postcodeRegion?: string
  salary?: number | null
  monthsService?: number | null
  offerAmount?: number | null
  verdict?: string | null
  disputeReason?: string | null
  hasDiscrimination?: boolean
  /** Northern Ireland has its own employment legislation. Defaults to 'GB'. */
  jurisdiction?: 'GB' | 'NI'
  documentReadiness?: DocumentReadiness
  employerLegalFeeOffered?: number | null
  terminationDate?: string | null
  isStillEmployed?: boolean
  assignedVariant?: string | null
  sourceUrl?: string | null
  /** Evaluation date for the limitation check; defaults to now. Used by tests. */
  asOf?: Date | string | null
}

export interface SraTriageDossier {
  triageId: string
  timestamp: string
  client: {
    firstName: string
    email: string
    phone: string
    postcode?: string
    postcodeRegion?: string
    preferredContactTime: 'Morning' | 'Afternoon' | 'Evening'
  }
  employment: {
    salary: number
    monthsService: number
    tenureYears: number
    tenureClassification: TenureClassification
    /** Ordinary unfair dismissal qualifying period applied (ERA 1996 s.108 as amended). */
    qualifyingPeriodMonths: number
    isStillEmployed: boolean
    disputeReason: string
    hasDiscrimination: boolean
  }
  commercialOffer: {
    offerAmount: number
    verdict: string
    legalFeeStatus: LegalFeeStatus
    employerLegalFeeOffered: number | null
    standardFeeBenchmark: string
  }
  regulatoryLimitation: {
    limitationRisk: LimitationRisk
    acasEarlyConciliationRequired: boolean
    statutoryDeadlineNotice: string
  }
  documentReadiness: DocumentReadiness
  matterTier: MatterTier
  sraComplianceNotes: string[]
  clioMatterPayload: Record<string, any>
  leapMatterPayload: Record<string, any>
}

/**
 * Deterministically evaluates an incoming lead against SRA regulatory standards.
 */
export function evaluateSraLeadTriage(input: SraLeadTriageInput): SraTriageDossier {
  const triageId = `SRA-TRG-${Date.now().toString(36).toUpperCase()}`
  const now = input.asOf ? new Date(input.asOf) : new Date()

  // 1. Employment & Tenure Evaluation
  const monthsService = Math.max(0, input.monthsService ?? 0)
  const serviceGiven = input.monthsService !== null && input.monthsService !== undefined
  const salary = Math.max(0, input.salary ?? 0)
  const tenureYears = Math.round((monthsService / 12) * 10) / 10
  // Any leaving date given (past or agreed future) is the best evidence of the effective date of termination.
  const udRules = getUnfairDismissalRules(input.terminationDate || null)
  const isNI = input.jurisdiction === 'NI'
  // NI: one year (ERO (NI) 1996 art 140). The Employment Rights Act 2025 changes do not apply there.
  const qualifyingPeriodMonths = isNI ? 12 : udRules.qualifyingMonths
  const tenureClassification: TenureClassification =
    monthsService >= qualifyingPeriodMonths ? 'QUALIFIED_2_PLUS_YEARS' : 'UNDER_2_YEARS'

  const disputeReason = input.disputeReason || 'not given'
  const hasDiscrimination = Boolean(input.hasDiscrimination)
  const isStillEmployed = input.isStillEmployed !== false // default true unless specified

  // 2. Commercial Offer & Legal Fee Evaluation
  const offerAmount = Math.max(0, input.offerAmount ?? 0)
  const verdict = input.verdict || 'unknown'
  const legalFeeOffered = input.employerLegalFeeOffered !== undefined && input.employerLegalFeeOffered !== null
    ? Math.max(0, input.employerLegalFeeOffered)
    : null // not recorded: never assume the customary contribution was offered
  const legalFeeText = legalFeeOffered === null ? 'not recorded' : `£${legalFeeOffered} + VAT`

  let legalFeeStatus: LegalFeeStatus = 'UNSPECIFIED'
  if (legalFeeOffered === null) {
    legalFeeStatus = 'UNSPECIFIED'
  } else if (legalFeeOffered >= 500) {
    legalFeeStatus = 'STANDARD_COVERED'
  } else if (legalFeeOffered >= 350) {
    legalFeeStatus = 'PARTIAL_COVERED'
  } else if (legalFeeOffered === 0) {
    legalFeeStatus = 'MISSING_OR_ZERO'
  }

  // 3. Limitation Timetable & Acas Conciliation
  let limitationRisk: LimitationRisk = isStillEmployed ? 'ACTIVE_EMPLOYMENT' : 'STANDARD'
  let statutoryDeadlineNotice =
    input.isStillEmployed === true
      ? 'Employment active: the statutory limitation clock (6 months less 1 day from termination) has not yet started.'
      : 'Employment status and termination date not captured: confirm with the client. The primary limitation date is 6 months less 1 day from a termination on or after 1 October 2026 (3 months less 1 day if earlier).'

  // NI time limits have not been verified for this project, so no date is given.
  if (isNI) {
    statutoryDeadlineNotice =
      'Northern Ireland matter: time limits are set by separate legislation. Confirm the limitation date directly.'
  } else if (!isStillEmployed && input.terminationDate) {
    const limit = calculateTribunalDeadline(input.terminationDate)
    if (limit) {
      const dayMs = 1000 * 60 * 60 * 24
      const todayLocal = new Date(now.getFullYear(), now.getMonth(), now.getDate())
      const daysLeft = Math.round((limit.deadline.getTime() - todayLocal.getTime()) / dayMs)
      const deadlineText = limit.deadline.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
      const ruleText = `${limit.months} months less 1 day${limit.regime === 'three_months_transitional' ? ', as termination was before 1 October 2026' : ''}`
      if (daysLeft < 0) {
        limitationRisk = 'OUT_OF_TIME_RISK'
        statutoryDeadlineNotice = `Primary limitation date passed on ${deadlineText} (${ruleText}), before any Acas early conciliation extension. Check whether Acas was contacted in time; urgent solicitor review required.`
      } else if (daysLeft <= 30) {
        limitationRisk = 'URGENT_UNDER_30_DAYS'
        statutoryDeadlineNotice = `${daysLeft} days left before the primary limitation date of ${deadlineText} (${ruleText}). Immediate Acas early conciliation notification recommended.`
      } else {
        limitationRisk = 'STANDARD'
        statutoryDeadlineNotice = `${daysLeft} days left before the primary limitation date of ${deadlineText} (${ruleText}).`
      }
    }
  }

  // 4. Document Readiness & Matter Tier
  const documentReadiness: DocumentReadiness = input.documentReadiness || 'FORMAL_AGREEMENT_IN_HAND'

  let matterTier: MatterTier = 'STANDARD_STATUTORY'
  if (salary >= 100000 || offerAmount >= 50000) {
    matterTier = 'HIGH_VALUE_EXECUTIVE'
  } else if (hasDiscrimination || disputeReason === 'redundancy_collective') {
    matterTier = 'STANDARD_COMPLEX'
  } else if (serviceGiven && tenureClassification === 'UNDER_2_YEARS') {
    matterTier = 'TACTICAL_SUB_2_YEAR'
  }

  // 5. SRA Regulatory Compliance Notes
  const sraComplianceNotes: string[] = [
    isNI
      ? 'Northern Ireland matter: the conditions for a valid settlement agreement are set by separate legislation. Confirm them directly.'
      : 'Section 203(3) ERA 1996: the employee must receive advice from a relevant independent adviser, who must be insured and identified in the agreement. An adviser certificate is common practice, not a statutory condition.',
    `Employer legal fee contribution: ${legalFeeText}. Employers typically contribute £350 to £750 + VAT on completion, but are not required to.`,
    isNI
      ? `Northern Ireland matter: the unfair dismissal qualifying period is 1 year (Employment Rights (NI) Order 1996 art 140; ${serviceGiven ? `${tenureYears} years service recorded` : 'length of service not given'}) and the compensatory award is capped at £${COMPENSATORY_AWARD_LIMIT_NI_2026_27.toLocaleString('en-GB')} (art 158). The Employment Rights Act 2025 changes do not apply.`
      : !serviceGiven
      ? 'Length of service not given: the unfair dismissal qualifying period (ERA 1996 s.108) has not been assessed.'
      : tenureClassification === 'QUALIFIED_2_PLUS_YEARS'
      ? `Ordinary unfair dismissal qualifying period met under ERA 1996 s.108 (${tenureYears} years service; ${qualifyingPeriodMonths === 6 ? '6 months where the EDT is on or after 1 January 2027' : '2 years for an EDT before 1 January 2027'}${udRules.assumed ? '; leaving date not given, so an EDT on or after 1 January 2027 was assumed' : ''}). Compensatory award: ${udRules.compensatoryCap === null ? 'uncapped (s.124 repealed for EDTs from 1 January 2027)' : `capped at £${udRules.compensatoryCap.toLocaleString('en-GB')} or 52 weeks' pay`}.`
      : `Below the ordinary unfair dismissal qualifying period (${tenureYears} years; ${qualifyingPeriodMonths} months required${udRules.assumed ? ', assuming an EDT on or after 1 January 2027 as no leaving date was given' : ''}). Ordinary unfair dismissal unavailable; negotiation relies on notice, process costs, or day-one protected rights.`,
    'HMRC Tax Allocation: ITEPA 2003 s.402D PENP notice pay must be partitioned from the Section 403 £30,000 exemption.',
  ]

  // 6. Clio / LEAP CRM Matter Payloads
  const clioMatterPayload = {
    matter: {
      name: `Settlement Agreement: ${input.firstName}`,
      description: `SRA Triage Record: ${triageId}
--------------------------------------------------
Tenure: ${serviceGiven ? `${tenureYears} years (${tenureClassification})` : 'Not given'}
Annual Salary: ${salary > 0 ? `£${salary.toLocaleString('en-GB')}` : 'Not given'}
Employer Offer: ${offerAmount > 0 ? `£${offerAmount.toLocaleString('en-GB')}` : 'None recorded'}
Legal Fee Status: ${legalFeeStatus} (${legalFeeText})
Dispute Context: ${disputeReason}
Limitation Status: ${limitationRisk}
Readiness: ${documentReadiness}
Triage Tier: ${matterTier}`,
      status: 'Open',
      client: {
        first_name: input.firstName,
        email: input.email,
        phone: input.phone,
      },
      custom_fields: {
        settlement_verdict: verdict,
        salary: salary,
        offer_amount: offerAmount,
        months_service: monthsService,
        legal_fee_offered: legalFeeOffered,
        tenure_classification: tenureClassification,
        triage_id: triageId,
      },
    },
  }

  const leapMatterPayload = {
    matterType: 'Employment Law / Settlement Agreement',
    clientDetails: {
      name: input.firstName,
      email: input.email,
      phone: input.phone,
      preferredContact: input.preferredContactTime || 'Morning',
    },
    matterSummary: {
      triageId,
      salary,
      monthsService,
      offerAmount,
      verdict,
      matterTier,
      tenureClassification,
      legalFeeStatus,
      limitationRisk,
    },
  }

  return {
    triageId,
    timestamp: now.toISOString(),
    client: {
      firstName: input.firstName,
      email: input.email,
      phone: input.phone,
      postcode: input.postcode,
      postcodeRegion: input.postcodeRegion,
      preferredContactTime: input.preferredContactTime || 'Morning',
    },
    employment: {
      salary,
      monthsService,
      tenureYears,
      tenureClassification,
      qualifyingPeriodMonths,
      isStillEmployed,
      disputeReason,
      hasDiscrimination,
    },
    commercialOffer: {
      offerAmount,
      verdict,
      legalFeeStatus,
      employerLegalFeeOffered: legalFeeOffered,
      standardFeeBenchmark: '£350 to £750 + VAT',
    },
    regulatoryLimitation: {
      limitationRisk,
      acasEarlyConciliationRequired: !isStillEmployed,
      statutoryDeadlineNotice,
    },
    documentReadiness,
    matterTier,
    sraComplianceNotes,
    clioMatterPayload,
    leapMatterPayload,
  }
}
