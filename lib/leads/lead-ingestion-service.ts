import { supabase } from '@/lib/supabase'
import { resend } from '@/lib/resend'
import {
  evaluateSraLeadTriage,
  SraLeadTriageInput,
  SraTriageDossier,
  DocumentReadiness,
} from '@/lib/leads/triage-contract'
import { AgenticOrchestrator } from '@/lib/agentic-engine'
import { escapeHtml, isSafeIdentifier } from '@/lib/security/html-sanitizer'
import { generateLeadRevisitToken } from '@/lib/security/otp-tokens'
import { buildTrackedUrl, guideUtmContent } from '@/lib/utm'
import { getUnfairDismissalRules } from '@/lib/statutory-rates'
import { formatHoldEnd } from '@/lib/leads/claim-hold'
import { UNRECORDED_CONSENT_VERSION, withConsentVersion } from '@/lib/leads/consent-version'
import { addCalcInputsToParams, getDossierFigures, getEmailFigures, getLeadFigures, parseCalcInputs } from '@/lib/leads/calc-inputs'

export interface UnifiedLeadInput {
  firstName?: string
  first_name?: string
  lastName?: string
  last_name?: string
  email: string
  phone?: string | null
  contactTime?: string
  contact_time?: string
  verdict?: string | null
  offerAmount?: number | string | null
  offer_amount?: number | string | null
  salary?: number | string | null
  monthsService?: number | string | null
  months_service?: number | string | null
  age?: number | string | null
  /** The calculator answers behind the enquiry (lib/leads/calc-inputs.ts). Cleaned before use. */
  calcInputs?: unknown
  consent?: boolean
  gdprConsent?: boolean
  gdpr_consent?: boolean
  postcode?: string | null
  postcodeRegion?: string | null
  postcode_region?: string | null
  postcodeLat?: number | null
  postcode_lat?: number | null
  postcodeLng?: number | null
  postcode_lng?: number | null
  partnerId?: string | null
  partner_id?: string | null
  /** Consent wording version for the form this lead came from (lib/leads/consent-version.ts). */
  consentVersion?: string
  sourceUrl?: string | null
  source_url?: string | null
  benchmarkData?: any
  benchmark_data?: any
  disputeReason?: string | null
  hasDiscrimination?: boolean
  documentReadiness?: DocumentReadiness
  emailVerified?: boolean
  email_verified?: boolean
  signingUrgency?: string | null
  intakeStage?: string | null
  leadId?: string | null
  isTest?: boolean
}

export interface UnifiedLeadResult {
  success: boolean
  triageId: string
  leadId?: string
  phoneProvided: boolean
  dbPersisted: boolean
  isTest: boolean
  dbError?: string | null
  droppedColumns?: string[]
  persistedColumns?: string[]
  triage: SraTriageDossier
  clioPayload?: any
  leapPayload?: any
  partnerVerified?: boolean
  partnerFirmName?: string
}

export interface PartnerVerificationResult {
  verified: boolean
  firmName?: string
  targetEmail?: string
}

/**
 * Validates partner_id against the SRA solicitor panel and applications.
 * Gracefully falls back to unverified queue so NO lead is ever dropped.
 */
export async function verifyPartnerId(partnerId: string | null | undefined): Promise<PartnerVerificationResult> {
  if (!partnerId || typeof partnerId !== 'string' || !isSafeIdentifier(partnerId)) {
    return { verified: false }
  }

  const cleanPartnerId = partnerId.trim()

  try {
    // 1. Check active solicitor_panel
    const { data: panelData } = await supabase
      .from('solicitor_panel')
      .select('id, firm_name, email, status')
      .or(`id.eq.${cleanPartnerId},sra_number.eq.${cleanPartnerId}`)
      .limit(1)
      .maybeSingle()

    if (panelData && panelData.status !== 'suspended') {
      return {
        verified: true,
        firmName: panelData.firm_name,
        targetEmail: panelData.email,
      }
    }

    // 2. Fallback check in solicitor_applications
    const { data: appData } = await supabase
      .from('solicitor_applications')
      .select('id, firm_name, email')
      .eq('id', cleanPartnerId)
      .limit(1)
      .maybeSingle()

    if (appData && appData.email) {
      return {
        verified: true,
        firmName: appData.firm_name,
        targetEmail: appData.email,
      }
    }
  } catch (err) {
    console.warn('Partner lookup error (falling back to unverified):', err)
  }

  // Graceful fallback: lead will still be accepted into unverified intake queue
  return { verified: false }
}

interface EmailGuideLink {
  kicker: string
  title: string
  summary: string
  path: string
  iconFile: string
}

export function selectRecommendedGuides(params: {
  disputeReason?: string | null
  verdict?: string | null
  hasDiscrimination?: boolean | null
  salaryNum?: number | null
}): EmailGuideLink[] {
  const { disputeReason, verdict, hasDiscrimination, salaryNum } = params
  const guides: EmailGuideLink[] = []

  // 1. Situation-specific guide
  if (hasDiscrimination) {
    guides.push({
      kicker: 'Your situation',
      title: 'Discrimination settlement agreements',
      summary: 'How injury to feelings (Vento bands) and discrimination claims affect payout leverage.',
      path: '/guides/discrimination-settlement-agreements/',
      iconFile: 'guide-situation.png',
    })
  } else if (disputeReason === 'redundancy_collective') {
    guides.push({
      kicker: 'Your situation',
      title: 'Protective awards & collective redundancy',
      summary: 'What happens if your employer skips the 30- or 45-day collective consultation.',
      path: '/guides/protective-award/',
      iconFile: 'guide-situation.png',
    })
  } else if (disputeReason === 'redundancy') {
    guides.push({
      kicker: 'Your situation',
      title: 'Redundancy vs settlement agreement',
      summary: 'Why statutory redundancy is only the floor and what extras you can ask for.',
      path: '/guides/redundancy-vs-settlement-agreement/',
      iconFile: 'guide-situation.png',
    })
  } else if (disputeReason === 'constructive') {
    guides.push({
      kicker: 'Your situation',
      title: 'Constructive dismissal settlement agreements',
      summary: 'Key evidence, grievance timing, and how resignation risk affects your terms.',
      path: '/guides/constructive-dismissal-settlement-agreements/',
      iconFile: 'guide-situation.png',
    })
  } else if (disputeReason === 'dismissal') {
    guides.push({
      kicker: 'Your situation',
      title: 'Unfair dismissal settlement agreements',
      summary: 'How tribunal compensation caps and notice pay shape a fair exit package.',
      path: '/guides/unfair-dismissal-settlement-agreements/',
      iconFile: 'guide-situation.png',
    })
  } else if (disputeReason === 'resignation' || disputeReason === 'mutual') {
    guides.push({
      kicker: 'Your situation',
      title: 'Protected conversations & without prejudice',
      summary: 'What your employer can and cannot say when proposing a mutual exit.',
      path: '/guides/protected-conversations-without-prejudice/',
      iconFile: 'guide-situation.png',
    })
  } else {
    guides.push({
      kicker: 'Your situation',
      title: 'What is a fair settlement agreement?',
      summary: 'The core financial and non-financial terms every UK agreement should cover.',
      path: '/guides/what-is-a-fair-settlement-agreement/',
      iconFile: 'guide-situation.png',
    })
  }

  // 2. Offer / salary-calibrated guide
  if (verdict === 'BELOW_MINIMUM' || verdict === 'BELOW_TYPICAL') {
    guides.push({
      kicker: 'Offer strategy',
      title: 'How to negotiate a settlement agreement',
      summary: 'Practical counter-offer steps when your initial offer sits below benchmark.',
      path: '/guides/how-to-negotiate-a-settlement-agreement/',
      iconFile: 'guide-negotiate.png',
    })
  } else if (salaryNum != null && salaryNum >= 100000) {
    guides.push({
      kicker: 'Senior exit',
      title: 'Executive settlement agreements',
      summary: 'Bonus, LTIP, garden leave, and restrictive covenant points for senior exits.',
      path: '/guides/executive-settlement-agreements/',
      iconFile: 'guide-negotiate.png',
    })
  } else {
    guides.push({
      kicker: 'Offer check',
      title: 'Is my settlement offer fair?',
      summary: 'How to weigh tax-free lump sums, notice pay, and reference terms.',
      path: '/guides/is-my-settlement-offer-fair/',
      iconFile: 'guide-negotiate.png',
    })
  }

  // 3. Universal call-prep guide (tax split)
  const taxGuide: EmailGuideLink = {
    kicker: 'Tax exemption',
    title: 'The £30,000 tax-free settlement rule',
    summary: 'How termination payments are separated from taxable notice pay (PILON).',
    path: '/guides/tax-free-settlement-30000/',
    iconFile: 'guide-tax.png',
  }
  if (!guides.some((g) => g.path === taxGuide.path)) {
    guides.push(taxGuide)
  }

  return guides.slice(0, 3)
}

export interface ConflictCheckDetails {
  employer_name?: string
  signing_deadline?: string
  has_draft_agreement?: boolean
  skipped?: boolean
}

/** Employment status and leaving date given in the optional post-submit question. */
export interface LimitationCheckDetails {
  employment_status?: 'still_employed' | 'ended'
  termination_date?: string
}

