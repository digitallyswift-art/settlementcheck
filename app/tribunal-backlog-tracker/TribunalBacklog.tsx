import Link from 'next/link'
import DataExportBox from '@/components/DataExportBox'
import {
  CLAIMS_RECEIVED_ALL_REGIONS,
  CLAIMS_RECEIVED_BY_REGION,
  LATEST_QUARTER,
  OPEN_CLAIMS_ANNUAL_CHANGE_PCT,
  SINGLE_CLAIMS_BY_QUARTER,
  TRIBUNAL_RELEASE,
  WEEKS_TO_CLOSE,
} from '@/lib/tribunal-statistics'

const num = (n: number) => n.toLocaleString('en-GB')
const CHART_MAX = 80000
const GRID_STEPS = [80000, 60000, 40000, 20000, 0]
const FIRST_QUARTER = SINGLE_CLAIMS_BY_QUARTER[0]

const linkClass = 'text-coral-ink underline'
const cardClass = 'bg-card p-6 sm:p-8 rounded-xl border border-rule space-y-6'

function SourceLink({ table }: { table: string }) {
  return (
    <p className="text-xs text-muted">
      Source: Ministry of Justice,{' '}
      <a href={TRIBUNAL_RELEASE.url} target="_blank" rel="noopener noreferrer" className={linkClass}>
        {TRIBUNAL_RELEASE.title}
      </a>
      , {table}.
    </p>
  )
}

