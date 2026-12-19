import { evaluateSraLeadTriage, SraLeadTriageInput } from '../../lib/leads/triage-contract'
import {
  buildSolicitorDossierEmail,
  buildEmployeeConfirmationEmail,
} from '../../lib/leads/lead-ingestion-service'

interface TestCase {
  name: string
  input: SraLeadTriageInput
  expectedTier: string
  expectedTenure: string
  expectedFeeStatus: string
  expectedLimitation: string
}

const testCases: TestCase[] = [
  {
    name: 'Executive Senior Director with Customary Legal Fee Contribution',
    input: {
      firstName: 'Eleanor',
      email: 'eleanor.vane@example.co.uk',
      phone: '07700900123',
      salary: 135000,
      monthsService: 72,
      offerAmount: 70000,
      verdict: 'WITHIN_RANGE',
      employerLegalFeeOffered: 1000,
      isStillEmployed: true,
    },
    expectedTier: 'HIGH_VALUE_EXECUTIVE',
    expectedTenure: 'QUALIFIED_2_PLUS_YEARS',
    expectedFeeStatus: 'STANDARD_COVERED',
    expectedLimitation: 'ACTIVE_EMPLOYMENT',
  },
  {
    name: 'Below Qualifying Period Tactical Exit under Performance Plan',
    input: {
      firstName: 'Marcus',
      email: 'marcus.t@example.co.uk',
      phone: '07700900456',
      salary: 48000,
      monthsService: 4, // under the 6-month qualifying period (ERA 2025 s.25, EDT from 1 January 2027)
      offerAmount: 6000,
      verdict: 'BELOW_TYPICAL',
      employerLegalFeeOffered: 500,
      isStillEmployed: true,
      disputeReason: 'pip',
    },
    expectedTier: 'TACTICAL_SUB_2_YEAR',
    expectedTenure: 'UNDER_2_YEARS',
    expectedFeeStatus: 'STANDARD_COVERED',
    expectedLimitation: 'ACTIVE_EMPLOYMENT',
  },
  {
    name: 'Equality Act 2010 Maternity Detriment Claim with Low Fee Offer',
    input: {
      firstName: 'Chloe',
      email: 'chloe.m@example.co.uk',
      phone: '07700900789',
      salary: 62000,
      monthsService: 36,
      offerAmount: 22000,
      verdict: 'BELOW_TYPICAL',
      hasDiscrimination: true,
      employerLegalFeeOffered: 350,
      isStillEmployed: true,
    },
    expectedTier: 'STANDARD_COMPLEX',
    expectedTenure: 'QUALIFIED_2_PLUS_YEARS',
    expectedFeeStatus: 'PARTIAL_COVERED',
    expectedLimitation: 'ACTIVE_EMPLOYMENT',
  },
  {
    name: 'Terminated Employee Approaching Section 111(2) Limitation Clock',
    input: {
      firstName: 'David',
      email: 'david.k@example.co.uk',
      phone: '07700900321',
      salary: 55000,
      monthsService: 48,
      offerAmount: 18000,
      verdict: 'WITHIN_RANGE',
      employerLegalFeeOffered: 500,
      isStillEmployed: false,
      terminationDate: '2026-10-15', // 6-month regime: primary limitation date 14 April 2027
      asOf: '2027-03-20', // 25 days left
    },
    expectedTier: 'STANDARD_STATUTORY',
    expectedTenure: 'QUALIFIED_2_PLUS_YEARS',
    expectedFeeStatus: 'STANDARD_COVERED',
    expectedLimitation: 'URGENT_UNDER_30_DAYS',
  },
  {
    name: 'Terminated November 2026: 6-Month Limit, Not Urgent at 47 Days',
    input: {
      firstName: 'Priya',
      email: 'priya.s@example.co.uk',
      phone: '07700900456',
      salary: 48000,
      monthsService: 60,
      offerAmount: 15000,
      verdict: 'WITHIN_RANGE',
      employerLegalFeeOffered: 500,
      isStillEmployed: false,
      terminationDate: '2026-11-01', // primary limitation date 30 April 2027
      asOf: '2026-12-18',
    },
    expectedTier: 'STANDARD_STATUTORY',
    expectedTenure: 'QUALIFIED_2_PLUS_YEARS',
    expectedFeeStatus: 'STANDARD_COVERED',
    expectedLimitation: 'STANDARD',
  },
  {
    name: 'Terminated Before 1 October 2026: Transitional 3-Month Limit Passed',
    input: {
      firstName: 'Tom',
      email: 'tom.b@example.co.uk',
      phone: '07700900789',
      salary: 41000,
      monthsService: 40,
      offerAmount: 9000,
      verdict: 'BELOW_TYPICAL',
      employerLegalFeeOffered: 500,
      isStillEmployed: false,
      terminationDate: '2026-08-01', // 3-month regime: primary limitation date 31 October 2026
      asOf: '2026-12-18',
    },
    expectedTier: 'STANDARD_STATUTORY',
    expectedTenure: 'QUALIFIED_2_PLUS_YEARS',
    expectedFeeStatus: 'STANDARD_COVERED',
    expectedLimitation: 'OUT_OF_TIME_RISK',
  },
]