export interface PreFlightDossierEmailSummary {
  dossierId: string
  /** Null when salary or length of service was not given, or after a recalculation. */
  strategicVerdict: string | null
  statutoryMinimum: number | null
  /** Set when notice pay is paid on top of the offer. */
  noticePaidOnTop?: number | null
  redundancyAssumesAge?: boolean
  noticeAssumed?: boolean
  statutoryShortfallDelta: number
  captiveSteeringSeverity: string
  s203RedFlagCount: number
  matchedFirmId?: string | null
  matchedFirmName?: string | null
  lockExpiresAt?: string | null
}

export interface SolicitorDossierEmailParams {
  leadId?: string
  displayName: string
  normalizedEmail: string
  rawPhone: string
  safeContactTime: string
  postcode: string | null
  postcodeRegion: string | null
  salaryNum: number | null
  offerNum: number | null
  monthsNum: number | null
  triage: SraTriageDossier
  partnerCheck: { verified: boolean; firmName?: string; targetEmail?: string }
  conflictCheck?: ConflictCheckDetails | null
  limitationCheck?: LimitationCheckDetails | null
  preFlightSummary?: PreFlightDossierEmailSummary | null
  scheduledAt?: string
  inReplyToMessageId?: string
  messageId?: string
  isUpdateReply?: boolean
}

const DEADLINE_LABELS: Record<string, string> = {
  within_48h: 'Within 48 hours',
  this_week: 'This week',
  ten_plus_days: '10+ days',
  no_deadline: 'No deadline yet',
}

const DISPUTE_LABELS: Record<string, string> = {
  redundancy: 'Redundancy',
  redundancy_individual: 'Individual redundancy',
  redundancy_collective: 'Collective redundancy',
  dismissal: 'Dismissal / performance',
  performance: 'Performance / capability',
  pip: 'PIP exit',
  constructive: 'Constructive dismissal',
  discrimination: 'Discrimination / grievance',
  executive: 'Executive exit',
  mutual: 'Mutual agreement',
  resignation: 'Resignation',
  unsure: 'Settlement offer review',
}

const EMAIL_SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
const EMAIL_SERIF = "Georgia, 'Times New Roman', serif"
const EMAIL_MONO = "'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace"

