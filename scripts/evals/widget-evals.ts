/**
 * The embeddable widget (public/widget.js) carries its own copy of the calculator, and sends
 * enquiries to law firms. This holds the sums to lib/calculations.ts and the consent rules in place.
 */
import fs from 'fs'
import path from 'path'
import vm from 'vm'
import { getVerdict } from '../../lib/calculations'
import { buildWidgetEnquiryEmail, parseWidgetEnquiry } from '../../lib/widget/enquiry'

let failed = 0
function check(ok: boolean, label: string) {
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`)
}

// Load the real widget class without a browser.
let Widget: any
vm.runInNewContext(fs.readFileSync(path.resolve('public/widget.js'), 'utf8'), {
  URL,
  console,
  document: { currentScript: null },
  HTMLElement: class {},
  customElements: { define: (_: string, c: any) => { Widget = c } },
})

const REASONS: Record<string, string> = {
  redundancy_individual: 'redundancy', redundancy_collective: 'redundancy_collective',
  performance: 'dismissal', constructive: 'dismissal', mutual: 'mutual', unsure: 'other',
}
const NOTICE: Record<string, number> = { statutory: 0, '1m_or_less': 4, '2_3m': 10, '4_6m': 20, '6plus': 39, unsure: 0 }
const FIELDS = ['minimum', 'typicalLow', 'typicalHigh', 'typicalHighUncapped', 'redundancy', 'basicAward', 'pilon', 'noticeWeeksUsed', 'protectiveAwardMax'] as const

let cases = 0
let firstMismatch = ''
for (const salary of [18000, 39052, 62000, 140000])
  for (const age of [19, 23, 42, 61])
    for (const months of [3, 6, 18, 23, 24, 75, 120, 132, 180, 192, 252])
      for (const reason of Object.keys(REASONS))
        for (const notice of Object.keys(NOTICE))
          for (const discrimination of ['no', 'not_sure', 'yes']) {
            // Offers on and either side of each boundary, where a < or <= slip would show.
            const edges = getVerdict(salary, months, age, 0, REASONS[reason], discrimination, NOTICE[notice])
            const near = [edges.minimum, edges.typicalLow, edges.typicalHigh].flatMap((n) => [n - 1, n, n + 1])
            for (const offer of [0, 200000, ...near]) {
              const w: any = { formData: { salary: String(salary), age: String(age), yearsNum: String(Math.floor(months / 12)), monthsNum: String(months % 12), offer: String(offer), reason, noticeOption: notice, discrimination } }
              Widget.prototype.runCalculations.call(w)
              const got = w.calculatedResult
              const want: any = getVerdict(salary, months, age, offer, REASONS[reason], discrimination, NOTICE[notice])
              // With no upper limit on the range, the widget never says an offer is above it.
              const verdict = want.typicalHighUncapped && want.verdict === 'ABOVE_TYPICAL' ? 'WITHIN_RANGE' : want.verdict
              const bad = FIELDS.filter((f) => got[f] !== want[f])
              if (got.verdict !== verdict) bad.push('verdict' as any)
              if (bad.length && !firstMismatch) firstMismatch = `${JSON.stringify(w.formData)} differs on ${bad.map((f) => `${f} (${got[f]} vs ${want[f]})`).join(', ')}`
              cases++
            }
          }
check(!firstMismatch, `Widget matches the main calculator in ${cases} cases ${firstMismatch}`)

// The results screen: every figure and assumption the visitor relies on is shown.
function results(form: Record<string, string>): string {
  const w: any = { formData: { offer: '0', noticeOption: 'statutory', discrimination: 'no', monthsNum: '0', ...form }, canEnquire: false }
  Widget.prototype.runCalculations.call(w)
  const el = { innerHTML: '' }
  Widget.prototype.renderResults.call(w, el)
  return el.innerHTML
}
const dismissal = results({ salary: '40000', age: '35', yearsNum: '1', monthsNum: '6', reason: 'performance' })
check(dismissal.includes('basic award of £751') && dismissal.includes('1 January 2027'), 'Dismissal results state the basic award and the date it assumes')
check(results({ salary: '40000', age: '35', yearsNum: '1', reason: 'redundancy_individual' }).includes('two full years'), 'Under two years: results explain why there is no redundancy pay')
check(results({ salary: '52000', age: '35', yearsNum: '4', reason: 'redundancy_collective' }).includes('£25,714'), 'Collective redundancy results show the protective award maximum')
const uncapped = results({ salary: '40000', age: '35', yearsNum: '4', reason: 'mutual', discrimination: 'yes', offer: '90000' })
check(uncapped.includes('no upper figure') && uncapped.includes('does not show that an offer reflects a discrimination claim'), 'Discrimination: results show no top figure and say what that means')

// Statutory-only version (the default): notice and redundancy sums, with no offer, range or verdict.
const isStatutory = (value: string | null) =>
  Object.getOwnPropertyDescriptor(Widget.prototype, 'statutoryOnly')!.get!.call({ getAttribute: () => value })
check([null, '', 'statutory', 'Full', 'ful'].every(isStatutory) && !isStatutory('full'), 'Only figures="full" shows the range. A missing or mistyped setting is statutory only')

function statutory(form: Record<string, string>) {
  const w: any = { formData: { noticeOption: 'statutory', monthsNum: '0', reason: 'redundancy_individual', ...form } }
  Widget.prototype.runStatutoryCalculations.call(w)
  const el = { innerHTML: '' }
  Widget.prototype.renderStatutoryResults.call(w, el)
  return { result: w.calculatedResult, html: el.innerHTML }
}
let statutoryCases = 0
let statutoryMismatch = ''
let forbidden = ''
for (const salary of [18000, 39052, 62000, 140000])
  for (const age of [19, 23, 42, 61])
    for (const months of [1, 6, 18, 23, 24, 75, 132, 192, 252])
      for (const [notice, noticeMonths] of Object.entries({ statutory: 0, unsure: 0, '1m': 1, '2m': 2, '3m': 3, '6m': 6 }))
        for (const reason of ['redundancy_individual', 'mutual', 'unsure']) {
          const { result, html } = statutory({ salary: String(salary), age: String(age), yearsNum: String(Math.floor(months / 12)), monthsNum: String(months % 12), noticeOption: notice, reason })
          const main = getVerdict(salary, months, age, 0, 'redundancy', 'no', 0)
          const wantRedundancy = reason === 'mutual' ? 0 : main.redundancy
          const wantNotice = Math.max(main.pilon, Math.round((salary / 12) * noticeMonths))
          if ((result.redundancy !== wantRedundancy || result.noticePay !== wantNotice) && !statutoryMismatch)
            statutoryMismatch = `${salary}/${age}/${months}/${notice}/${reason}: ${JSON.stringify(result)} vs ${wantRedundancy}, ${wantNotice}`
          const bad = html.match(/typical|verdict|your offer|calculated minimum|below|above|tribunal|discrimination|btn-next/i)
          if (bad && !forbidden) forbidden = bad[0]
          if (Object.keys(result).some((k) => /typical|verdict|offer|basicAward|protective/i.test(k)) && !forbidden) forbidden = 'result holds a range or verdict'
          statutoryCases++
        }
check(!statutoryMismatch, `Statutory version matches the main calculator in ${statutoryCases} cases ${statutoryMismatch}`)
check(!forbidden, `Statutory results never mention a range, verdict or offer comparison ${forbidden}`)

const worked = statutory({ salary: '45000', age: '42', yearsNum: '6', noticeOption: '3m' }).html
check(worked.includes('£11,250') && worked.includes('£4,882') && worked.includes('£16,132'), 'Worked example: £45,000, age 42, 6 years, 3 months notice')
check(statutory({ salary: '45000', age: '42', yearsNum: '6', noticeOption: '1m' }).html.includes('6 weeks, statutory minimum'), 'A one-month contract gives way to six weeks of statutory notice')
const maybe = statutory({ salary: '45000', age: '42', yearsNum: '6', reason: 'unsure' }).html
check(maybe.includes('if you are made redundant') && !maybe.includes('Total'), 'Not sure about redundancy: figure is conditional and never added to a total')
check(!Object.getOwnPropertyDescriptor(Widget.prototype, 'canEnquire')!.get!.call({ statutoryOnly: true, firm: { demo: true }, privacyUrl: 'https://a.uk/p', getAttribute: () => null }), 'Statutory version never shows an enquiry form, whatever the page sets')
const demoPage = fs.readFileSync(path.resolve('public/test-widget-statutory.html'), 'utf8')
check(!/figures=|typical range/.test(demoPage) && fs.readFileSync(path.resolve('public/test-widget.html'), 'utf8').includes('figures="full"'), 'Each demo page shows the version it describes')

const valid = { name: 'Sam', email: 'sam@example.com', consent: true, answers: { offer: 0, totalMonths: 30, age: 40, salary: 40000 }, result: {} }
check('enquiry' in parseWidgetEnquiry(valid), 'Valid enquiry is accepted without a phone number')
for (const consent of [undefined, false, 'true', 1, null]) {
  check('error' in parseWidgetEnquiry({ ...valid, consent }), `Consent of ${JSON.stringify(consent)} is refused`)
}
check('error' in parseWidgetEnquiry({ ...valid, email: 'nope' }) && 'error' in parseWidgetEnquiry(null), 'Bad email and empty body are refused')

const parsed = parseWidgetEnquiry({ ...valid, name: '<img src=x onerror=alert(1)>' })
if ('enquiry' in parsed) {
  const mail = buildWidgetEnquiryEmail('A & B Law', parsed.enquiry)
  check(!mail.html.includes('<img') && mail.html.includes('A &amp; B Law'), 'Visitor input is escaped in the email')
  check(!mail.subject.includes('img') && !mail.subject.includes('sam@'), 'Email subject carries no personal details')
  check(mail.text.includes('No offer yet'), 'Email says plainly when there is no offer')
}

const widgetSrc = fs.readFileSync(path.resolve('public/widget.js'), 'utf8')
const consentWording = 'receiving these details and my calculator answers, including my answer about discrimination, so it can respond to me.'
check(
  widgetSrc.includes(consentWording) && fs.readFileSync(path.resolve('lib/widget/enquiry.ts'), 'utf8').includes(consentWording),
  'The consent wording quoted to the firm is the wording the visitor ticked'
)

const canEnquire = (firm: any, privacyUrl: string) =>
  Object.getOwnPropertyDescriptor(Widget.prototype, 'canEnquire')!.get!.call({ firm, privacyUrl, getAttribute: () => null })
check(!canEnquire({ demo: false }, '') && canEnquire({ demo: false }, 'https://a.uk/p') && canEnquire({ demo: true }, '') && !canEnquire(null, 'https://a.uk/p'), 'Enquiry form needs a confirmed firm and a privacy notice')

let demoSteps = 0
Widget.prototype.submitEnquiry.call({ firm: { demo: true }, renderStep: () => demoSteps++ })
check(demoSteps === 1, 'Demo finishes without sending anything (no fetch exists in this test)')

const route = fs.readFileSync(path.resolve('app/api/widget/enquiry/route.ts'), 'utf8')
check(!/ingestLead|from\('leads'\)/.test(route), 'Widget enquiries are never written to the leads table')

if (failed) {
  console.error(`\n${failed} widget eval(s) failed.`)
  process.exit(1)
}
console.log('\nAll widget evals passed.')