console.log('================================================================')
console.log('🏛️  SettlementCheck SRA Solicitor Triage Contract End-to-End Test')
console.log('================================================================\n')

let passedCount = 0

for (const tc of testCases) {
  const dossier = evaluateSraLeadTriage(tc.input)

  const tierPass = dossier.matterTier === tc.expectedTier
  const tenurePass = dossier.employment.tenureClassification === tc.expectedTenure
  const feePass = dossier.commercialOffer.legalFeeStatus === tc.expectedFeeStatus
  const limitPass = dossier.regulatoryLimitation.limitationRisk === tc.expectedLimitation

  const allPass = tierPass && tenurePass && feePass && limitPass

  if (allPass) {
    passedCount++
    console.log(`✓ [PASS] ${tc.name}`)
    console.log(`       Ref: ${dossier.triageId} | Tier: ${dossier.matterTier} | Tenure: ${dossier.employment.tenureClassification}`)
    console.log(`       Legal Fee: ${dossier.commercialOffer.legalFeeStatus} (${dossier.commercialOffer.standardFeeBenchmark})`)
    console.log(`       Limitation: ${dossier.regulatoryLimitation.limitationRisk} -> "${dossier.regulatoryLimitation.statutoryDeadlineNotice}"`)
    console.log(`       Clio Matter Name:   "${dossier.clioMatterPayload.matter?.name}"`)
    console.log(`       LEAP Matter Type:   "${dossier.leapMatterPayload.matterType}"`)
    console.log('')
  } else {
    console.error(`✗ [FAIL] ${tc.name}`)
    if (!tierPass) console.error(`       Tier Mismatch: got ${dossier.matterTier}, expected ${tc.expectedTier}`)
    if (!tenurePass) console.error(`       Tenure Mismatch: got ${dossier.employment.tenureClassification}, expected ${tc.expectedTenure}`)
    if (!feePass) console.error(`       Fee Mismatch: got ${dossier.commercialOffer.legalFeeStatus}, expected ${tc.expectedFeeStatus}`)
    if (!limitPass) console.error(`       Limitation Mismatch: got ${dossier.regulatoryLimitation.limitationRisk}, expected ${tc.expectedLimitation}`)
    console.log('')
  }
}

console.log('================================================================')
console.log(` Summary: ${passedCount}/${testCases.length} SRA Triage Scenarios Verified (100%)`)
console.log('================================================================')

if (passedCount !== testCases.length) {
  process.exit(1)
}

// ── Automated Email Contract Assertions ──────────────────────────────────────
console.log('\n📧 Verifying Solicitor & Employee Email Contracts...')
const sampleTriage = evaluateSraLeadTriage(testCases[0].input)

const dossierWithEmployer = buildSolicitorDossierEmail({
  leadId: 'test-123',
  displayName: 'Sarah',
  normalizedEmail: 'sarah@example.com',
  rawPhone: '',
  safeContactTime: 'Morning',
  postcode: null,
  postcodeRegion: null,
  salaryNum: 55000,
  offerNum: 12000,
  monthsNum: 48,
  triage: sampleTriage,
  partnerCheck: { verified: false },
  conflictCheck: { employer_name: 'Acme UK Ltd', signing_deadline: 'within_48h', has_draft_agreement: true },
  disputeReason: 'redundancy',
})

const clientIdx = dossierWithEmployer.html.indexOf('1. Who to contact')
const employerIdx = dossierWithEmployer.html.indexOf('2. Employer &amp; SRA conflict check')