export function buildSolicitorDossierEmail(
  params: SolicitorDossierEmailParams & {
    disputeReason?: string | null
    hasDiscrimination?: boolean
  }
) {
  const {
    leadId,
    displayName,
    normalizedEmail,
    rawPhone,
    safeContactTime,
    postcode,
    postcodeRegion,
    salaryNum,
    offerNum,
    monthsNum,
    triage,
    partnerCheck,
    conflictCheck,
    preFlightSummary,
    inReplyToMessageId,
    messageId,
    isUpdateReply,
    disputeReason,
    hasDiscrimination,
  } = params

  const resolvedMessageId =
    messageId || `<lead-${leadId || triage.triageId}@settlementcheck.co.uk>`

  const verdictLabel: Record<string, string> = {
    BELOW_MINIMUM: 'Below calculated minimum',
    BELOW_TYPICAL: 'Below illustrative UK range',
    WITHIN_RANGE: 'Within illustrative UK range',
    ABOVE_TYPICAL: 'Above illustrative UK range',
  }
  const offerFormatted = offerNum != null ? `£${Number(offerNum).toLocaleString('en-GB')}` : 'Not provided'
  const salaryFormatted = salaryNum != null ? `£${Number(salaryNum).toLocaleString('en-GB')}` : 'Not provided'
  const serviceYears = monthsNum != null ? `${Math.floor(monthsNum / 12)}y ${monthsNum % 12}m` : 'Not provided'
  const qualifyingMonths = triage.employment.qualifyingPeriodMonths ?? getUnfairDismissalRules().qualifyingMonths
  const tenurePlain =
    monthsNum == null
      ? 'Not given. Unfair dismissal qualifying period not assessed'
      : triage.employment.tenureClassification === 'QUALIFIED_2_PLUS_YEARS'
      ? `${serviceYears} (${triage.employment.tenureYears} yrs), meets the ${qualifyingMonths}-month unfair dismissal qualifying period`
      : `${serviceYears} (${triage.employment.tenureYears} yrs), under the ${qualifyingMonths}-month unfair dismissal qualifying period (statutory notice, discrimination, and day-one rights apply)`

  const firmLabel = partnerCheck.verified && partnerCheck.firmName
    ? ` [Partner: ${partnerCheck.firmName}]`
    : ''

  const phoneDisplay = rawPhone || 'Not provided (Email preferred)'
  const preferredContactDisplay = rawPhone ? `${safeContactTime} (Phone)` : 'Email only'

  const disputeText = disputeReason
    ? (DISPUTE_LABELS[disputeReason] || disputeReason)
    : 'Settlement offer review'
  const exitContext = hasDiscrimination
    ? `${disputeText} (Discrimination flagged)`
    : disputeText

  const employerDisplay = conflictCheck?.employer_name?.trim()
    ? conflictCheck.employer_name.trim()
    : 'Not provided (solicitor to confirm on first call)'
  const deadlineDisplay = conflictCheck?.signing_deadline
    ? (DEADLINE_LABELS[conflictCheck.signing_deadline] || conflictCheck.signing_deadline)
    : 'Not provided'
  const draftDisplay =
    conflictCheck?.has_draft_agreement === true
      ? 'Yes (holds draft agreement)'
      : conflictCheck?.has_draft_agreement === false
        ? 'No'
        : 'Not specified'

  const limitationCheck = params.limitationCheck ?? null
  const NOT_ANSWERED =
    'Not provided yet. Asked as an optional question after submission; if the employee answers, an update follows in this thread. Otherwise confirm on your first call.'
  const employmentStatusDisplay =
    limitationCheck?.employment_status === 'still_employed'
      ? 'Still employed'
      : limitationCheck?.employment_status === 'ended'
        ? 'Employment ended, or leaving date agreed'
        : NOT_ANSWERED
  const leavingDateDisplay =
    limitationCheck?.employment_status === 'still_employed'
      ? 'Not applicable (still employed)'
      : limitationCheck?.employment_status === 'ended' && limitationCheck.termination_date
        ? (() => {
            const [y, m, d] = limitationCheck.termination_date.split('-').map(Number)
            return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
              timeZone: 'UTC',
            })
          })()
        : limitationCheck?.employment_status === 'ended'
          ? 'Not provided (confirm on first call)'
          : 'Not provided yet'

  const baseSubject = `[${triage.matterTier}]${firmLabel} ${displayName} • SRA Triage (${triage.triageId})`
  const subject = isUpdateReply ? `Re: ${baseSubject}` : baseSubject

  const headers: Record<string, string> = {
    'Message-ID': isUpdateReply
      ? `<lead-${leadId || triage.triageId}-update-${Date.now()}@settlementcheck.co.uk>`
      : resolvedMessageId,
  }
  if (isUpdateReply && inReplyToMessageId) {
    headers['In-Reply-To'] = inReplyToMessageId
    headers['References'] = inReplyToMessageId
  }

  const verdictSummary = verdictLabel[triage.commercialOffer.verdict] ?? triage.commercialOffer.verdict
  const noticeOnTop = preFlightSummary?.noticePaidOnTop
  const offerDisplay =
    offerNum != null && offerNum > 0
      ? `${offerFormatted}${noticeOnTop ? ` plus £${Math.round(noticeOnTop).toLocaleString('en-GB')} notice pay on top` : preFlightSummary?.noticeAssumed ? ' (assumed to include notice pay, as this was not recorded)' : ''}`
      : 'No offer recorded'
  const feeDisplay =
    triage.commercialOffer.employerLegalFeeOffered == null
      ? `Not recorded (typical contribution ${triage.commercialOffer.standardFeeBenchmark})`
      : `£${triage.commercialOffer.employerLegalFeeOffered} + VAT offered`
  const tenSecondBrief =
    offerNum != null && offerNum > 0
      ? `${displayName} has ${offerDisplay} offered on a ${salaryFormatted} salary (${serviceYears} service). ${verdictSummary}.`
      : `${displayName} has no offer recorded. Salary: ${salaryFormatted}. Service: ${serviceYears}.`

  const strategicVerdictMap: Record<string, string> = {
    CRITICAL_STATUTORY_DEFICIT: 'Below statutory minimum floor',
    BELOW_MARKET_BENCHMARK: 'Below illustrative UK range',
    FAIR_MARKET_RANGE: 'Within illustrative UK range',
    ABOVE_MARKET_STANDARD: 'Above illustrative UK range',
  }
  const statutoryFloorFormatted = preFlightSummary && preFlightSummary.statutoryMinimum !== null
    ? `£${Math.round(preFlightSummary.statutoryMinimum).toLocaleString('en-GB')}${
        preFlightSummary.statutoryShortfallDelta > 0
          ? ` (£${Math.round(preFlightSummary.statutoryShortfallDelta).toLocaleString('en-GB')} shortfall)`
          : ''
      }${preFlightSummary.redundancyAssumesAge ? '. Age not given: redundancy pay assumes age 40' : ''}`
    : null
  const strategicVerdictFormatted = preFlightSummary?.strategicVerdict && offerNum != null && offerNum > 0
    ? strategicVerdictMap[preFlightSummary.strategicVerdict] || preFlightSummary.strategicVerdict
    : null
  const captiveSteeringFormatted = preFlightSummary
    ? preFlightSummary.captiveSteeringSeverity === 'none'
      ? 'None flagged'
      : `${preFlightSummary.captiveSteeringSeverity.charAt(0).toUpperCase()}${preFlightSummary.captiveSteeringSeverity.slice(1)} steering risk`
    : null
  const territoryLockFormatted =
    preFlightSummary && preFlightSummary.matchedFirmName
      ? `${preFlightSummary.matchedFirmName}${
          preFlightSummary.lockExpiresAt
            ? ` (held until ${formatHoldEnd(new Date(preFlightSummary.lockExpiresAt))} UK time)`
            : ''
        }`
      : null

  const preFlightTextLines = preFlightSummary
    ? [
        ...(statutoryFloorFormatted ? [`Notice and Redundancy Minimum: ${statutoryFloorFormatted}`] : []),
        ...(strategicVerdictFormatted ? [`Pre-Flight Assessment: ${strategicVerdictFormatted}`] : []),
        ...(captiveSteeringFormatted ? [`Captive Steering Check: ${captiveSteeringFormatted}`] : []),
        `S.203 Clause Flags: ${preFlightSummary.s203RedFlagCount} item(s)`,
        ...(territoryLockFormatted ? [`Territorial Panel Match: ${territoryLockFormatted}`] : []),
      ]
    : []

  const preFlightHtmlRows = preFlightSummary
    ? `
                ${statutoryFloorFormatted ? `<tr>
                  <td style="padding: 8px 0; color: #5B6577; border-top: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">Notice and redundancy minimum</td>
                  <td style="padding: 8px 0; color: #0B1F3A; font-weight: 600; border-top: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">${escapeHtml(statutoryFloorFormatted)}</td>
                </tr>` : ''}
                ${strategicVerdictFormatted ? `<tr>
                  <td style="padding: 8px 0; color: #5B6577; border-top: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">Pre-flight assessment</td>
                  <td style="padding: 8px 0; color: #0B1F3A; font-weight: 500; border-top: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">${escapeHtml(strategicVerdictFormatted)}</td>
                </tr>` : ''}
                <tr>
                  <td style="padding: 8px 0; color: #5B6577; border-top: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">S.203 &amp; steering check</td>
                  <td style="padding: 8px 0; color: #0B1F3A; font-weight: 500; border-top: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">${escapeHtml(`${preFlightSummary.s203RedFlagCount} clause flag(s) | ${captiveSteeringFormatted || 'None flagged'}`)}</td>
                </tr>
                ${territoryLockFormatted ? `<tr>
                  <td style="padding: 8px 0; color: #5B6577; border-top: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">Territory routing</td>
                  <td style="padding: 8px 0; color: #0B1F3A; font-weight: 500; border-top: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">${escapeHtml(territoryLockFormatted)}</td>
                </tr>` : ''}`
    : ''

  const text = [
    `NEW SOLICITOR ENQUIRY${isUpdateReply ? ' (CONFLICT CHECK UPDATE)' : ''}`,
    `Summary: ${tenSecondBrief}`,
    `Reference: ${triage.triageId}`,
    `Partner Routing: ${partnerCheck.verified ? (partnerCheck.firmName || 'Verified Partner') : 'SettlementCheck Primary Pool'}`,
    '',
    '1. WHO TO CONTACT:',
    `Name: ${displayName}`,
    `Email: ${normalizedEmail}`,
    `Phone: ${phoneDisplay}`,
    `Preferred Contact: ${preferredContactDisplay}`,
    `Postcode: ${postcode || 'Not provided'}${postcodeRegion ? ` (${postcodeRegion})` : ''}`,
    '',
    '2. EMPLOYER & SRA CONFLICT CHECK:',
    `Employer Name: ${employerDisplay}`,
    `Signing Deadline: ${deadlineDisplay}`,
    `Draft Agreement Held: ${draftDisplay}`,
    '',
    '3. FINANCIAL & STATUTORY BREAKDOWN:',
    `Exit Context: ${exitContext}`,
    `Annual Salary: ${salaryFormatted}`,
    `Current Offer: ${offerDisplay}`,
    `Baseline Comparison: ${verdictSummary}`,
    `Length of Service: ${tenurePlain}`,
    `Employer Fee Contribution: ${feeDisplay}`,
    `Employment Status: ${employmentStatusDisplay}`,
    `Leaving Date: ${leavingDateDisplay}`,
    `Limitation Status: ${triage.regulatoryLimitation.statutoryDeadlineNotice}`,
    ...preFlightTextLines,
    '',
    '4. KEY LEGAL & TIMING NOTES:',
    ...triage.sraComplianceNotes.map(n => `- ${n}`),
  ].join('\n')

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
</head>
<body style="margin: 0; padding: 0; background-color: #F7F4EE; font-family: ${EMAIL_SANS}; -webkit-text-size-adjust: 100%;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #F7F4EE; font-family: ${EMAIL_SANS};">
    <tr>
      <td align="center" style="padding: 24px 16px; font-family: ${EMAIL_SANS};">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 580px; text-align: left; font-family: ${EMAIL_SANS}; color: #0B1F3A;">
          <tr>
            <td style="background: #0B1F3A; padding: 20px 24px; border-radius: 10px 10px 0 0; color: #ffffff; font-family: ${EMAIL_SANS};">
              <span style="font-family: ${EMAIL_MONO}; font-size: 11px; text-transform: uppercase; color: #D9603B; letter-spacing: 0.08em; font-weight: 700;">
                New Employee Enquiry${isUpdateReply ? ' &bull; Conflict Update' : ''} &bull; ${escapeHtml(triage.triageId)}${escapeHtml(firmLabel)}
              </span>
              <h1 style="font-family: ${EMAIL_SERIF}; font-size: 24px; font-weight: 700; color: #ffffff; margin: 8px 0 0; letter-spacing: -0.015em; line-height: 1.25;">
                ${escapeHtml(displayName)} &middot; ${escapeHtml(exitContext)}
              </h1>
            </td>
          </tr>
          <tr>
            <td style="border: 1px solid #E2DCCE; border-top: none; padding: 24px; border-radius: 0 0 10px 10px; background: #ffffff; font-family: ${EMAIL_SANS};">
              <!-- 10-Second Solicitor Summary -->
              <div style="border-left: 3px solid #D9603B; padding: 4px 0 4px 14px; margin-bottom: 24px;">
                <div style="font-family: ${EMAIL_SANS}; font-size: 11px; font-weight: 700; text-transform: uppercase; color: #5B6577; letter-spacing: 0.08em; margin-bottom: 4px;">
                  10-Second Brief
                </div>
                <p style="font-family: ${EMAIL_SANS}; font-size: 15px; color: #0B1F3A; line-height: 1.5; margin: 0; font-weight: 500;">
                  ${escapeHtml(tenSecondBrief)}
                </p>
              </div>

              <!-- 1. Who to Contact (Top Priority) -->
              <div style="font-family: ${EMAIL_SERIF}; font-size: 15px; font-weight: 700; color: #0B1F3A; margin-bottom: 8px;">
                1. Who to contact
              </div>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; font-family: ${EMAIL_SANS}; font-size: 14px; line-height: 1.5; margin-bottom: 24px;">
                <tr>
                  <td style="padding: 8px 0; color: #5B6577; border-bottom: 1px solid #F0ECE1; width: 155px; font-family: ${EMAIL_SANS};">Client name</td>
                  <td style="padding: 8px 0; color: #0B1F3A; font-weight: 700; border-bottom: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">${escapeHtml(displayName)}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; color: #5B6577; border-bottom: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">Email</td>
                  <td style="padding: 8px 0; font-weight: 600; border-bottom: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};"><a href="mailto:${escapeHtml(normalizedEmail)}" style="color: #D9603B; text-decoration: none;">${escapeHtml(normalizedEmail)}</a></td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; color: #5B6577; border-bottom: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">Phone</td>
                  <td style="padding: 8px 0; font-weight: 600; border-bottom: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">${rawPhone ? `<a href="tel:${escapeHtml(rawPhone)}" style="color: #D9603B; text-decoration: none;">${escapeHtml(rawPhone)}</a>` : '<span style="color: #5B6577; font-weight: 500;">Not provided (Email preferred)</span>'}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; color: #5B6577; border-bottom: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">Preferred contact</td>
                  <td style="padding: 8px 0; color: #0B1F3A; font-weight: 600; border-bottom: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">${escapeHtml(preferredContactDisplay)}</td>
                </tr>
                ${postcode ? `<tr>
                  <td style="padding: 8px 0; color: #5B6577; border-bottom: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">Postcode</td>
                  <td style="padding: 8px 0; color: #0B1F3A; font-weight: 500; border-bottom: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">${escapeHtml(postcode)}${postcodeRegion ? ` (${escapeHtml(postcodeRegion)})` : ''}</td>
                </tr>` : ''}
              </table>

              <!-- 2. Employer & Conflict Check (Below Client Contact) -->
              <div style="background: ${conflictCheck?.employer_name ? '#FDF5F2' : '#F7F4EE'}; border: 1px solid ${conflictCheck?.employer_name ? '#E8C5B8' : '#E2DCCE'}; border-radius: 8px; padding: 16px; margin-bottom: 24px;">
                <div style="font-family: ${EMAIL_SERIF}; font-size: 15px; font-weight: 700; color: #0B1F3A; margin-bottom: 8px;">
                  2. Employer &amp; SRA conflict check
                </div>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; font-family: ${EMAIL_SANS}; font-size: 14px; line-height: 1.5;">
                  <tr>
                    <td style="padding: 4px 0; color: #5B6577; width: 155px; font-family: ${EMAIL_SANS};">Employer name</td>
                    <td style="padding: 4px 0; color: #0B1F3A; font-weight: ${conflictCheck?.employer_name ? '700' : '500'}; font-family: ${EMAIL_SANS};">${escapeHtml(employerDisplay)}</td>
                  </tr>
                  <tr>
                    <td style="padding: 4px 0; color: #5B6577; font-family: ${EMAIL_SANS};">Signing deadline</td>
                    <td style="padding: 4px 0; color: #0B1F3A; font-weight: 500; font-family: ${EMAIL_SANS};">${escapeHtml(deadlineDisplay)}</td>
                  </tr>
                  <tr>
                    <td style="padding: 4px 0; color: #5B6577; font-family: ${EMAIL_SANS};">Draft agreement</td>
                    <td style="padding: 4px 0; color: #0B1F3A; font-weight: 500; font-family: ${EMAIL_SANS};">${escapeHtml(draftDisplay)}</td>
                  </tr>
                </table>
              </div>

              <!-- 3. Financial & Statutory Breakdown -->
              <div style="font-family: ${EMAIL_SERIF}; font-size: 15px; font-weight: 700; color: #0B1F3A; margin-bottom: 8px;">
                3. Financial &amp; statutory breakdown
              </div>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; font-family: ${EMAIL_SANS}; font-size: 14px; line-height: 1.5; margin-bottom: 24px; font-variant-numeric: tabular-nums;">
                <tr>
                  <td style="padding: 8px 0; color: #5B6577; border-bottom: 1px solid #F0ECE1; width: 155px; font-family: ${EMAIL_SANS};">Exit context</td>
                  <td style="padding: 8px 0; color: #0B1F3A; font-weight: 600; border-bottom: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">${escapeHtml(exitContext)}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; color: #5B6577; border-bottom: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">Annual salary</td>
                  <td style="padding: 8px 0; color: #0B1F3A; font-weight: 600; border-bottom: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">${salaryFormatted}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; color: #5B6577; border-bottom: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">Current offer</td>
                  <td style="padding: 8px 0; color: #0B1F3A; font-weight: 600; border-bottom: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">${escapeHtml(offerDisplay)}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; color: #5B6577; border-bottom: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">Baseline verdict</td>
                  <td style="padding: 8px 0; color: #0B1F3A; font-weight: 600; border-bottom: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">${escapeHtml(verdictSummary)}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; color: #5B6577; border-bottom: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">Length of service</td>
                  <td style="padding: 8px 0; color: #0B1F3A; font-weight: 500; border-bottom: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">${escapeHtml(tenurePlain)}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; color: #5B6577; border-bottom: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">Employer fee contribution</td>
                  <td style="padding: 8px 0; color: #0B1F3A; font-weight: 500; border-bottom: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">${escapeHtml(feeDisplay)}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; color: #5B6577; border-bottom: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">Employment status</td>
                  <td style="padding: 8px 0; color: #0B1F3A; font-weight: ${limitationCheck?.employment_status ? '600' : '500'}; border-bottom: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">${escapeHtml(employmentStatusDisplay)}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; color: #5B6577; border-bottom: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">Leaving date</td>
                  <td style="padding: 8px 0; color: #0B1F3A; font-weight: ${limitationCheck?.termination_date ? '600' : '500'}; border-bottom: 1px solid #F0ECE1; font-family: ${EMAIL_SANS};">${escapeHtml(leavingDateDisplay)}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; color: #5B6577; font-family: ${EMAIL_SANS};">Limitation status</td>
                  <td style="padding: 8px 0; color: #0B1F3A; font-size: 13px; font-family: ${EMAIL_SANS};">${escapeHtml(triage.regulatoryLimitation.statutoryDeadlineNotice)}</td>
                </tr>
                ${preFlightHtmlRows}
              </table>

              <!-- 4. Key Legal & Timing Notes -->
              <div style="background: #F7F4EE; border-radius: 8px; padding: 16px; margin-bottom: 16px;">
                <div style="font-family: ${EMAIL_SERIF}; font-size: 14px; font-weight: 700; color: #0B1F3A; margin-bottom: 8px;">
                  4. Key legal &amp; timing notes
                </div>
                <ul style="margin: 0; padding-left: 18px; color: #243247; font-family: ${EMAIL_SANS}; font-size: 13px; line-height: 1.6;">
                  ${triage.sraComplianceNotes.map(n => `<li>${escapeHtml(n)}</li>`).join('')}
                </ul>
              </div>

              <div style="padding: 12px 16px; background: #FAF8F5; border: 1px solid #E2DCCE; border-radius: 8px; font-family: ${EMAIL_SANS}; font-size: 13px; color: #5B6577;">
                Reply directly to this email to contact <strong style="color: #0B1F3A;">${escapeHtml(displayName)}</strong> (${escapeHtml(preferredContactDisplay)}).
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`

  return { subject, text, html, headers, messageId: resolvedMessageId }
}

export async function sendSolicitorDossierEmail(
  params: SolicitorDossierEmailParams & {
    overrideTo?: string | string[]
    disputeReason?: string | null
    hasDiscrimination?: boolean
  }
): Promise<{ emailId: string | null; messageId: string }> {
  const { partnerCheck, normalizedEmail, scheduledAt, overrideTo } = params
  const { subject, text, html, headers, messageId } = buildSolicitorDossierEmail(params)

  const targetEmail = overrideTo
    ? Array.isArray(overrideTo)
      ? overrideTo.join(',')
      : overrideTo
    : partnerCheck.verified && partnerCheck.targetEmail
      ? partnerCheck.targetEmail
      : process.env.NOTIFICATION_EMAIL

  if (!targetEmail || !resend) {
    return { emailId: null, messageId }
  }

  const recipients = targetEmail.includes(',')
    ? targetEmail.split(',').map(e => e.trim()).filter(Boolean)
    : [targetEmail]

  const basePayload = {
    from: 'SettlementCheck <team@settlementcheck.co.uk>',
    to: recipients,
    subject,
    replyTo: normalizedEmail,
    headers,
    text,
    html,
  }

  let res = await resend.emails.send({
    ...basePayload,
    ...(scheduledAt ? { scheduledAt } : {}),
  })

  if (res?.error) {
    console.error('Solicitor dossier email error:', res.error)
    if (scheduledAt) {
      console.error('Retrying solicitor dossier email immediately without scheduledAt')
      res = await resend.emails.send(basePayload)
      if (res?.error) {
        console.error('Immediate retry of solicitor dossier email failed:', res.error)
      }
    }
  }

  return { emailId: res?.data?.id ?? null, messageId }
}

export interface EmployeeConfirmationEmailParams {
  firstName: string
  phoneProvided: boolean
  safeContactTime: string
  calculationUrl: string
  hasCalcParams: boolean
  recommendedGuides: EmailGuideLink[]
}

export function buildEmployeeConfirmationEmail(params: EmployeeConfirmationEmailParams) {
  const {
    firstName,
    phoneProvided,
    safeContactTime,
    calculationUrl,
    hasCalcParams,
    recommendedGuides,
  } = params

  const baseAppUrl = 'https://settlementcheck.co.uk'
  const emailUtmBase = {
    utm_source: 'email',
    utm_medium: 'email',
    utm_campaign: 'employee_call_prep',
  } as const

  const headerLogoUrl = buildTrackedUrl('/', {
    ...emailUtmBase,
    utm_content: 'header_logo',
  })

  const ctaLabel = hasCalcParams
    ? 'Revisit your calculation'
    : 'Run a settlement calculation'

  const safeFirstName = escapeHtml(firstName)
  const safeContactDisplay = escapeHtml(safeContactTime)
  const safeCalcUrl = escapeHtml(calculationUrl)
  const safeHeaderLogoUrl = escapeHtml(headerLogoUrl)

  const preheaderText = phoneProvided
    ? 'We will look for an SRA-regulated firm that can take your case on. If one accepts, it will call you. Your employer is never notified.'
    : 'We will look for an SRA-regulated firm that can take your case on. If one accepts, it will email you. Your employer is never notified.'

  const contactSentence = `we have received your request. We will share a summary of your case with SRA-regulated firms to find one that can take it on. If a firm accepts, it will ${
    phoneProvided ? `call you (preferred time: ${safeContactTime.toLowerCase()})` : 'email you privately'
  }. We also aim to let you know if no firm can take your request. If you have a signing deadline, do not wait for us. Speak to a solicitor now.`

  const guidesTextBlock = recommendedGuides
    .map((g) => {
      const url = buildTrackedUrl(g.path, {
        ...emailUtmBase,
        utm_content: guideUtmContent(g.path),
      })
      return `- ${g.title}: ${url}`
    })
    .join('\n')

  const guidesHtmlRows = recommendedGuides
    .map((g, idx) => {
      const guideUrl = escapeHtml(
        buildTrackedUrl(g.path, {
          ...emailUtmBase,
          utm_content: guideUtmContent(g.path),
        })
      )
      const iconUrl = escapeHtml(`${baseAppUrl}/email-icons/${g.iconFile}`)
      const marginBottom = idx === recommendedGuides.length - 1 ? '0' : '10px'
      return `
                      <tr>
                        <td style="padding-bottom: ${marginBottom};">
                          <a href="${guideUrl}" style="display: block; text-decoration: none; background-color: #F7F4EE; border: 1px solid #E2DCCE; border-radius: 10px; padding: 14px 16px;">
                            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                              <tr>
                                <td style="width: 48px; vertical-align: top; padding-right: 12px;">
                                  <img src="${iconUrl}" width="36" height="36" alt="" style="display: block; width: 36px; height: 36px; border-radius: 9px; border: 0;" />
                                </td>
                                <td style="vertical-align: top;">
                                  <span style="display: block; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #D9603B; line-height: 1.2; margin-bottom: 3px;">${escapeHtml(g.kicker)}</span>
                                  <span style="display: block; font-size: 14px; font-weight: 700; color: #0B1F3A; line-height: 1.35; margin-bottom: 4px;">${escapeHtml(g.title)}</span>
                                  <span style="display: block; font-size: 13px; color: #5B6577; line-height: 1.45;">${escapeHtml(g.summary)}</span>
                                </td>
                                <td style="width: 20px; vertical-align: middle; text-align: right; padding-left: 8px;">
                                  <span style="font-size: 16px; font-weight: 700; color: #D9603B;">&rarr;</span>
                                </td>
                              </tr>
                            </table>
                          </a>
                        </td>
                      </tr>`
    })
    .join('')

  const text = [
    `Hi ${firstName},`,
    '',
    `Your request has been received: ${contactSentence}`,
    '',
    'What to expect next:',
    '- One independent solicitor: Only the one SRA-regulated firm that accepts your request receives your name and contact details (never a call centre, and never shared with your employer).',
    '- What to have handy: Your draft settlement agreement or offer email, plus your notice period or recent payslip if available.',
    '- Before replying to HR: Hold off on sending a counter-proposal until your solicitor reviews your terms so your without-prejudice position stays protected.',
    '',
    `${ctaLabel}: ${calculationUrl}`,
    '',
    'Prepare for your review:',
    guidesTextBlock,
    '',
    'How legal fees work (Section 203(3) ERA 1996): Independent advice is required for your agreement to be binding. Employers standardly provide a capped contribution (typically £350 to £500+ plus VAT) directly to your solicitor upon completion. If you choose not to sign or instructions exceed the cap, fees remain subject to your solicitor\'s terms.',
    '',
    '---',
    'SettlementCheck • United Kingdom • team@settlementcheck.co.uk',
    'SettlementCheck is an introduction service, not a law firm. We connect you with SRA-regulated solicitors. We do not provide legal advice.',
  ].join('\n')

  const subject = 'We have received your request - SettlementCheck'

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
</head>
<body style="margin: 0; padding: 0; background-color: #ffffff; -webkit-text-size-adjust: 100%;">
  <!-- Preheader -->
  <div style="display: none; font-size: 1px; color: #ffffff; line-height: 1px; max-height: 0px; max-width: 0px; opacity: 0; overflow: hidden;">
    ${escapeHtml(preheaderText)}
  </div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #ffffff;">
    <tr>
      <td align="center" style="padding: 32px 20px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 540px; text-align: left; font-family: ${EMAIL_SANS};">
          <!-- Header Lockup -->
          <tr>
            <td style="padding-bottom: 24px; border-bottom: 1px solid #E2DCCE;">
              <a href="${safeHeaderLogoUrl}" style="display: inline-block; text-decoration: none;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td style="vertical-align: middle; padding-right: 10px;">
                      <img src="https://settlementcheck.co.uk/email-logo.png" width="28" height="28" alt="SettlementCheck" style="display: block; width: 28px; height: 28px; border-radius: 6px; border: 0;" />
                    </td>
                    <td style="vertical-align: middle;">
                      <span style="font-family: ${EMAIL_SERIF}; font-size: 18px; font-weight: 700; color: #0B1F3A; letter-spacing: -0.015em;">SettlementCheck</span>
                    </td>
                  </tr>
                </table>
              </a>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding-top: 32px;">
              <h1 style="font-family: ${EMAIL_SERIF}; font-size: 26px; font-weight: 700; color: #0B1F3A; margin: 0 0 16px; letter-spacing: -0.02em; line-height: 1.25;">We have received your request</h1>
              <p style="color: #1A2F4E; font-size: 16px; line-height: 1.6; margin: 0 0 24px;">Hi ${safeFirstName}, ${escapeHtml(contactSentence)}</p>

              <!-- Scannable Contact Summary -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #F7F4EE; border: 1px solid #E2DCCE; border-radius: 10px; margin-bottom: 24px;">
                <tr>
                  <td style="padding: 16px 20px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size: 14px; line-height: 1.5;">
                      <tr>
                        <td style="padding: 4px 0; color: #5B6577; width: 48%;">If a firm accepts</td>
                        <td style="padding: 4px 0; color: #0B1F3A; font-weight: 600; text-align: right;">${phoneProvided ? 'It will call you' : 'It will email you privately'}</td>
                      </tr>
                      ${phoneProvided ? `<tr>
                        <td style="padding: 8px 0 4px; color: #5B6577; border-top: 1px solid #E2DCCE;">Preferred call time</td>
                        <td style="padding: 8px 0 4px; color: #0B1F3A; font-weight: 600; text-align: right; border-top: 1px solid #E2DCCE;">${safeContactDisplay}</td>
                      </tr>` : ''}
                      <tr>
                        <td style="padding: 8px 0 4px; color: #5B6577; border-top: 1px solid #E2DCCE;">Employer notified</td>
                        <td style="padding: 8px 0 4px; color: #0B1F3A; font-weight: 600; text-align: right; border-top: 1px solid #E2DCCE;">Never (100% private)</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- What to Expect Next -->
              <div style="border-left: 3px solid #D9603B; padding: 4px 0 4px 16px; margin-bottom: 28px;">
                <p style="font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #5B6577; margin: 0 0 8px;">What to expect next</p>
                <ul style="margin: 0; padding-left: 18px; color: #1A2F4E; font-size: 14px; line-height: 1.6;">
                  <li style="margin-bottom: 6px;"><strong>One independent solicitor:</strong> Only the one SRA-regulated firm that accepts your request receives your name and contact details (no call centres).</li>
                  <li style="margin-bottom: 6px;"><strong>What to have handy:</strong> Your draft settlement agreement or offer email, plus your notice period if available.</li>
                  <li><strong>Before replying to HR:</strong> Hold off on sending a counter-proposal until your solicitor reviews your terms.</li>
                </ul>
              </div>

              <!-- Centered Primary CTA -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 32px;">
                <tr>
                  <td align="center">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td align="center" style="background-color: #D9603B; border-radius: 8px;">
                          <a href="${safeCalcUrl}"
                             style="display: inline-block; padding: 14px 28px; font-size: 15px; font-weight: 700; color: #ffffff !important; text-decoration: none; letter-spacing: -0.01em; border-radius: 8px;">
                            <span style="color: #ffffff;">${ctaLabel} &rarr;</span>
                          </a>
                        </td>
                      </tr>
                    </table>
                    <p style="color: #5B6577; font-size: 13px; line-height: 1.5; margin: 12px 0 0; text-align: center;">Review or adjust your figures any time before speaking with your solicitor.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Contextual Reading Recommendations -->
          <tr>
            <td style="padding-top: 24px; border-top: 1px solid #E2DCCE;">
              <p style="color: #5B6577; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; margin: 0 0 4px;">Prepare for your review</p>
              <p style="color: #1A2F4E; font-size: 14px; line-height: 1.5; margin: 0 0 12px;">Short guides selected for your situation:</p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 20px;">
                ${guidesHtmlRows}
              </table>
            </td>
          </tr>

          <!-- Statutory Fee Note -->
          <tr>
            <td style="padding-top: 24px; border-top: 1px solid #E2DCCE;">
              <p style="color: #0B1F3A; font-size: 13px; font-weight: 600; line-height: 1.4; margin: 0 0 8px;">How legal fees work (Section 203(3) ERA 1996)</p>
              <p style="color: #5B6577; font-size: 14px; line-height: 1.6; margin: 0 0 24px;">Independent advice is required for your agreement to be binding. Employers standardly provide a capped contribution (typically &pound;350 to &pound;500+ plus VAT) directly to your solicitor upon completion. If you choose not to sign or instructions exceed the cap, fees remain subject to your solicitor&apos;s terms.</p>
            </td>
          </tr>

          <!-- Regulatory Footer -->
          <tr>
            <td style="padding-top: 16px; border-top: 1px solid #E2DCCE;">
              <p style="color: #8A93A3; font-size: 12px; line-height: 1.6; margin: 0 0 8px;">SettlementCheck is an introduction service, not a law firm. We connect you with SRA-regulated solicitors. We do not provide legal advice.</p>
              <p style="color: #8A93A3; font-size: 11px; line-height: 1.5; margin: 0;">SettlementCheck &bull; United Kingdom &bull; team@settlementcheck.co.uk</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`

  return { subject, text, html }
}

