/**
 * What a solicitor is told must match what the employee was shown, and must never include a figure
 * nobody gave. Covers the portal card, the case file and the dossier email.
 */
import { executeCaseDossierGraph } from '../../lib/agentic-engine/langgraph/case-dossier/case-dossier-graph'
import { getMinimumShortfall, getVerdict } from '../../lib/calculations'
import { addCalcInputsToParams, calcInputsChanged, getDossierFigures, getEmailFigures, getLeadFigures, parseCalcInputs, toStrategicVerdict } from '../../lib/leads/calc-inputs'
import { buildSolicitorDossierEmail } from '../../lib/leads/lead-ingestion-service'
import { buildPortalMatterView, type RawPortalClaim, type RawPortalLead } from '../../lib/leads/portal-matter-view'
import { detectAndCounterCaptiveSteeringTool } from '../../lib/agentic-engine/tools/threat-counter-tools'
import { evaluateSraLeadTriage } from '../../lib/leads/triage-contract'

// Evals must not read the live database, as in eval-runner.mjs. The client is only created on first use.
for (const key of ['SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']) {
  delete process.env[key]
}

let failed = 0
function check(ok: boolean, label: string) {
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`)
}

const NOW = new Date('2026-12-21T10:00:00Z')
const claim: RawPortalClaim = {
  id: 'c1', dossier_id: 'd1', lead_id: 'l1', panel_firm_id: 'f1', status: 'claimed',
  locked_at: '2026-12-21T09:00:00Z', expires_at: '2026-12-21T15:00:00Z', claimed_at: '2026-12-21T09:30:00Z',
  notes: null, created_at: '2026-12-21T09:00:00Z',
}
function lead(calc: Record<string, unknown> | null, over: Partial<RawPortalLead> = {}): RawPortalLead {
  return {
    id: 'l1', created_at: '2026-12-21T09:00:00Z', first_name: 'Alex', email: 'alex@example.com', phone: null,
    postcode: null, postcode_region: null, salary: 45000, age: null, months_service: 72, years_service: null,
    offer_amount: 4000, reason: null, discrimination: null, discrimination_flag: null,
    benchmark_data: calc ? { calc_inputs: calc } : null,
    closed_at: null, closed_reason: null, no_match_email_sent_at: null, ...over,
  }
}
async function caseFile(row: RawPortalLead) {
  const f = getLeadFigures(row)
  const out = await executeCaseDossierGraph({
    matterId: 'eval_figures', skipLockInsert: true, ...getDossierFigures(f),
  })
  return out.dossier
}
function portal(row: RawPortalLead) {
  const built = buildPortalMatterView(claim, row, [], NOW)
  if (!built.ok) throw new Error(built.reason)
  return built.matter
}

async function main() {
  // Every combination: portal and case file agree with the employee's own results page.
  let cases = 0
  let mismatch = ''
  for (const reason of ['redundancy', 'redundancy_collective', 'dismissal', 'mutual', 'other'])
    for (const onTop of [true, false])
      for (const notice of [0, 10, 39])
        for (const months of [8, 30, 72])
          for (const offer of [4000, 30000]) {
            const calc = { age: 42, reason, discrimination: 'no', contractual_notice_weeks: notice, offer_includes_notice: !onTop, jurisdiction: 'GB' }
            const row = lead(calc, { months_service: months, offer_amount: offer })
            const want = getVerdict(45000, months, 42, offer, reason, 'no', notice, 'GB', !onTop)
            const short = getMinimumShortfall(want)
            const p = portal(row)
            const d = await caseFile(row)
            const got = [p.statutoryFloor, d.matterSummary.keyFigures.statutoryMinimum, Math.max(0, (p.statutoryFloor ?? 0) - p.effectiveOffer), d.statutoryAnalysis.statutoryShortfallDelta, d.matterSummary.strategicVerdict]
            if (JSON.stringify(got) !== JSON.stringify([want.minimum, want.minimum, short, short, toStrategicVerdict(want.verdict)]) && !mismatch)
              mismatch = `${JSON.stringify({ reason, onTop, notice, months, offer })}: ${got} vs ${want.minimum}, ${short}`
            cases++
          }
  check(!mismatch, `Portal and case file match the employee's results page in ${cases} cases ${mismatch}`)

  const onTop = lead({ age: 42, reason: 'redundancy', discrimination: 'no', contractual_notice_weeks: 4, offer_includes_notice: false, jurisdiction: 'GB' })
  check((await caseFile(onTop)).statutoryAnalysis.statutoryShortfallDelta === 882, 'Case file shows £882 short when notice is paid on top, not £6,074')

  const dismissed = lead({ age: 42, reason: 'dismissal', discrimination: 'no', contractual_notice_weeks: 0, offer_includes_notice: true, jurisdiction: 'GB' })
  const dismissedFile = await caseFile(dismissed)
  check(
    portal(dismissed).statutoryFloor === 5192 && dismissedFile.matterSummary.keyFigures.statutoryMinimum === 5192 && dismissedFile.statutoryAnalysis.statutoryRedundancyPay === 0,
    'Dismissal: the minimum is notice pay only, with no redundancy pay or basic award'
  )

  // Nothing is invented when details are missing.
  const bare = lead(null, { salary: null, months_service: null, offer_amount: null })
  const bareFile = (await caseFile(bare)).matterSummary.keyFigures
  const barePortal = portal(bare)
  check(bareFile.employerLegalFeeOffered === null && barePortal.employerLegalFee === null, 'No fee contribution is shown unless one was recorded')
  check(bareFile.statutoryMinimum === null && barePortal.statutoryFloor === null, 'No minimum is shown when salary or service is missing')
  check(bareFile.age === null && barePortal.age === null, 'No age is shown unless one was given')
  check(getLeadFigures(lead(null)).result?.redundancy === 0, 'An unknown reason never adds redundancy pay')
  const old = lead(null)
  ;(old as any).benchmark_data = { dossier_snapshot: { disputeReason: 'redundancy' } }
  check((getLeadFigures(old).result?.redundancy ?? 0) > 0, 'Older leads still use the reason saved with their email')

  // The email.
  const mail = (offer: number | null, pre: any) =>
    buildSolicitorDossierEmail({
      displayName: 'Alex', normalizedEmail: 'alex@example.com', rawPhone: '', safeContactTime: 'Morning', postcode: null, postcodeRegion: null,
      salaryNum: 45000, offerNum: offer, monthsNum: 72, partnerCheck: { verified: false }, preFlightSummary: pre,
      triage: evaluateSraLeadTriage({ firstName: 'Alex', email: 'alex@example.com', phone: '', salary: 45000, monthsService: 72, offerAmount: offer, verdict: 'BELOW_MINIMUM' }),
    })
  const pre = { dossierId: 'd1', strategicVerdict: null, statutoryMinimum: 10074, statutoryShortfallDelta: 882, noticePaidOnTop: 5192, captiveSteeringSeverity: 'none', s203RedFlagCount: 0 }
  const m = mail(4000, pre)
  check([m.text, m.html].every((t) => t.includes('£4,000 plus £5,192 notice pay on top') && t.includes('£882 shortfall')), 'Email states notice pay on top and the right shortfall')
  check([m.text, m.html].every((t) => t.includes('Not recorded (typical contribution') && !/£500 \+ VAT (recorded|offered)/.test(t)), 'Email does not claim a fee contribution was offered')
  check(mail(null, null).text.includes('no offer recorded'), 'Email says plainly when there is no offer')

  const niTriage = evaluateSraLeadTriage({ firstName: 'Alex', email: 'alex@example.com', phone: '', salary: 45000, monthsService: 10, jurisdiction: 'NI', isStillEmployed: false, terminationDate: '2026-12-01' })
  const niText = JSON.stringify([niTriage.sraComplianceNotes, niTriage.regulatoryLimitation])
  check(niText.includes('1 year') && niText.includes('£123,785') && !/uncapped|6 months|s\.108|Section 203/.test(niText) && niTriage.employment.qualifyingPeriodMonths === 12, 'Northern Ireland matters are never given Great Britain rules')
  check(portal(lead({ reason: 'redundancy' })).redundancyAssumesAge && !portal(lead({ reason: 'redundancy', age: 50 })).redundancyAssumesAge, 'Portal says when redundancy pay assumes an age')
  check(mail(4000, { ...pre, redundancyAssumesAge: true }).html.includes('assumes age 40'), 'Email says when redundancy pay assumes an age')

  // Corrections always reach the solicitor.
  const saved = parseCalcInputs({ age: 42, reason: 'redundancy', discrimination: 'no', contractualNotice: 4, offerIncludesNotice: true, jurisdiction: 'GB' })!
  const edits = [{ age: 43 }, { reason: 'dismissal' }, { discrimination: 'yes' as const }, { contractual_notice_weeks: 10 }, { offer_includes_notice: false }, { jurisdiction: 'NI' as const }]
  check(edits.every((e) => calcInputsChanged(saved, { ...saved, ...e })) && !calcInputsChanged(saved, { ...saved }) && !calcInputsChanged(null, saved), 'A change to any one answer counts as an update')

  // Missing service or salary: no verdict, no tax split, no claim about qualifying service.
  const noService = lead({ reason: 'redundancy' }, { months_service: null, offer_amount: 40000 })
  const nsFile = (await caseFile(noService)).matterSummary
  check(nsFile.strategicVerdict === null && nsFile.keyFigures.tenureYears === null && portal(noService).taxFreeAmount === null && portal(noService).yearsOfService === null, 'Missing service: no verdict, years or tax split anywhere')
  const nsText = JSON.stringify(evaluateSraLeadTriage({ firstName: 'Alex', email: 'alex@example.com', phone: '', salary: 45000 }))
  check(nsText.includes('has not been assessed') && !nsText.includes('unavailable') && !nsText.includes('TACTICAL'), 'Missing service never becomes "cannot claim unfair dismissal"')
  const partYear = await caseFile(lead({ reason: 'redundancy', age: 42 }, { months_service: 78 }))
  check(JSON.stringify(partYear.crmPayload).includes('6y 6m'), 'Case export keeps part years')

  // Older leads: answers recovered from the results link, stale figures never reused.
  const linked = lead(null, { source_url: '/results/?salary=45000&age=42&reason=redundancy&contractualNotice=4&offerIncludesNotice=false&discrimination=no' })
  check(getLeadFigures(linked).shortfall === 882 && !getLeadFigures(linked).noticeAssumed, 'Older lead: notice, age and reason recovered from its results link')
  check(portal(lead(null)).noticeAssumed && mail(4000, { ...pre, ...getEmailFigures(getLeadFigures(lead(null))) }).text.includes('assumed to include notice pay'), 'An unrecorded notice answer is labelled as an assumption')

  // The draft fee letter: for the solicitor, and only with fees that exist.
  const steer = (agreementText: string, employerOfferedFee?: number) =>
    detectAndCounterCaptiveSteeringTool.execute({ agreementText, employerOfferedFee, employeeName: 'Alex', employerName: 'the Employer' }) as any
  const noFee = steer('Fees are paid only if using our preferred solicitor.')
  check(noFee.counterNoticeDraft && !noFee.counterNoticeDraft.includes('£') && !noFee.feePenaltyAmount, 'Fee letter names no amount when none was recorded')
  const twoFees = steer('We will pay £500 plus VAT ONLY IF the Employee uses our panel solicitor. An independent solicitor will be capped at £200 plus VAT.')
  check(twoFees.counterNoticeDraft.includes('£500 if') && twoFees.counterNoticeDraft.includes('£200 otherwise') && !twoFees.counterNoticeDraft.includes('+ VAT') && twoFees.feePenaltyAmount === 300, 'Fee letter quotes the two amounts in the agreement')
  check([noFee, twoFees].every((x) => x.counterNoticeDraft.startsWith('DRAFT FOR THE INSTRUCTED SOLICITOR') && !/statutory right|ACAS|Rule 2\.1|Dear HR|\bI am\b|\u2014/.test(JSON.stringify(x))), 'Fee letter is the solicitor\'s own draft and claims no right that does not exist')
  check(!steer('An independent solicitor may be used. We contribute £350 plus VAT.').hasCaptiveSteering, 'An ordinary contribution is not reported as steering')

  // Untrusted input.
  const cleaned = parseCalcInputs({ age: 'abc', reason: '<script>', offerIncludesNotice: 'false', contractualNotice: -5, jurisdiction: 'FR', extra: 'x' })
  check(JSON.stringify(cleaned) === JSON.stringify({ age: null, reason: null, discrimination: null, contractual_notice_weeks: null, offer_includes_notice: false, jurisdiction: null }), 'Answers from the browser are cleaned, and unknown fields dropped')
  check(parseCalcInputs(null) === null && parseCalcInputs({ age: 5 }) === null, 'Empty or unusable answers are not stored')
  const params = new URLSearchParams()
  addCalcInputsToParams(params, parseCalcInputs({ age: 42, offerIncludesNotice: 'false', contractualNotice: 4, reason: 'redundancy' }))
  check(params.get('offerIncludesNotice') === 'false' && params.get('age') === '42' && params.get('contractualNotice') === '4', 'Return links keep the notice answer and age')

  if (failed) {
    console.error(`\n${failed} lead figure eval(s) failed.`)
    process.exit(1)
  }
  console.log('\nAll lead figure evals passed.')
}
main().catch((err) => {
  console.error(err)
  process.exit(1)
})