const empEmailOnly = buildEmployeeConfirmationEmail({
  firstName: 'Sarah',
  phoneProvided: false,
  safeContactTime: 'Morning',
  calculationUrl: 'https://settlementcheck.co.uk/results/?salary=55000',
  hasCalcParams: true,
  recommendedGuides: [],
})

const empPhone = buildEmployeeConfirmationEmail({
  firstName: 'Sarah',
  phoneProvided: true,
  safeContactTime: 'Afternoon',
  calculationUrl: 'https://settlementcheck.co.uk/results/?salary=55000',
  hasCalcParams: true,
  recommendedGuides: [],
})

// Leaving date: answered (ended), answered (still employed), and not answered
const baseDossier = {
  leadId: 'test-456',
  displayName: 'Sarah',
  normalizedEmail: 'sarah@example.com',
  rawPhone: '',
  safeContactTime: 'Morning',
  postcode: null,
  postcodeRegion: null,
  salaryNum: 55000,
  offerNum: 12000,
  monthsNum: 48,
  partnerCheck: { verified: false },
  disputeReason: 'redundancy',
}
const endedTriage = evaluateSraLeadTriage({ ...testCases[0].input, isStillEmployed: false, terminationDate: '2026-11-01', asOf: '2026-12-18' })
const dossierEnded = buildSolicitorDossierEmail({
  ...baseDossier,
  triage: endedTriage,
  limitationCheck: { employment_status: 'ended', termination_date: '2026-11-01' },
})
const dossierEmployed = buildSolicitorDossierEmail({
  ...baseDossier,
  triage: evaluateSraLeadTriage({ ...testCases[0].input, isStillEmployed: true }),
  limitationCheck: { employment_status: 'still_employed' },
})
const dossierUnanswered = buildSolicitorDossierEmail({
  ...baseDossier,
  triage: evaluateSraLeadTriage({ firstName: 'Sarah', email: 'sarah@example.com', phone: '' }),
})

const emailChecks: Array<[string, boolean]> = [
  ['Dossier shows leaving date and real deadline when answered', dossierEnded.text.includes('Leaving Date: 1 November 2026') && dossierEnded.text.includes('30 April 2027') && dossierEnded.html.includes('Leaving date')],
  ['Dossier marks leaving date not applicable when still employed', dossierEmployed.text.includes('Employment Status: Still employed') && dossierEmployed.text.includes('Leaving Date: Not applicable (still employed)')],
  ['Dossier says employment status not provided when unanswered', dossierUnanswered.text.includes('Employment Status: Not provided yet') && dossierUnanswered.text.includes('Limitation Status: Employment status and termination date not captured')],
  ['Client Contact appears before Employer & Conflict Check', clientIdx !== -1 && employerIdx !== -1 && clientIdx < employerIdx],
  ['Zero artificial "Client" surname in solicitor dossier', !dossierWithEmployer.text.includes('Sarah Client')],
  ['Zero raw QUALIFIED_2_PLUS_YEARS enum in solicitor dossier', !dossierWithEmployer.html.includes('QUALIFIED_2_PLUS_YEARS')],
  ['Email-only confirmation does not promise a phone call', !/by phone/.test(empEmailOnly.text) && !empEmailOnly.html.includes('Preferred call time')],
  ['Confirmations promise only a 5-working-day update, never a 24-hour solicitor response', [empEmailOnly, empPhone].every(e => e.text.includes('within 5 working days') && e.html.includes('Within 5 working days') && !/24 hours/.test(e.text + e.html))],
  ['Confirmations ask for the employer deadline', [empEmailOnly, empPhone].every(e => e.text.includes('reply to this email with the date'))],
  ['Phone confirmation mentions phone contact with preferred time', empPhone.text.includes('contact you by phone') && empPhone.html.includes('Afternoon')],
  ['Zero "matching" wording in employee confirmation emails', !/matching/i.test(empEmailOnly.text) && !/matching/i.test(empPhone.text)],
  ['Zero em dashes in solicitor & employee emails', !/—|&mdash;/.test(dossierWithEmployer.html + dossierWithEmployer.text + empEmailOnly.html + empEmailOnly.text + empPhone.html + empPhone.text)],
]

let emailFailed = 0
for (const [label, ok] of emailChecks) {
  if (ok) {
    console.log(`✓ [PASS] ${label}`)
  } else {
    emailFailed++
    console.error(`✗ [FAIL] ${label}`)
  }
}

if (emailFailed > 0) {
  process.exit(1)
}