export function buildEmployeeCalculationUpdatedEmail(params: {
  firstName: string
  salaryNum: number
  offerNum: number
  monthsNum: number
  calculationUrl: string
}) {
  const { firstName, salaryNum, offerNum, monthsNum, calculationUrl } = params
  const safeFirstName = escapeHtml(firstName)
  const salaryFormatted = `£${Math.round(salaryNum).toLocaleString('en-GB')}`
  const offerFormatted = `£${Math.round(offerNum).toLocaleString('en-GB')}`
  const serviceFormatted = `${Math.floor(monthsNum / 12)}y ${monthsNum % 12}m`
  const safeCalcUrl = escapeHtml(calculationUrl)

  const headerLogoUrl = escapeHtml(
    buildTrackedUrl('/', {
      utm_source: 'email',
      utm_medium: 'email',
      utm_campaign: 'employee_calc_updated',
      utm_content: 'header_logo',
    })
  )

  const subject = 'Your updated figures have been sent - SettlementCheck'
  const text = [
    `Hi ${firstName},`,
    '',
    'We have updated your calculation and forwarded the revised figures to your independent SRA-regulated employment solicitor.',
    '',
    `Annual Salary: ${salaryFormatted}`,
    `Current Offer: ${offerFormatted}`,
    `Service Length: ${serviceFormatted}`,
    '',
    `Revisit your calculation: ${calculationUrl}`,
    '',
    'SettlementCheck • United Kingdom • team@settlementcheck.co.uk',
  ].join('\n')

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
              <a href="${headerLogoUrl}" style="display: inline-block; text-decoration: none;">
                <span style="font-family: ${EMAIL_SERIF}; font-size: 18px; font-weight: 700; color: #0B1F3A;">SettlementCheck</span>
              </a>
            </td>
          </tr>
          <tr>
            <td style="padding-top: 28px;">
              <h1 style="font-family: ${EMAIL_SERIF}; font-size: 24px; font-weight: 700; color: #0B1F3A; margin: 0 0 14px; line-height: 1.25;">Your updated figures have been sent</h1>
              <p style="color: #1A2F4E; font-size: 16px; line-height: 1.6; margin: 0 0 20px;">Hi ${safeFirstName}, we have updated your enquiry with your revised numbers and forwarded them to your SRA-regulated solicitor.</p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #F7F4EE; border: 1px solid #E2DCCE; border-radius: 10px; margin-bottom: 24px; font-variant-numeric: tabular-nums;">
                <tr>
                  <td style="padding: 16px 20px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size: 14px; line-height: 1.5;">
                      <tr>
                        <td style="padding: 4px 0; color: #5B6577;">Annual Salary</td>
                        <td style="padding: 4px 0; color: #0B1F3A; font-weight: 600; text-align: right;">${salaryFormatted}</td>
                      </tr>
                      <tr>
                        <td style="padding: 8px 0 4px; color: #5B6577; border-top: 1px solid #E2DCCE;">Current Offer</td>
                        <td style="padding: 8px 0 4px; color: #0B1F3A; font-weight: 600; text-align: right; border-top: 1px solid #E2DCCE;">${offerFormatted}</td>
                      </tr>
                      <tr>
                        <td style="padding: 8px 0 4px; color: #5B6577; border-top: 1px solid #E2DCCE;">Service Length</td>
                        <td style="padding: 8px 0 4px; color: #0B1F3A; font-weight: 600; text-align: right; border-top: 1px solid #E2DCCE;">${escapeHtml(serviceFormatted)}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 24px;">
                <tr>
                  <td align="center" style="background-color: #D9603B; border-radius: 8px;">
                    <a href="${safeCalcUrl}" style="display: inline-block; padding: 12px 24px; font-size: 15px; font-weight: 700; color: #ffffff !important; text-decoration: none; border-radius: 8px;">
                      <span style="color: #ffffff;">Revisit your calculation &rarr;</span>
                    </a>
                  </td>
                </tr>
              </table>
              <p style="color: #8A93A3; font-size: 12px; line-height: 1.6; margin: 0; border-top: 1px solid #E2DCCE; padding-top: 16px;">SettlementCheck is an introduction service, not a law firm. Your employer is never notified.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`

  return { subject, text, html }
}

/**
 * Template 3 (day 5): no solicitor has accepted the request.
 * Area-agnostic on purpose: the offer went to every active panel firm, not one region.
 * VERIFY before the NO_MATCH_EMAIL_ENABLED flag is switched on in production:
 * the Acas helpline number (0300 123 1100) and the Law Society link.
 * The "we have not given your name..." line is only true because the day-5 route skips
 * partner-referred leads and accepted leads. A lead passed to a firm by hand counts as accepted
 * only once it is recorded with `npm run lead:handoff`. Keep the flag off until every manual
 * hand-off is recorded that way.
 */
export function buildNoSolicitorFoundEmail(params: { firstName: string; calculationUrl: string }) {
  const { firstName, calculationUrl } = params
  const safeFirstName = escapeHtml(firstName)
  const safeCalcUrl = escapeHtml(calculationUrl)
  const subject = 'An update on your request - SettlementCheck'

  const text = [
    `Hi ${firstName},`,
    '',
    "We're sorry, but we couldn't find an SRA-regulated employment solicitor to take your request this time. We have not given your name, email address or phone number to any firm. If a panel firm looked at your request, it saw only a summary of your figures and, if you gave it, your employer's name.",
    '',
    'Here are other ways to get help:',
    '- Law Society, Find a Solicitor: search for employment solicitors near you. https://solicitors.lawsociety.org.uk/',
    '- Acas helpline (England, Scotland and Wales): free, impartial information about your rights at work. 0300 123 1100.',
    '- Citizens Advice: free, confidential advice. https://www.citizensadvice.org.uk/work/problems-at-work/making-a-settlement-agreement-with-your-employer/',
    '- Northern Ireland: Labour Relations Agency and Advice NI.',
    '',
    'For a settlement agreement to stop you bringing most employment tribunal claims, you must first get advice on it from an independent adviser, such as a qualified solicitor (s.203(3) ERA 1996). If your employer has set a deadline, you can ask them for more time while you find a solicitor. Time limits for employment tribunal claims keep running during settlement talks. Starting Acas early conciliation can extend them.',
    '',
    `Your figures are still here: ${calculationUrl}`,
    '',
    'SettlementCheck is an introduction service, not a law firm. We connect you with SRA-regulated solicitors. We do not provide legal advice.',
    'SettlementCheck • United Kingdom • team@settlementcheck.co.uk',
  ].join('\n')

  const linkStyle = 'color: #D9603B; text-decoration: none; font-weight: 600;'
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
              <h1 style="font-family: ${EMAIL_SERIF}; font-size: 24px; font-weight: 700; color: #0B1F3A; margin: 0 0 14px; line-height: 1.25;">An update on your request</h1>
              <p style="color: #1A2F4E; font-size: 16px; line-height: 1.6; margin: 0 0 16px;">Hi ${safeFirstName},</p>
              <p style="color: #1A2F4E; font-size: 15px; line-height: 1.6; margin: 0 0 20px;">We're sorry, but we couldn't find an SRA-regulated employment solicitor to take your request this time. We have not given your name, email address or phone number to any firm. If a panel firm looked at your request, it saw only a summary of your figures and, if you gave it, your employer's name.</p>
              <p style="color: #0B1F3A; font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; margin: 0 0 8px;">Other ways to get help</p>
              <ul style="margin: 0 0 20px; padding-left: 18px; color: #1A2F4E; font-size: 14px; line-height: 1.6;">
                <li style="margin-bottom: 6px;"><strong>Law Society, Find a Solicitor:</strong> search for employment solicitors near you. <a href="https://solicitors.lawsociety.org.uk/" style="${linkStyle}">solicitors.lawsociety.org.uk</a></li>
                <li style="margin-bottom: 6px;"><strong>Acas helpline</strong> (England, Scotland and Wales): free, impartial information about your rights at work. 0300 123 1100.</li>
                <li style="margin-bottom: 6px;"><strong>Citizens Advice:</strong> free, confidential advice. <a href="https://www.citizensadvice.org.uk/work/problems-at-work/making-a-settlement-agreement-with-your-employer/" style="${linkStyle}">Settlement agreements guide</a></li>
                <li><strong>Northern Ireland:</strong> Labour Relations Agency and Advice NI.</li>
              </ul>
              <p style="color: #1A2F4E; font-size: 14px; line-height: 1.6; margin: 0 0 16px;">For a settlement agreement to stop you bringing most employment tribunal claims, you must first get advice on it from an independent adviser, such as a qualified solicitor (s.203(3) ERA 1996). If your employer has set a deadline, you can ask them for more time while you find a solicitor. Time limits for employment tribunal claims keep running during settlement talks. Starting Acas early conciliation can extend them.</p>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 28px;">
                <tr>
                  <td align="center" style="background-color: #D9603B; border-radius: 8px;">
                    <a href="${safeCalcUrl}" style="display: inline-block; padding: 12px 24px; font-size: 15px; font-weight: 700; color: #ffffff !important; text-decoration: none; border-radius: 8px;">
                      <span style="color: #ffffff;">Revisit your calculation &rarr;</span>
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding-top: 16px; border-top: 1px solid #E2DCCE;">
              <p style="color: #8A93A3; font-size: 12px; line-height: 1.6; margin: 0 0 8px;">SettlementCheck is an introduction service, not a law firm. We connect you with SRA-regulated solicitors. We do not provide legal advice.</p>
              <p style="color: #8A93A3; font-size: 11px; line-height: 1.5; margin: 0;">SettlementCheck &bull; United Kingdom &bull; team@settlementcheck.co.uk</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`

  return { subject, text, html }
}