export default function TribunalBacklog() {
  const { latest, yearEarlier } = WEEKS_TO_CLOSE

  const metrics = [
    {
      label: 'Single claims open',
      value: num(LATEST_QUARTER.open),
      note: `At ${TRIBUNAL_RELEASE.asAt}, up ${OPEN_CLAIMS_ANNUAL_CHANGE_PCT}% in a year`,
    },
    { label: 'New single claims', value: num(LATEST_QUARTER.received), note: TRIBUNAL_RELEASE.period },
    { label: 'Single claims closed', value: num(LATEST_QUARTER.closed), note: TRIBUNAL_RELEASE.period },
    {
      label: 'Median age when closed',
      value: `${latest.median} weeks`,
      note: `Up from ${yearEarlier.median} weeks a year earlier`,
    },
  ]

  return (
    <div className="space-y-12">
      <section className="bg-ink text-paper py-16 px-4 sm:px-6 lg:px-8 rounded-2xl">
        <div className="max-w-4xl mx-auto space-y-6">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-serif font-semibold text-white tracking-tight leading-tight">
            UK Employment Tribunal Backlog Tracker
          </h1>
          <p className="text-lg text-paper/80 leading-relaxed">
            {num(LATEST_QUARTER.open)} single claims were open at employment tribunals in Great Britain at {TRIBUNAL_RELEASE.asAt}. That is the highest quarter-end figure in the published series, according to the Ministry of Justice.
          </p>
          <dl className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            {metrics.map((m) => (
              <div key={m.label} className="bg-white/5 p-4 rounded-xl border border-white/10">
                <dt className="text-sm text-paper/80">{m.label}</dt>
                <dd className="text-2xl sm:text-3xl font-serif font-bold text-white mt-1">{m.value}</dd>
                <dd className="text-xs text-paper/80 mt-1">{m.note}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="p-6 rounded-xl border border-coral bg-card" aria-labelledby="tracker-correction">
        <h2 id="tracker-correction" className="font-serif text-xl font-bold text-ink mb-2">
          Correction, December 2026
        </h2>
        <p className="text-body text-muted leading-relaxed">
          Earlier versions of this page gave open claims and hearing waiting times for ten hearing centres and credited them to the Ministry of Justice. The current statistics do not include those figures, and the total was too low. We have replaced them, and removed our employer cost estimates. Please do not rely on the earlier figures or cite them.
        </p>
      </section>

      <section className={cardClass} aria-labelledby="open-claims">
        <div>
          <h2 id="open-claims" className="text-2xl font-serif font-semibold text-ink">Open single claims by quarter</h2>
          <p className="sc-body mt-1">
            Number open at the end of each quarter. More claims have arrived than closed in every quarter since January 2025.
          </p>
        </div>

        <figure>
          <div className="flex gap-3" aria-hidden="true">
            <div className="h-64 flex flex-col justify-between text-xs text-muted text-right">
              {GRID_STEPS.map((step) => (
                <span key={step} className="leading-none">{step === 0 ? '0' : `${step / 1000}k`}</span>
              ))}
            </div>
            <div className="relative flex-1 h-64">
              <div className="absolute inset-0 flex flex-col justify-between">
                {GRID_STEPS.map((step) => (
                  <span key={step} className="block border-t border-rule" />
                ))}
              </div>
              <div className="absolute inset-0 flex items-end gap-0.5 sm:gap-2">
                {SINGLE_CLAIMS_BY_QUARTER.map((q) => {
                  const isLatest = q === LATEST_QUARTER
                  return (
                    <div key={q.quarter} className="group relative flex-1 h-full flex items-end justify-center">
                      <div
                        className={`w-full max-w-6 rounded-t-xs ${isLatest ? 'bg-coral' : 'bg-ink group-hover:bg-ink-2'}`}
                        style={{ height: `${(q.open / CHART_MAX) * 100}%` }}
                      />
                      <span className="hidden group-hover:block absolute top-0 z-10 whitespace-nowrap rounded-xs border border-rule bg-card px-2 py-1 text-xs text-ink shadow-sm">
                        {q.label}: <strong>{num(q.open)}</strong>
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
          <div className="flex justify-between mt-3 pl-8 text-xs text-muted" aria-hidden="true">
            <span>{FIRST_QUARTER.label}: <strong className="text-ink">{num(FIRST_QUARTER.open)}</strong></span>
            <span className="text-right">{LATEST_QUARTER.label}: <strong className="text-ink">{num(LATEST_QUARTER.open)}</strong></span>
          </div>
          <figcaption className="sr-only">
            Bar chart. Open single claims rose from {num(FIRST_QUARTER.open)} in {FIRST_QUARTER.label} to {num(LATEST_QUARTER.open)} in {LATEST_QUARTER.label}. The table below gives every value.
          </figcaption>
        </figure>

        <details className="rounded-lg border border-rule">
          <summary className="cursor-pointer p-4 font-semibold text-ink">See every quarter as a table</summary>
          <div className="overflow-x-auto border-t border-rule">
            <table className="w-full text-left text-sm">
              <thead className="bg-paper text-ink">
                <tr>
                  <th scope="col" className="py-3 px-4 font-semibold">Quarter</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right">Received</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right">Closed</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right">Open at end</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule tabular-nums">
                {[...SINGLE_CLAIMS_BY_QUARTER].reverse().map((q) => (
                  <tr key={q.quarter}>
                    <th scope="row" className="py-3 px-4 font-medium text-ink whitespace-nowrap">{q.label}</th>
                    <td className="py-3 px-4 text-right text-muted">{num(q.received)}</td>
                    <td className="py-3 px-4 text-right text-muted">{num(q.closed)}</td>
                    <td className="py-3 px-4 text-right font-semibold text-ink">{num(q.open)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
        <p className="text-sm text-muted">
          Single claims are brought by one person. Group claims are counted separately and are not included. The Ministry of Justice estimates that open claims may be overcounted by about 3%. The two latest quarters for claims received and closed are provisional.
        </p>
        <SourceLink table="tables S_2, S_3 and S_4" />
      </section>

      <section className={cardClass} aria-labelledby="time-to-close">
        <div>
          <h2 id="time-to-close" className="text-2xl font-serif font-semibold text-ink">Employment tribunal waiting times: how long claims take to close</h2>
          <p className="sc-body mt-1">
            Half of the single claims closed in {latest.period} had been open for {latest.median} weeks or less. About a quarter had been open for more than {latest.upperQuartile} weeks.
          </p>
        </div>
        <div className="overflow-x-auto rounded-lg border border-rule">
          <table className="w-full text-left text-sm">
            <thead className="bg-paper text-ink">
              <tr>
                <th scope="col" className="py-3 px-4 font-semibold">Age when closed</th>
                <th scope="col" className="py-3 px-4 font-semibold">{yearEarlier.period}</th>
                <th scope="col" className="py-3 px-4 font-semibold">{latest.period}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule tabular-nums">
              {[
                ['A quarter of claims', `${yearEarlier.lowerQuartile} weeks or less`, `${latest.lowerQuartile} weeks or less`],
                ['Half of claims', `${yearEarlier.median} weeks or less`, `${latest.median} weeks or less`],
                ['Three quarters of claims', `${yearEarlier.upperQuartile} weeks or less`, `${latest.upperQuartile} weeks or less`],
                ['Average (mean)', `${yearEarlier.mean} weeks`, `${latest.mean} weeks`],
              ].map(([label, before, now]) => (
                <tr key={label}>
                  <th scope="row" className="py-3 px-4 font-medium text-ink">{label}</th>
                  <td className="py-3 px-4 text-muted">{before}</td>
                  <td className="py-3 px-4 font-semibold text-ink">{now}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-muted">
          This is not a waiting time for a hearing. It covers claims closed for any reason, including those settled or withdrawn, and only claims on the newer case system. The Ministry of Justice advises caution when comparing periods, because some older closures were recorded in July and August 2026.
        </p>
        <SourceLink table="table T_2" />
      </section>

      <section className={cardClass} aria-labelledby="by-region">
        <div>
          <h2 id="by-region" className="text-2xl font-serif font-semibold text-ink">New claims by region</h2>
          <p className="sc-body mt-1">
            London received about a third of new single claims in {TRIBUNAL_RELEASE.period}. The statistics do not give open claims or waiting times by region or hearing centre.
          </p>
        </div>
        <div className="overflow-x-auto rounded-lg border border-rule">
          <table className="w-full text-left text-sm">
            <thead className="bg-paper text-ink">
              <tr>
                <th scope="col" className="py-3 px-4 font-semibold">Region</th>
                <th scope="col" className="py-3 px-4 font-semibold text-right">New single claims</th>
                <th scope="col" className="py-3 px-4 font-semibold text-right">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule tabular-nums">
              {CLAIMS_RECEIVED_BY_REGION.map((r) => (
                <tr key={r.region}>
                  <th scope="row" className="py-3 px-4 font-medium text-ink">{r.region}</th>
                  <td className="py-3 px-4 text-right font-semibold text-ink">{num(r.received)}</td>
                  <td className="py-3 px-4 text-right text-muted">{Math.round((r.received / CLAIMS_RECEIVED_ALL_REGIONS) * 100)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-muted">
          These {num(CLAIMS_RECEIVED_ALL_REGIONS)} claims are those on the newer case system, so they are fewer than the {num(LATEST_QUARTER.received)} received in total. The figures are provisional management information, not official statistics.
        </p>
        <SourceLink table="Annex C, table C_1_R" />
      </section>

      <section className="bg-paper p-6 sm:p-8 rounded-xl border border-rule space-y-6" aria-labelledby="what-it-means">
        <h2 id="what-it-means" className="text-2xl font-serif font-semibold text-ink">What this means if you have an offer</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-5 bg-card rounded-lg border border-rule space-y-2">
            <h3 className="font-semibold text-ink">Backlogs do not extend deadlines</h3>
            <p className="sc-body">
              Settlement talks do not pause tribunal time limits. In Great Britain, the limit for most unfair dismissal and discrimination claims is 6 months less 1 day where the relevant date is on or after 1 October 2026 (3 months less 1 day if earlier). Acas early conciliation can extend it.
            </p>
            <Link href="/guides/settlement-agreement-time-limits/" className={linkClass}>Read about time limits</Link>
          </div>
          <div className="p-5 bg-card rounded-lg border border-rule space-y-2">
            <h3 className="font-semibold text-ink">Time is one factor to weigh</h3>
            <p className="sc-body">
              A settlement can complete sooner than a tribunal claim. Whether an offer is right for you also depends on the amount, the terms, and the strength of any claim. An SRA-regulated solicitor can advise on those.
            </p>
            <Link href="/guides/settlement-agreement-vs-tribunal-claim/" className={linkClass}>Compare settling and claiming</Link>
          </div>
          <div className="p-5 bg-card rounded-lg border border-rule space-y-2">
            <h3 className="font-semibold text-ink">Start with your own figures</h3>
            <p className="sc-body">
              Compare your offer with the statutory baseline before you speak to a solicitor. You do not need to give an email address.
            </p>
            <Link href="/calculator/" className="btn-accent inline-block">Check my offer now →</Link>
          </div>
        </div>
        <p className="text-sm text-muted">
          SettlementCheck is an information service and introducer, not a law firm. This page is not legal advice.
        </p>
      </section>

      <DataExportBox
        title="Download the tribunal figures"
        description="Every Ministry of Justice figure on this page, with its table reference, as a spreadsheet (CSV) or JSON file."
        datasetName="moj-tribunal-backlog-2026"
        csvUrl="/data/moj-tribunal-backlog-2026.csv"
        jsonUrl="/data/moj-tribunal-backlog-2026.json"
        recordCount="16 quarters, 8 regions"
        fileSizeEstimate={{ csv: '5 KB', json: '4 KB' }}
        lastUpdated="December 2026"
        sourceAttribution={`Ministry of Justice, ${TRIBUNAL_RELEASE.title}`}
        previewHeaders={['Quarter', 'Received', 'Closed', 'Open at end']}
        previewRows={SINGLE_CLAIMS_BY_QUARTER.slice(-5).map((q) => [q.label, num(q.received), num(q.closed), num(q.open)])}
      />
    </div>
  )
}
