import type { Metadata } from 'next'
import Link from 'next/link'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import EmbeddedCalculatorCard from '@/components/EmbeddedCalculatorCard'
import DataExportBox from '@/components/DataExportBox'
import { safeJsonLdStringify } from '@/lib/seo/safe-json-ld'
import { PROTECTIVE_AWARD_MAX_DAYS, STATUTORY_RATES_2026_27 as RATES } from '@/lib/statutory-rates'

const PAGE_URL = 'https://settlementcheck.co.uk/reports/uk-settlement-index-2026/'
const META_DESCRIPTION =
  `The weekly pay cap is £${RATES.weeklyCapGB} from 6 April 2026. See the statutory redundancy, unfair dismissal and tax figures behind UK settlement agreements, with sources.`

export const metadata: Metadata = {
  title: 'UK Employment Settlement Index 2026 | SettlementCheck',
  description: META_DESCRIPTION,
  alternates: { canonical: PAGE_URL },
  openGraph: {
    title: 'UK Employment Settlement Index 2026 | SettlementCheck',
    description: META_DESCRIPTION,
    url: PAGE_URL,
    type: 'article',
    locale: 'en_GB',
    images: [{ url: '/og-image.png', width: 1200, height: 630 }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'UK Employment Settlement Index 2026 | SettlementCheck',
    description: META_DESCRIPTION,
  },
}

const gbp = (n: number) => `£${n.toLocaleString('en-GB')}`
const maxRedundancy = (weeklyCap: number) => weeklyCap * RATES.maxServiceYears * 1.5

interface StatutoryFigure {
  label: string
  value: string
  detail: string
  source: string
  sourceUrl: string
}

// Every row must cite a primary source. Do not add survey, sector or platform figures here
// unless the underlying records exist and can be produced on request (AGENTS.md, Zero-Fabrication).
// public/data/uk-settlement-index-2026.{csv,json} hold the same rows: update all three together.
const STATUTORY_FIGURES: StatutoryFigure[] = [
  {
    label: "Limit on a week's pay (Great Britain)",
    value: gbp(RATES.weeklyCapGB),
    detail: 'Used for statutory redundancy pay and the basic award. Applies from 6 April 2026.',
    source: 'SI 2026/310',
    sourceUrl: 'https://www.legislation.gov.uk/uksi/2026/310',
  },
  {
    label: 'Maximum statutory redundancy pay (Great Britain)',
    value: gbp(maxRedundancy(RATES.weeklyCapGB)),
    detail: 'Twenty years of service, all at age 41 or over. Two years of continuous service are needed to qualify.',
    source: 'ERA 1996 s.162',
    sourceUrl: 'https://www.legislation.gov.uk/ukpga/1996/18/section/162',
  },
  {
    label: 'Unfair dismissal compensatory award (Great Britain)',
    value: 'No cap from 1 January 2027',
    detail: `Where employment ends from 6 April to 31 December 2026, the limit is ${gbp(RATES.compensatoryAwardLimitGB)} or 52 weeks' gross pay, whichever is lower. From 1 January 2027 there is no limit.`,
    source: 'ERA 1996 s.124',
    sourceUrl: 'https://www.legislation.gov.uk/ukpga/1996/18/section/124',
  },
  {
    label: 'Maximum protective award (Great Britain)',
    value: `${PROTECTIVE_AWARD_MAX_DAYS} days' pay`,
    detail: 'For collective redundancy consultation failures, where dismissals take effect on or after 6 April 2026.',
    source: 'TULRCA 1992 s.189',
    sourceUrl: 'https://www.legislation.gov.uk/ukpga/1992/52/section/189',
  },
  {
    label: 'Income tax threshold for termination payments',
    value: gbp(RATES.taxFreeLimit),
    detail: 'Covers qualifying termination payments. It does not cover notice pay, wages or holiday pay.',
    source: 'ITEPA 2003 s.403',
    sourceUrl: 'https://www.legislation.gov.uk/ukpga/2003/1/section/403',
  },
]

export default function UkSettlementIndex2026Page() {
  const publishedDate = '2026-04-07'
  const modifiedDate = '2026-12-25'
  const org = { '@type': 'Organization', name: 'SettlementCheck', url: 'https://settlementcheck.co.uk/' }

  const reportSchema = {
    '@context': 'https://schema.org',
    '@type': 'Report',
    headline: 'UK Employment Settlement Index 2026',
    name: 'UK Employment Settlement Index 2026: Statutory Figures',
    description:
      'Reference list of the statutory redundancy, unfair dismissal and termination tax figures used when checking a UK settlement agreement in 2026/27.',
    datePublished: publishedDate,
    dateModified: modifiedDate,
    publisher: { ...org, logo: 'https://settlementcheck.co.uk/og-image.png' },
    author: org,
    mainEntityOfPage: { '@type': 'WebPage', '@id': PAGE_URL },
  }

  const datasetSchema = {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    '@id': `${PAGE_URL}#dataset`,
    name: 'UK Settlement Agreement Statutory Figures 2026/27',
    description:
      'Statutory limits and thresholds relevant to UK settlement agreements in 2026/27, each with its legislation reference. Contains no survey or settlement outcome data.',
    url: PAGE_URL,
    license: 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/',
    isAccessibleForFree: true,
    temporalCoverage: '2026-04-06/2027-04-05',
    spatialCoverage: { '@type': 'Place', name: 'United Kingdom' },
    creator: org,
    publisher: org,
    distribution: [
      {
        '@type': 'DataDownload',
        encodingFormat: 'text/csv',
        contentUrl: 'https://settlementcheck.co.uk/data/uk-settlement-index-2026.csv',
      },
      {
        '@type': 'DataDownload',
        encodingFormat: 'application/json',
        contentUrl: 'https://settlementcheck.co.uk/data/uk-settlement-index-2026.json',
      },
    ],
    variableMeasured: STATUTORY_FIGURES.map((f) => f.label),
  }

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://settlementcheck.co.uk/' },
      { '@type': 'ListItem', position: 2, name: 'UK Employment Settlement Index 2026', item: PAGE_URL },
    ],
  }

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(reportSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(datasetSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(breadcrumbSchema) }} />

      <Nav />

      <main className="bg-paper min-h-screen text-ink">
        <header className="border-b border-rule bg-card pt-12 pb-16">
          <div className="sc-container">
            <h1 className="font-serif text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-ink max-w-4xl leading-tight">
              UK Employment Settlement Index 2026
            </h1>
            <p className="mt-4 text-lg sm:text-xl text-muted max-w-3xl leading-relaxed">
              The statutory figures behind a UK settlement agreement, in one place. From 6 April 2026, a week&apos;s pay is capped at {gbp(RATES.weeklyCapGB)} in Great Britain. The first {gbp(RATES.taxFreeLimit)} of a qualifying termination payment is free of income tax.
            </p>
            <p className="mt-6 text-sm text-muted">Published April 2026. Corrected December 2026.</p>
          </div>
        </header>

        <section className="sc-container pt-10" id="correction" aria-labelledby="correction-heading">
          <div className="p-6 rounded-xl border border-coral bg-card">
            <h2 id="correction-heading" className="font-serif text-xl font-bold text-ink mb-2">
              Correction, December 2026
            </h2>
            <p className="text-body text-muted leading-relaxed">
              Earlier versions of this page gave settlement multiples and median payouts for eight sectors, a 31% error rate in draft agreements, regional tribunal waiting times and other cost estimates. We do not hold data that supports those figures, so we have removed them. Please do not rely on them or cite them.
            </p>
          </div>
        </section>

        <section className="sc-container py-10" id="statutory-figures">
          <h2 className="font-serif text-2xl sm:text-3xl font-bold text-ink mb-6">Statutory figures for 2026/27</h2>
          <div className="overflow-x-auto rounded-xl border border-rule bg-card shadow-sm">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-rule bg-paper text-muted">
                  <th scope="col" className="py-4 px-4 font-semibold">Figure</th>
                  <th scope="col" className="py-4 px-4 font-semibold">Amount</th>
                  <th scope="col" className="py-4 px-4 font-semibold">What it means</th>
                  <th scope="col" className="py-4 px-4 font-semibold">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule text-ink">
                {STATUTORY_FIGURES.map((f) => (
                  <tr key={f.label}>
                    <th scope="row" className="py-4 px-4 font-medium">{f.label}</th>
                    <td className="py-4 px-4 font-bold">{f.value}</td>
                    <td className="py-4 px-4 text-muted">{f.detail}</td>
                    <td className="py-4 px-4">
                      <a href={f.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-coral-ink underline">
                        {f.source}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-sm text-muted">
            Northern Ireland has its own limits. A week&apos;s pay is capped at {gbp(RATES.weeklyCapNI)} there from 6 April 2026 (<a href="https://www.legislation.gov.uk/nisr/2026/57" target="_blank" rel="noopener noreferrer" className="text-coral-ink underline">SR 2026/57</a>), which gives maximum statutory redundancy pay of {gbp(maxRedundancy(RATES.weeklyCapNI))}.
          </p>
        </section>

        <section className="sc-container py-8" aria-label="Settlement calculator">
          <div className="max-w-4xl mx-auto">
            <EmbeddedCalculatorCard
              badge="2026/27 rates"
              title="Compare your offer with the statutory baseline"
              subtitle={`Work out statutory redundancy pay using the ${gbp(RATES.weeklyCapGB)} weekly cap, then add notice pay and tax.`}
              disputeType="redundancy"
              initialSalary={58000}
              initialYears={5}
              initialAge={42}
              ctaText="Calculate my estimate &rarr;"
            />
          </div>
        </section>

        <section className="sc-container py-8" id="penp-compliance">
          <div className="bg-card p-8 sm:p-10 rounded-2xl border border-rule shadow-sm">
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-ink mb-4">How notice pay is taxed</h2>
            <div className="max-w-3xl space-y-4 text-body text-muted leading-relaxed">
              <p>
                Pay for notice you do not work is taxed as earnings. It does not count towards the {gbp(RATES.taxFreeLimit)} threshold. The law calls it post-employment notice pay, or PENP, and sets a formula in{' '}
                <a href="https://www.legislation.gov.uk/ukpga/2003/1/section/402D" target="_blank" rel="noopener noreferrer" className="text-coral-ink underline">
                  ITEPA 2003 s.402D
                </a>
                .
              </p>
              <p className="p-4 rounded-lg bg-paper border border-rule text-ink">
                <strong>PENP = ((BP &times; D) &divide; P) &minus; T</strong>
                <span className="block mt-2 text-sm text-muted">
                  BP is basic pay in the last pay period before notice was given, or before the job ended if no notice was given. D is the number of days between the job ending and the date the minimum notice would have run out. P is usually the number of days in that pay period. Special rules apply to monthly pay. T is termination-related pay already taxable as earnings, not counting holiday pay or a bonus for ending the employment.
                </span>
              </p>
              <p>
                You can work through the formula with our{' '}
                <Link href="/penp-calculator/" className="text-coral-ink underline">PENP calculator</Link>, or see the full split in the{' '}
                <Link href="/settlement-agreement-tax-calculator/" className="text-coral-ink underline">settlement agreement tax calculator</Link>.
              </p>
            </div>
          </div>
        </section>

        <section className="sc-container py-8" id="legal-fees">
          <div className="bg-card p-8 sm:p-10 rounded-2xl border border-rule shadow-sm">
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-ink mb-4">Independent advice and legal fees</h2>
            <div className="max-w-3xl space-y-4 text-body text-muted leading-relaxed">
              <p>
                A settlement agreement can only waive statutory employment rights if you have had advice from a relevant independent adviser. This is one of the conditions in{' '}
                <a href="https://www.legislation.gov.uk/ukpga/1996/18/section/203" target="_blank" rel="noopener noreferrer" className="text-coral-ink underline">
                  ERA 1996 s.203
                </a>
                .
              </p>
              <p>
                The law does not require your employer to pay for that advice. Employers commonly offer a capped contribution, typically £350 to £500 + VAT or higher, paid to your solicitor when the agreement completes. Costs above the cap, or where the agreement does not complete, depend on your solicitor&apos;s terms.
              </p>
            </div>
          </div>
        </section>

        <section className="sc-container py-8" id="methodology">
          <div className="p-8 sm:p-10 rounded-2xl border border-rule bg-card shadow-sm">
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-ink mb-4">Where these figures come from</h2>
            <div className="max-w-3xl space-y-4 text-body text-muted leading-relaxed">
              <p>
                Each figure in the table comes from UK legislation and links to its source. The maximum redundancy figures are worked out from the weekly cap. The legal fee range describes common practice and is not a survey result.
              </p>
              <p>
                This page has no settlement payout averages. Most settlement terms are confidential, and we hold no recorded outcomes to publish. This page is information, not legal advice.
              </p>
            </div>
          </div>
        </section>

        <section className="sc-container py-8 space-y-6" id="dataset-download">
          <DataExportBox
            title="Download the 2026/27 statutory figures"
            description="The statutory limits and thresholds on this page, with legislation references, as a spreadsheet (CSV) or JSON file."
            datasetName="uk-settlement-index-2026"
            csvUrl="/data/uk-settlement-index-2026.csv"
            jsonUrl="/data/uk-settlement-index-2026.json"
            recordCount="7 statutory figures"
            fileSizeEstimate={{ csv: '1 KB', json: '3 KB' }}
            lastUpdated="December 2026"
            sourceAttribution="legislation.gov.uk"
            previewHeaders={['Figure', 'Amount', 'Source']}
            previewRows={STATUTORY_FIGURES.map((f) => [f.label, f.value, f.source])}
          />
        </section>

        <section className="sc-container py-12">
          <div className="bg-ink text-white p-8 sm:p-12 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-8 shadow-md">
            <div className="max-w-2xl">
              <h2 className="font-serif text-2xl sm:text-3xl font-bold text-white mb-2">See where your offer stands</h2>
              <p className="text-white/80 text-body leading-relaxed">
                Compare your offer with the statutory baseline and see how it may be taxed. No email address needed.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-4 w-full md:w-auto">
              <Link
                href="/calculator/"
                className="inline-flex items-center justify-center px-6 py-3.5 rounded-lg bg-coral hover:bg-coral-ink text-white font-semibold text-sm transition-colors text-center whitespace-nowrap"
              >
                Check my offer now &rarr;
              </Link>
              <Link
                href="/settlement-agreement-review/"
                className="inline-flex items-center justify-center px-6 py-3.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold text-sm transition-colors text-center whitespace-nowrap border border-white/20"
              >
                Check my draft agreement &rarr;
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </>
  )
}