/** Sends template 3. Throws on a Resend error so the caller can count the failure. */
export async function sendNoSolicitorFoundEmail(params: {
  to: string
  firstName: string
  calculationUrl: string
}): Promise<{ emailId: string | null }> {
  const { subject, text, html } = buildNoSolicitorFoundEmail({
    firstName: params.firstName,
    calculationUrl: params.calculationUrl,
  })

  const res = await resend.emails.send({
    from: 'SettlementCheck <team@settlementcheck.co.uk>',
    replyTo: 'team@settlementcheck.co.uk',
    to: params.to,
    subject,
    text,
    html,
  })

  if (res?.error) {
    throw new Error(`No-match follow-up email failed: ${res.error.message ?? 'unknown Resend error'}`)
  }

  return { emailId: res?.data?.id ?? null }
}

/**
 * Unified Lead Ingestion Service:
 * Handles validation, SRA triage evaluation, Supabase storage with schema fallbacks,
 * and dual email notifications (solicitor dossier + employee confirmation).
 */
export async function ingestLead(input: UnifiedLeadInput): Promise<UnifiedLeadResult> {
  // ── 1. Normalize Names and Contacts ───────────────────────────────────────
  const rawFirstName = input.firstName || input.first_name || ''
  const trimmedName = rawFirstName.trim()
  const nameParts = trimmedName.split(/\s+/)
  const firstName = nameParts[0] || ''
  const lastName = input.lastName || input.last_name || nameParts.slice(1).join(' ') || ''
  const displayName = lastName ? `${firstName} ${lastName}` : firstName

  const rawEmail = input.email || ''
  const normalizedEmail = rawEmail.trim().toLowerCase()
  const rawPhone = (input.phone || '').trim()
  const phoneProvided = rawPhone.length > 0

  if (!firstName || !normalizedEmail) {
    throw new Error('Missing required contact fields: firstName and email are mandatory.')
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!emailRegex.test(normalizedEmail)) {
    throw new Error('Invalid email address format.')
  }

  const consent = Boolean(input.consent ?? true)
  if (!consent) {
    throw new Error('Affirmative consent is required to process lead.')
  }

  // ── 2. Normalize Parameters ───────────────────────────────────────────────
  const rawContactTime = input.contactTime || input.contact_time || 'Morning'
  const validContactTimes = ['Morning', 'Afternoon', 'Evening']
  const safeContactTime: 'Morning' | 'Afternoon' | 'Evening' =
    validContactTimes.includes(rawContactTime)
      ? (rawContactTime as 'Morning' | 'Afternoon' | 'Evening')
      : 'Morning'

  const salaryNum = input.salary != null && input.salary !== '' ? Number(input.salary) : null
  const offerNum = input.offerAmount != null && input.offerAmount !== ''
    ? Number(input.offerAmount)
    : input.offer_amount != null && input.offer_amount !== ''
    ? Number(input.offer_amount)
    : null
  const rawMonthsVal = input.monthsService != null && input.monthsService !== ''
    ? Number(input.monthsService)
    : input.months_service != null && input.months_service !== ''
    ? Number(input.months_service)
    : null
  const monthsNum = rawMonthsVal !== null && Number.isFinite(rawMonthsVal) ? Math.round(rawMonthsVal) : null

  const postcode = input.postcode?.trim() || null
  const postcodeRegion = input.postcodeRegion?.trim() || input.postcode_region?.trim() || null
  const postcodeLat = input.postcodeLat ?? input.postcode_lat ?? null
  const postcodeLng = input.postcodeLng ?? input.postcode_lng ?? null

  const partnerId = input.partnerId?.trim() || input.partner_id?.trim() || null
  const sourceUrl = input.sourceUrl?.trim() || input.source_url?.trim() || null
  const rawBenchmarkData = input.benchmarkData || input.benchmark_data || null
  const benchmarkData =
    rawBenchmarkData || input.signingUrgency || input.intakeStage
      ? {
          ...(typeof rawBenchmarkData === 'object' && rawBenchmarkData !== null ? rawBenchmarkData : {}),
          phone_provided: phoneProvided,
          ...(input.signingUrgency ? { signing_urgency: input.signingUrgency } : {}),
          ...(input.intakeStage ? { intake_stage: input.intakeStage } : {}),
        }
      : { phone_provided: phoneProvided }
  const verdict = input.verdict || 'unknown'

  // ── 3. Partner Verification ───────────────────────────────────────────────
  const partnerCheck = await verifyPartnerId(partnerId)

  const effectiveHasDiscrimination = Boolean(
    input.hasDiscrimination || (sourceUrl && sourceUrl.includes('discrimination=yes'))
  )

  // ── 4. Deterministic SRA Solicitor Triage Evaluation ───────────────────────
  const triageInput: SraLeadTriageInput = {
    firstName,
    email: normalizedEmail,
    phone: rawPhone,
    preferredContactTime: safeContactTime,
    postcode: postcode || undefined,
    postcodeRegion: postcodeRegion || undefined,
    salary: salaryNum,
    monthsService: monthsNum,
    offerAmount: offerNum,
    verdict,
    disputeReason: input.disputeReason || null,
    hasDiscrimination: effectiveHasDiscrimination,
    jurisdiction: parseCalcInputs(input.calcInputs)?.jurisdiction ?? 'GB',
    documentReadiness: input.documentReadiness || 'EXPLORATORY',
    sourceUrl: sourceUrl || undefined,
  }

  const triage: SraTriageDossier = evaluateSraLeadTriage(triageInput)

  // ── 5. Persist to Supabase with Schema Resilience ─────────────────────────
  const isTest = Boolean(input.isTest)
  // Every lead records which consent wording it agreed to (lib/leads/consent-version.ts).
  // The calling route supplies the version for its own form. Missing means "unrecorded" (one firm only).
  const rawCalcInputs = input.calcInputs && typeof input.calcInputs === 'object' ? input.calcInputs : {}
  const calcInputs = parseCalcInputs({ age: input.age, reason: input.disputeReason, ...rawCalcInputs })
  const benchmarkWithConsent = withConsentVersion(
    calcInputs ? { ...benchmarkData, calc_inputs: calcInputs } : benchmarkData,
    input.consentVersion || UNRECORDED_CONSENT_VERSION
  )
  const effectiveBenchmarkData = isTest
    ? { ...benchmarkWithConsent, is_test: true, canary_run: true }
    : benchmarkWithConsent

  const insertPayload: any = {
    first_name: firstName,
    email: normalizedEmail,
    phone: rawPhone,
    contact_time: safeContactTime,
    verdict: triage.commercialOffer.verdict || verdict,
    offer_amount: offerNum,
    salary: salaryNum,
    months_service: monthsNum,
    consent: true,
    status: 'new',
    email_verified: Boolean(input.emailVerified ?? input.email_verified ?? true),
    postcode,
    postcode_region: postcodeRegion,
    postcode_lat: postcodeLat,
    postcode_lng: postcodeLng,
    partner_id: partnerId,
    source_url: sourceUrl,
    benchmark_data: effectiveBenchmarkData,
  }

  let leadId: string | undefined = input.leadId?.trim() || undefined
  let insertedRow: { id: string } | null = null
  let insertError: any = null

  if (leadId && !leadId.startsWith('lead_offline_')) {
    const updateRes = await supabase
      .from('leads')
      .update({
        phone: rawPhone,
        contact_time: safeContactTime,
        benchmark_data: effectiveBenchmarkData,
      })
      .eq('id', leadId)
      .select('id')
      .maybeSingle()

    if (!updateRes.error && updateRes.data?.id) {
      insertedRow = updateRes.data
    } else {
      const fallbackUpdate = await supabase
        .from('leads')
        .update({
          phone: rawPhone,
          contact_time: safeContactTime,
        })
        .eq('id', leadId)
        .select('id')
        .maybeSingle()
      if (!fallbackUpdate.error && fallbackUpdate.data?.id) {
        insertedRow = fallbackUpdate.data
      }
    }
  }

  const droppedColumns: string[] = []
  let persistedColumns: string[] = []
  let lastDbError: string | null = null

  if (!insertedRow) {
    const LEGACY_REQUIRED_ALIASES: Record<string, unknown> = {
      gdpr_consent: true,
      consent: true,
      name: displayName,
      full_name: displayName,
      first_name: firstName,
      phone: rawPhone || 'Not provided',
      contact_time: safeContactTime,
      preferred_contact_time: safeContactTime,
      verdict: triage.commercialOffer.verdict || verdict,
      status: 'new',
    }
    const workingPayload: Record<string, unknown> = { ...insertPayload }

    for (let attempt = 0; attempt < 25; attempt++) {
      const res = await supabase
        .from('leads')
        .insert(workingPayload)
        .select('id')
        .maybeSingle()

      insertError = res.error
      if (!res.error && res.data?.id) {
        insertedRow = res.data
        leadId = res.data.id
        lastDbError = null
        persistedColumns = Object.keys(workingPayload)
        break
      }

      const errMsg = res.error?.message || ''
      const errSummary = [res.error?.code, errMsg].filter(Boolean).join(': ') || 'unknown_insert_error'
      lastDbError = errSummary

      // Case 1: Missing column in PostgREST schema cache (PGRST204) or Postgres (42703)
      const pgrstMatch = errMsg.match(/Could not find the '([a-z0-9_]+)' column of 'leads'/i)
      const pgMatch = errMsg.match(/column "([a-z0-9_]+)" of relation "leads" does not exist/i)
      const missingCol = pgrstMatch?.[1] || pgMatch?.[1] || null

      if (
        missingCol &&
        missingCol !== 'email' &&
        Object.prototype.hasOwnProperty.call(workingPayload, missingCol) &&
        Object.keys(workingPayload).length > 1
      ) {
        delete workingPayload[missingCol]
        if (!droppedColumns.includes(missingCol)) droppedColumns.push(missingCol)
        console.warn(`Dropped missing leads column '${missingCol}' and retrying insert:`, errSummary)
        continue
      }

      // Case 2: Legacy NOT NULL constraint (23502) where production expects an older column alias
      const notNullMatch = errMsg.match(/null value in column "([a-z0-9_]+)"(?: of relation "leads")? violates not-null constraint/i)
      const requiredCol = notNullMatch?.[1] || null

      if (
        requiredCol &&
        Object.prototype.hasOwnProperty.call(LEGACY_REQUIRED_ALIASES, requiredCol) &&
        !Object.prototype.hasOwnProperty.call(workingPayload, requiredCol)
      ) {
        workingPayload[requiredCol] = LEGACY_REQUIRED_ALIASES[requiredCol]
        console.warn(`Populated legacy required leads column '${requiredCol}' and retrying insert:`, errSummary)
        continue
      }

      console.error('Lead insertion database warning (proceeding to notification dispatch so lead is never lost):', insertError || errSummary)
      leadId = 'lead_offline_' + Date.now()
      break
    }

    if (!insertedRow && !leadId) {
      leadId = 'lead_offline_' + Date.now()
    }
  } else {
    leadId = insertedRow?.id
    persistedColumns = ['phone', 'contact_time']
  }

  const dbPersisted = Boolean(leadId && !leadId.startsWith('lead_offline_'))

  if (isTest && dbPersisted && leadId) {
    try {
      await supabase.from('leads').delete().eq('id', leadId)
    } catch (cleanupErr) {
      console.warn('Canary test lead cleanup warning:', cleanupErr)
    }
  }

  // ── 6. Agentic Engine Case Dossier Pre-flight & Territorial Lock ──────────
  const figures = getLeadFigures({
    salary: salaryNum,
    months_service: monthsNum,
    offer_amount: offerNum,
    discrimination: effectiveHasDiscrimination,
    benchmark_data: { calc_inputs: calcInputs },
  })

  let preFlightDossier = null
  try {
    preFlightDossier = await AgenticOrchestrator.executeCaseDossier({
      matterId: dbPersisted && leadId ? leadId : triage.triageId,
      leadId: dbPersisted && leadId ? leadId : undefined,
      skipLockInsert: isTest || !dbPersisted,
      firstName,
      lastName: lastName || undefined,
      email: normalizedEmail,
      phone: rawPhone,
      postcode: postcode || undefined,
      ...getDossierFigures(figures),
      partnerId: partnerId || undefined,
      sourceUrl: sourceUrl || undefined,
      consentVerified: true,
    })
  } catch (dErr) {
    console.warn('Agentic dossier generation non-fatal fallback:', dErr)
  }

  const preFlightSummary: PreFlightDossierEmailSummary | null = preFlightDossier
    ? {
        dossierId: preFlightDossier.dossierId,
        ...getEmailFigures(figures),
        captiveSteeringSeverity: preFlightDossier.threatAssessment.severity,
        s203RedFlagCount: preFlightDossier.contractAudit.redFlags.length,
        matchedFirmId: preFlightDossier.territorialRouting?.matchedFirmId ?? null,
        matchedFirmName: preFlightDossier.territorialRouting?.matchedFirmName ?? null,
        lockExpiresAt: preFlightDossier.territorialRouting?.lockExpiresAt ?? null,
      }
    : null

  // ── 7. Deferred Notification Dispatch (2-minute grace window) ─────────────
  let dossierEmailId: string | null = null
  let dossierMessageId: string | undefined = undefined

  if (!isTest) {
    try {
      const scheduledAt = new Date(Date.now() + 2 * 60 * 1000).toISOString()
      const emailRes = await sendSolicitorDossierEmail({
        leadId,
        displayName,
        normalizedEmail,
        rawPhone,
        safeContactTime,
        postcode,
        postcodeRegion,
        salaryNum,
        offerNum,
        monthsNum,
        triage,
        partnerCheck,
        conflictCheck: null,
        preFlightSummary,
        scheduledAt,
        disputeReason: input.disputeReason,
        hasDiscrimination: effectiveHasDiscrimination,
      })
      dossierEmailId = emailRes.emailId
      dossierMessageId = emailRes.messageId
    } catch (emailErr) {
      console.error('Owner notification email failed (non-fatal):', emailErr)
    }

    if (dbPersisted && leadId && !droppedColumns.includes('benchmark_data')) {
      try {
        const updatedBenchmark = {
          ...(typeof effectiveBenchmarkData === 'object' && effectiveBenchmarkData !== null
            ? effectiveBenchmarkData
            : {}),
          ...(preFlightSummary ? { pre_flight_dossier: preFlightSummary } : {}),
          dossier_email_id: dossierEmailId,
          dossier_message_id: dossierMessageId,
          dossier_dispatched: false,
          dossier_snapshot: {
            displayName,
            triage,
            partnerCheck,
            preFlightSummary,
            disputeReason: input.disputeReason || null,
            hasDiscrimination: effectiveHasDiscrimination,
          },
        }
        await supabase
          .from('leads')
          .update({ benchmark_data: updatedBenchmark })
          .eq('id', leadId)
      } catch (benchErr) {
        console.warn('Lead benchmark_data pre-flight persistence warning:', benchErr)
      }
    }
  }

  // ── Confirmation to employee (Non-fatal) ──────────────────────────────────
  if (!isTest && resend) {
    try {
      const baseAppUrl = 'https://settlementcheck.co.uk'
      const hasCalcParams = Boolean(
        (sourceUrl && sourceUrl.includes('/results/?')) ||
        (salaryNum != null && salaryNum > 0 && offerNum != null && offerNum >= 0)
      )

      const rawCalculationUrl = (() => {
        let baseCalc = `${baseAppUrl}/calculator/`
        if (sourceUrl && sourceUrl.includes('/results/?')) {
          if (sourceUrl.startsWith('https://settlementcheck.co.uk')) baseCalc = sourceUrl
          else if (sourceUrl.startsWith('/')) baseCalc = `${baseAppUrl}${sourceUrl}`
        } else if (salaryNum != null && salaryNum > 0 && offerNum != null && offerNum >= 0) {
          const params = new URLSearchParams()
          params.set('salary', String(salaryNum))
          if (monthsNum != null && monthsNum >= 0) {
            params.set('yearsNum', String(Math.floor(monthsNum / 12)))
            params.set('monthsNum', String(monthsNum % 12))
          }
          params.set('offer', String(offerNum))
          if (input.disputeReason) params.set('reason', String(input.disputeReason))
          addCalcInputsToParams(params, calcInputs)
          baseCalc = `${baseAppUrl}/results/?${params.toString()}`
        }

        if (dbPersisted && leadId && baseCalc.includes('/results/')) {
          const urlObj = new URL(baseCalc)
          urlObj.searchParams.set('lid', leadId)
          urlObj.searchParams.set('ltok', generateLeadRevisitToken(leadId, normalizedEmail))
          return urlObj.toString()
        }
        return baseCalc
      })()

      const calculationUrl = buildTrackedUrl(rawCalculationUrl, {
        utm_source: 'email',
        utm_medium: 'email',
        utm_campaign: 'employee_call_prep',
        utm_content: hasCalcParams ? 'primary_cta_revisit_calc' : 'primary_cta_run_calc',
      })

      const recommendedGuides = selectRecommendedGuides({
        disputeReason: input.disputeReason,
        verdict,
        hasDiscrimination: effectiveHasDiscrimination,
        salaryNum,
      })

      const employeeEmail = buildEmployeeConfirmationEmail({
        firstName,
        phoneProvided,
        safeContactTime,
        calculationUrl,
        hasCalcParams,
        recommendedGuides,
      })

      const empEmailRes = await resend.emails.send({
        from: 'SettlementCheck <team@settlementcheck.co.uk>',
        replyTo: 'team@settlementcheck.co.uk',
        to: normalizedEmail,
        subject: employeeEmail.subject,
        text: employeeEmail.text,
        html: employeeEmail.html,
      })
      if (empEmailRes?.error) {
        console.error('Employee confirmation email API error (non-fatal):', empEmailRes.error)
      }
    } catch (emailErr) {
      console.error('Employee confirmation email failed (non-fatal):', emailErr)
    }
  }

  const clioPayload = preFlightDossier?.crmPayload?.clioMatterPayload || triage.clioMatterPayload
  const leapPayload = (preFlightDossier?.crmPayload as any)?.leapMatterPayload || triage.leapMatterPayload

  return {
    success: true,
    triageId: triage.triageId,
    leadId,
    phoneProvided,
    dbPersisted,
    isTest,
    dbError: dbPersisted ? null : lastDbError,
    droppedColumns,
    persistedColumns,
    triage,
    clioPayload,
    leapPayload,
    partnerVerified: partnerCheck.verified,
    partnerFirmName: partnerCheck.firmName,
  }
}
