// Evals for solicitor outreach, Phase 1. Run with: npx tsx scripts/evals/outreach-phase1-evals.ts
// Pure logic and static file checks. Never touches Supabase, Resend or the network.
import fs from 'fs'
import path from 'path'
import {
  buildShortlist,
  checkEligibility,
  POINTS,
  scoreProspect,
  SHORTLIST_THRESHOLD,
  type ProspectInput,
} from '../../lib/outreach/fit-score'
import { contactType, domainOf, isSuppressed, normaliseEmail } from '../../lib/outreach/contact'

let total = 0
let passed = 0
const failures: string[] = []
function assert(condition: boolean, message: string, detail?: unknown) {
  total++
  if (condition) {
    passed++
    console.log(`  ✓ [PASS] ${message}`)
  } else {
    failures.push(message)
    console.error(`  ✗ [FAIL] ${message}${detail !== undefined ? ` | got: ${JSON.stringify(detail)}` : ''}`)
  }
}
function section(name: string) {
  console.log(`\n--- ${name} ---`)
}

function firm(over: Partial<ProspectInput> = {}): ProspectInput {
  return {
    firmName: 'Example Employment Law Ltd',
    legalForm: 'company',
    sraAuthorised: true,
    englandAndWales: true,
    actsForEmployees: true,
    hasSettlementOffer: true,
    firmSize: 'small',
    hasLiveSraIssue: false,
    region: 'North West',
    regionEnquiries90d: 10,
    suppressed: false,
    ...over,
  }
}

section('Eligibility (PECR, SRA, employer-only, suppression)')
assert(checkEligibility(firm()).eligible, 'company, authorised, England and Wales: eligible')
assert(checkEligibility(firm({ legalForm: 'llp' })).eligible, 'LLP: eligible')
assert(checkEligibility(firm({ legalForm: 'abs' })).eligible, 'ABS (licensed body): eligible')
assert(!checkEligibility(firm({ legalForm: 'sole_practice' })).eligible, 'sole practice: not eligible (PECR individual)')
assert(!checkEligibility(firm({ legalForm: 'partnership' })).eligible, 'partnership: not eligible (PECR individual)')
assert(
  (checkEligibility(firm({ legalForm: 'partnership' })).reason ?? '').includes('PECR'),
  'partnership reason names PECR'
)
assert(!checkEligibility(firm({ legalForm: 'unknown' })).eligible, 'unknown organisation type: not eligible')
assert(!checkEligibility(firm({ sraAuthorised: false })).eligible, 'not SRA-authorised: not eligible')
assert(!checkEligibility(firm({ englandAndWales: false })).eligible, 'outside England and Wales: not eligible')
assert(!checkEligibility(firm({ actsForEmployees: false })).eligible, 'employer-only firm: not eligible')
assert(checkEligibility(firm({ actsForEmployees: null })).eligible, 'unchecked employee work: still eligible')
assert(!checkEligibility(firm({ suppressed: true })).eligible, 'suppressed: not eligible')
assert(
  checkEligibility(firm({ suppressed: true, legalForm: 'partnership' })).reason === 'On the do-not-contact list.',
  'suppression is reported first'
)

section('Score arithmetic')
const full = scoreProspect(firm())
assert(full.score === 100, 'every signal present scores 100', full.score)
assert(full.shortlisted, 'full score is shortlisted')
assert(full.reasons.length === 5, 'one reason per signal', full.reasons)
assert(scoreProspect(firm({ regionEnquiries90d: 0 })).score === 70, 'no regional demand removes 30 points')
assert(scoreProspect(firm({ regionEnquiries90d: 2 })).score === 76, '2 enquiries give 6 demand points')
assert(scoreProspect(firm({ regionEnquiries90d: 50 })).score === 100, 'demand points cap at 30')
assert(scoreProspect(firm({ regionEnquiries90d: -4 })).score === 70, 'negative counts are treated as 0')
assert(scoreProspect(firm({ regionEnquiries90d: Number.NaN })).score === 70, 'NaN counts are treated as 0')
assert(scoreProspect(firm({ actsForEmployees: null })).score === 100 - POINTS.actsForEmployees, 'unchecked employee work scores 0 for that signal')
assert(scoreProspect(firm({ hasSettlementOffer: false })).score === 100 - POINTS.settlementOffer, 'no settlement page removes 20')
assert(scoreProspect(firm({ firmSize: 'large' })).score === 100 - POINTS.smallOrMedium, 'large firm removes 10')
assert(scoreProspect(firm({ hasLiveSraIssue: true })).score === 100 - POINTS.noLiveSraIssue, 'live SRA issue removes 15')
assert(scoreProspect(firm({ hasLiveSraIssue: null })).score === 100 - POINTS.noLiveSraIssue, 'unchecked SRA watchdog removes 15')
const ineligibleHigh = scoreProspect(firm({ legalForm: 'partnership' }))
assert(ineligibleHigh.score === 100 && !ineligibleHigh.shortlisted, 'a high score never shortlists an ineligible firm')
const atThreshold = scoreProspect(firm({ regionEnquiries90d: 0, firmSize: 'large' }))
assert(atThreshold.score === SHORTLIST_THRESHOLD && atThreshold.shortlisted, 'exactly 60 is shortlisted', atThreshold.score)
const belowThreshold = scoreProspect(firm({ regionEnquiries90d: 0, firmSize: 'large', hasLiveSraIssue: null }))
assert(belowThreshold.score < SHORTLIST_THRESHOLD && !belowThreshold.shortlisted, 'below 60 is not shortlisted', belowThreshold.score)

section('Reasons never state a regional count under 3')
const fewReasons = scoreProspect(firm({ regionEnquiries90d: 2 })).reasons.join(' ')
assert(fewReasons.includes('fewer than 3'), 'under 3 enquiries is shown as "fewer than 3"', fewReasons)
assert(!/\b2 enquiries\b/.test(fewReasons), 'the exact count under 3 is not shown')
assert(scoreProspect(firm({ regionEnquiries90d: 7 })).reasons[0].includes('7 enquiries'), '3 or more shows the count')
assert(!full.reasons.join(' ').includes('\u2014'), 'reasons contain no em dashes')

section('Shortlist ordering and limit')
const list = buildShortlist(
  [
    { id: 'a', prospect: firm({ firmName: 'Beta Law LLP', legalForm: 'llp' }) },
    { id: 'b', prospect: firm({ firmName: 'Alpha Law Ltd' }) },
    { id: 'c', prospect: firm({ firmName: 'Gamma Partners', legalForm: 'partnership' }) },
    { id: 'd', prospect: firm({ firmName: 'Delta Law Ltd', regionEnquiries90d: 0, firmSize: 'large', hasLiveSraIssue: null }) },
    { id: 'e', prospect: firm({ firmName: 'Epsilon Law Ltd', regionEnquiries90d: 4 }) },
  ],
  20
)
assert(list.map((x) => x.id).join(',') === 'b,a,e', 'best first, ties by name, ineligible and low scores dropped', list.map((x) => x.id))
assert(buildShortlist([{ prospect: firm() }, { prospect: firm() }, { prospect: firm() }], 2).length === 2, 'limit is applied')
assert(buildShortlist([{ prospect: firm() }], 0).length === 1, 'invalid limit falls back to 20')

section('Contact helpers')
assert(normaliseEmail('  Employment@Firm.CO.UK ') === 'employment@firm.co.uk', 'emails are trimmed and lower-cased')
assert(normaliseEmail('not-an-email') === null, 'invalid email returns null')
assert(domainOf('Jane.Smith@Firm.co.uk') === 'firm.co.uk', 'domain is extracted')
assert(contactType('employment@firm.co.uk') === 'generic', 'employment@ is generic')
assert(contactType('info@firm.co.uk') === 'generic', 'info@ is generic')
assert(contactType('employmentteam@firm.co.uk') === 'generic', 'anything containing "employment" is generic')
assert(contactType('jane.smith@firm.co.uk') === 'named', 'a person\'s address is named')
assert(contactType('nope') === null, 'invalid address has no type')
const sup = { emails: new Set(['optout@firm.co.uk']), domains: new Set(['blocked.co.uk']) }
assert(isSuppressed('OptOut@Firm.co.uk', sup), 'suppressed address matches case-insensitively')
assert(isSuppressed('anyone@blocked.co.uk', sup), 'suppressed domain blocks every address on it')
assert(!isSuppressed('employment@firm.co.uk', sup), 'other addresses on a non-blocked domain are allowed')
assert(!isSuppressed(null, sup), 'missing address is not treated as suppressed')

section('Migration safety (static)')
const migPath = path.join(process.cwd(), 'supabase', 'migrations', '20270103_outreach_phase1.sql')
const mig = fs.existsSync(migPath) ? fs.readFileSync(migPath, 'utf8') : ''
assert(mig.length > 0, 'outreach migration exists')
for (const t of ['outreach_prospects', 'outreach_messages', 'outreach_suppression']) {
  assert(mig.includes(`alter table public.${t} enable row level security`), `${t}: row level security on`)
  assert(mig.includes(`revoke all on table public.${t} from public, anon, authenticated`), `${t}: no public access`)
}
assert(/before update or delete on public\.outreach_suppression/.test(mig), 'suppression rows cannot be updated or deleted')
assert(/before truncate on public\.outreach_suppression/.test(mig), 'suppression table cannot be truncated')
assert(!/create policy/i.test(mig), 'no row level security policies (server only)')
assert(!/\bleads\b/.test(mig.replace(/--.*$/gm, '')), 'migration does not touch employee lead tables')

section('No em dashes in outreach code')
for (const f of ['lib/outreach/fit-score.ts', 'lib/outreach/contact.ts']) {
  const text = fs.readFileSync(path.join(process.cwd(), f), 'utf8')
  assert(!text.includes('\u2014'), `${f}: no em dashes`)
}

console.log('\n====================================================')
console.log(` Outreach Phase 1 evals: ${passed}/${total} passed`)
if (failures.length > 0) {
  console.log(` ${failures.length} failed:`)
  for (const f of failures) console.log(`   - ${f}`)
  console.log('====================================================\n')
  process.exit(1)
}
console.log(' All outreach Phase 1 checks passed.')
console.log('====================================================\n')
