import type { Metadata } from 'next'
import Link from 'next/link'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import RelatedArticles from '@/components/RelatedArticles'
import FaqAccordion from '@/components/FaqAccordion'
import EmbeddedCalculatorCard from '@/components/EmbeddedCalculatorCard'
import DynamicFaqSection from '@/components/seo/DynamicFaqSection'
import { safeJsonLdStringify } from '@/lib/seo/safe-json-ld'

export const metadata: Metadata = {
  metadataBase: new URL('https://settlementcheck.co.uk'),
  title: 'Average Settlement Payout UK 2026 | SettlementCheck',
  description:
    'See illustrative UK settlement agreement ranges and statutory redundancy caps (£751/wk). Free 2-minute valuation. SRA solicitor review guidance.',
  alternates: {
    canonical: 'https://settlementcheck.co.uk/guides/average-settlement-agreement-payout-uk/',
  },
  openGraph: {
    title: 'Average Employment Settlement Payout UK | SettlementCheck',
    description:
      'Free UK settlement agreement payout guide. Illustrative ranges (£5,000 to £25,000) and April 2026 redundancy pay caps (£751/wk). No email required.',
    url: 'https://settlementcheck.co.uk/guides/average-settlement-agreement-payout-uk/',
    type: 'website',
    locale: 'en_GB',
    images: [{ url: '/og-image.png', width: 1200, height: 630 }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Average Employment Settlement Payout UK | SettlementCheck',
    description:
      'Free UK settlement agreement payout guide. Illustrative ranges (£5,000 to £25,000) and April 2026 redundancy pay caps (£751/wk). No email required.',
  },
}

const FAQS = [
  {
    q: 'What is the average settlement agreement payout in the UK?',
    a: 'Private settlement agreements have no official national average. Illustrative commercial ranges suggest standard disputes often settle between £5,000 and £25,000. The final figure depends on your salary, service length, notice period, and any potential legal claims.',
  },
  {
    q: 'How much should a settlement agreement be?',
    a: 'In straightforward redundancy or capability exits, employers often propose an ex-gratia sum of one to three months of gross salary on top of notice pay and accrued holiday. Disputes with a grievance, discrimination or whistleblowing element usually settle higher. Statutory redundancy pay (for 2+ years of service) is capped at £751 per week in Great Britain from 6 April 2026.',
  },
  {
    q: 'What is the difference between statutory pay and an ex-gratia payment?',
    a: 'Statutory redundancy pay is your legal entitlement if you have at least two years of continuous service, with weekly pay capped at £751 in Great Britain. An ex-gratia payment is discretionary compensation offered in exchange for waiving potential employment tribunal claims. Together, the first £30,000 is usually tax-free under Section 403 of ITEPA 2003.',
  },
  {
    q: 'Do I have to pay tax on my settlement agreement?',
    a: 'Under Section 403 of ITEPA 2003, the first £30,000 of genuine compensation for loss of employment is usually tax-free. Payment in lieu of notice (PILON) is always taxed as earnings, whether or not your contract provides for it (post-employment notice pay rules, ITEPA 2003 ss.402A to 402E). Holiday pay and garden leave salary are taxed as normal wages.',
  },
  {
    q: 'Who pays my solicitor legal fees for a settlement agreement?',
    a: 'Section 203(3) ERA 1996 requires you to get independent legal advice; it does not require your employer to pay for it. In practice, employers commonly contribute £350 to £500+ plus VAT directly to your solicitor upon completion. That contribution usually covers reviewing and advising on the draft. Excess or abortive work is subject to your solicitor engagement terms.',
  },
  {
    q: 'Can my employer withdraw the offer if I ask for more?',
    a: 'Yes. Under UK contract law, an employer can withdraw an offer at any time before you accept it, and a counter-proposal also ends the original offer. ACAS Code of Practice 4 recommends 10 calendar days to consider an offer, though this is guidance rather than a binding legal right.',
  },
]

const faqSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQS.map(({ q, a }) => ({
    '@type': 'Question',
    name: q,
    acceptedAnswer: { '@type': 'Answer', text: a },
  })),
}

const articleSchema = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: 'Average Settlement Agreement Payout UK 2026: What Is a Normal Offer?',
  url: 'https://settlementcheck.co.uk/guides/average-settlement-agreement-payout-uk/',
  image: ['https://settlementcheck.co.uk/og-image.png'],
  datePublished: '2026-05-26',
  dateModified: '2026-12-19',
  author: {
    '@type': 'Organization',
    name: 'SettlementCheck Editorial Team',
    url: 'https://settlementcheck.co.uk',
  },
  reviewedBy: {
    '@type': 'Organization',
    name: 'SettlementCheck Legal Research Desk',
    url: 'https://settlementcheck.co.uk/how-it-works/',
  },
  publisher: {
    '@type': 'Organization',
    name: 'SettlementCheck',
    url: 'https://settlementcheck.co.uk',
    logo: {
      '@type': 'ImageObject',
      url: 'https://settlementcheck.co.uk/logo.png',
    },
  },
  mainEntityOfPage: {
    '@type': 'WebPage',
    '@id': 'https://settlementcheck.co.uk/guides/average-settlement-agreement-payout-uk/',
  },
  isBasedOn: [
    {
      '@type': 'Legislation',
      name: 'Employment Rights Act 1996, Section 203',
      url: 'https://www.legislation.gov.uk/ukpga/1996/18/section/203',
    },
    {
      '@type': 'Legislation',
      name: 'Employment Rights Act 1996, Section 162',
      url: 'https://www.legislation.gov.uk/ukpga/1996/18/section/162',
    },
    {
      '@type': 'Legislation',
      name: 'Income Tax (Earnings and Pensions) Act 2003, Section 403',
      url: 'https://www.legislation.gov.uk/ukpga/2003/1/section/403',
    },
    {
      '@type': 'Legislation',
      name: 'Income Tax (Earnings and Pensions) Act 2003, Section 402D',
      url: 'https://www.legislation.gov.uk/ukpga/2003/1/section/402D',
    },
    {
      '@type': 'Legislation',
      name: 'The Employment Rights (Increase of Limits) Order 2026',
      url: 'https://www.legislation.gov.uk/uksi/2026/310/contents/made',
    },
  ],
}

const breadcrumbSchema = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://settlementcheck.co.uk/' },
    { '@type': 'ListItem', position: 2, name: 'Guides', item: 'https://settlementcheck.co.uk/guides/' },
    {
      '@type': 'ListItem',
      position: 3,
      name: 'Average Settlement Agreement Payout UK',
      item: 'https://settlementcheck.co.uk/guides/average-settlement-agreement-payout-uk/',
    },
  ],
}

function CheckIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" className="text-coral flex-shrink-0 mt-0.5" aria-hidden="true">
      <path d="M4 10.5L8 14.5L16 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export default function AveragePayoutGuide() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(faqSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(articleSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(breadcrumbSchema) }} />
      <Nav />
      <main>
        {/* Hero */}
        <section className="bg-paper pt-14 pb-12 border-b border-rule">
          <div className="max-w-2xl mx-auto px-5">
            <div className="flex items-center gap-2 mb-6">
              <Link href="/guides/" className="text-xs font-medium text-muted hover:text-ink transition-colors tracking-wide uppercase">
                Guides
              </Link>
              <span className="text-rule-strong text-xs">/</span>
              <span className="text-xs font-medium text-muted tracking-wide uppercase">Settlement agreements</span>
            </div>
            <h1 className="sc-h1 mb-4">
              Average Settlement Agreement Payout UK (2026)
            </h1>
            <p className="text-[14px] text-muted mb-5">
              Updated for April 2026 UK statutory rates · Checked against ERA 1996 &amp; ITEPA 2003
            </p>
            <p className="sc-lead leading-relaxed">
              Looking at a draft settlement agreement and wondering if the number is normal? Private settlements have no official national average. Check your calculated statutory baseline in 60 seconds with no email required, compare illustrative UK ranges, and prepare clear questions for an independent solicitor.
            </p>
          </div>
        </section>

        {/* Article Body */}
        <section className="bg-card py-14">
          <div className="max-w-2xl mx-auto px-5 space-y-12">

            {/* Interactive Calculator Immediately Below Hero */}
            <section className="my-2">
              <EmbeddedCalculatorCard
                badge="April 2026 Statutory Check"
                title="How does your offer compare to the statutory baseline?"
                subtitle="Compare your employer's offer against your calculated statutory baseline and illustrative 1 to 3 months gross commercial ranges."
                disputeType="average_payout"
                statutoryPills={[
                  { label: 'Weekly Pay Cap', value: '£751/week', statute: 'SI 2026/310' },
                  { label: 'Commercial Range', value: '1 to 3 Months Gross', statute: 'Observed Norm' },
                  { label: 'Legal Fee Contribution', value: '£350 to £500+ plus VAT', statute: 'Paid on Completion' },
                ]}
                initialSalary={50000}
                initialYears={4}
                initialAge={38}
                ctaText="Check my offer now →"
              />
            </section>

            {/* Quick Answer Callout */}
            <div className="bg-paper-2 border border-rule rounded-xl p-6 md:p-8">
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[11px] font-bold tracking-wider uppercase bg-[#FBF0EE] text-[#A8341F]">
                  Statutory Quick Answer
                </span>
                <span className="text-[12px] font-medium text-muted">
                  April 2026 UK Rates
                </span>
              </div>
              <h2 className="guide-h2 mb-3">
                What is the average settlement agreement payout in the UK?
              </h2>
              <p className="guide-body mb-4">
                Private settlement agreements are confidential, so there is no official national average. Illustrative commercial ranges suggest standard disputes often settle between £5,000 and £25,000. That typically equals 1 to 3 months of gross salary on top of contractual notice pay.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-rule text-xs">
                <div className="flex flex-col gap-0.5 p-3 rounded-lg border border-rule bg-card">
                  <span className="text-muted uppercase font-bold tracking-wider text-[10px]">Illustrative UK Range</span>
                  <span className="font-bold text-ink text-sm">£5,000 to £25,000</span>
                  <span className="text-muted text-[12px]">1 to 3 months gross ex-gratia</span>
                </div>
                <div className="flex flex-col gap-0.5 p-3 rounded-lg border border-rule bg-card">
                  <span className="text-muted uppercase font-bold tracking-wider text-[10px]">Statutory Weekly Pay Cap</span>
                  <span className="font-bold text-ink text-sm">£751 (GB) / £783 (NI)</span>
                  <span className="text-muted text-[12px]">SI 2026/310 (GB), SR 2026/57 (NI)</span>
                </div>
                <div className="flex flex-col gap-0.5 p-3 rounded-lg border border-rule bg-card">
                  <span className="text-muted uppercase font-bold tracking-wider text-[10px]">Tax-Free Exemption</span>
                  <span className="font-bold text-ink text-sm">First £30,000 tax-free</span>
                  <span className="text-muted text-[12px]">Genuine compensation only, not PILON (ITEPA s.403)</span>
                </div>
                <div className="flex flex-col gap-0.5 p-3 rounded-lg border border-rule bg-card">
                  <span className="text-muted uppercase font-bold tracking-wider text-[10px]">Legal Fee Contribution</span>
                  <span className="font-bold text-ink text-sm">£350 to £500+ plus VAT</span>
                  <span className="text-muted text-[12px]">Common practice, paid on completion</span>
                </div>
              </div>
              <p className="text-[12px] text-muted mt-3">
                * Illustrative ranges draw on reported commercial terms, not official statistics: there is no published national average for private settlements. Actual figures depend on your contract and dispute merits.
              </p>
            </div>

            {/* Section 1: Scenario Benchmarks */}
            <div className="space-y-4">
              <h2 className="guide-h2">1. What do UK settlement payouts look like by scenario?</h2>
              <p className="guide-body">
                Settlement figures depend heavily on why you are leaving and whether you qualify for statutory claims. Employees need two years of continuous service to receive statutory redundancy pay, and currently two years to bring an ordinary unfair dismissal claim. The Employment Rights Act 2025 is due to cut the unfair dismissal qualifying period to six months for dismissals from 1 January 2027 in Great Britain.
              </p>
              <p className="guide-body">
                For ordinary unfair dismissal, the statutory compensatory award is currently capped at £123,543 or 52 weeks of gross pay, whichever is lower. The Employment Rights Act 2025 is due to remove this cap for dismissals from 1 January 2027. Employers factor that legal exposure into their opening offer.
              </p>

              <div className="rounded-xl border border-rule overflow-hidden mt-4">
                <table className="w-full text-sm">
                  <caption className="sr-only">Illustrative settlement agreement payout ranges by scenario UK 2026</caption>
                  <thead>
                    <tr className="bg-ink text-white">
                      <th className="text-left px-4 py-3 font-medium">Departure Scenario</th>
                      <th className="text-left px-4 py-3 font-medium">Illustrative Range</th>
                      <th className="text-left px-4 py-3 font-medium">Typical Context</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      [
                        'Straightforward Redundancy',
                        '£5,000 to £15,000',
                        '1.5x to 2.5x calculated statutory baseline',
                      ],
                      [
                        'Procedural Unfair Dismissal',
                        '£8,000 to £25,000',
                        '2.0x to 3.5x calculated statutory baseline',
                      ],
                      [
                        'Whistleblowing or Discrimination',
                        '£20,000 to £75,000+',
                        'Uncapped claims; injury to feelings (Vento bands) for discrimination and whistleblowing detriment',
                      ],
                    ].map(([scenario, range, multiplier], i) => (
                      <tr key={scenario} className={i % 2 === 0 ? 'bg-paper' : 'bg-white'}>
                        <td className="px-4 py-3 text-ink font-medium">{scenario}</td>
                        <td className="px-4 py-3 text-ink">{range}</td>
                        <td className="px-4 py-3 text-muted">{multiplier}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Section 2: How much should it be (merged from /guides/settlement-agreement-how-much/) */}
            <div className="space-y-4">
              <h2 className="guide-h2">2. How much should a settlement agreement be?</h2>
              <p className="guide-body">
                In straightforward redundancy or capability exits, employers often propose an ex-gratia sum of one to three months of gross salary on top of notice and holiday pay. The figures below are illustrative commercial ranges observed across UK settlement discussions. They are not statutory guarantees and depend on your service length, notice period, and any potential legal claims.
              </p>

              <div className="rounded-xl border border-rule overflow-hidden mt-4">
                <table className="w-full text-sm">
                  <caption className="sr-only">Illustrative ex-gratia settlement ranges by circumstance, in months of salary</caption>
                  <thead>
                    <tr className="bg-ink text-white">
                      <th className="text-left py-3 px-4 font-medium">Circumstance</th>
                      <th className="text-left py-3 px-4 font-medium">Illustrative Ex-Gratia</th>
                      <th className="text-left py-3 px-4 font-medium">Notice &amp; Redundancy</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="bg-paper">
                      <td className="py-3 px-4 text-ink font-medium">Standard Redundancy</td>
                      <td className="py-3 px-4 text-muted">1 to 2 months&apos; salary</td>
                      <td className="py-3 px-4 text-muted">Full notice + statutory redundancy</td>
                    </tr>
                    <tr className="bg-white">
                      <td className="py-3 px-4 text-ink font-medium">
                        <Link href="/guides/settlement-agreement-instead-of-pip/" className="hover:text-coral underline">
                          Performance / PIP Exit
                        </Link>
                      </td>
                      <td className="py-3 px-4 text-muted">2 to 3 months&apos; salary</td>
                      <td className="py-3 px-4 text-muted">Full notice paid as PILON</td>
                    </tr>
                    <tr className="bg-paper">
                      <td className="py-3 px-4 text-ink font-medium">
                        <Link href="/guides/protected-conversations-without-prejudice/" className="hover:text-coral underline">
                          Workplace Dispute / Grievance
                        </Link>
                      </td>
                      <td className="py-3 px-4 text-muted">3 to 6 months&apos; salary</td>
                      <td className="py-3 px-4 text-muted">Full notice paid as PILON</td>
                    </tr>
                    <tr className="bg-white">
                      <td className="py-3 px-4 text-ink font-medium">
                        <Link href="/guides/discrimination-settlement-agreements/" className="hover:text-coral underline">
                          Discrimination or Whistleblowing
                        </Link>
                      </td>
                      <td className="py-3 px-4 text-muted">6+ months (or Vento bands)</td>
                      <td className="py-3 px-4 text-muted">Full notice, plus injury to feelings where awardable</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-rule rounded-lg p-5 bg-paper-2/40">
                  <h3 className="font-sans text-[14px] font-semibold text-ink uppercase tracking-wider mb-2">Why Employers Pay Ex-Gratia</h3>
                  <ul className="list-disc pl-4 text-[14px] text-muted space-y-2">
                    <li>Avoiding employment tribunal defence costs and management hours.</li>
                    <li>Achieving certainty and a clean exit without a drawn-out process.</li>
                    <li>Securing confidentiality and post-termination non-compete terms.</li>
                  </ul>
                </div>
                <div className="border border-rule rounded-lg p-5 bg-paper-2/40">
                  <h3 className="font-sans text-[14px] font-semibold text-ink uppercase tracking-wider mb-2">What Affects the Figure</h3>
                  <ul className="list-disc pl-4 text-[14px] text-muted space-y-2">
                    <li>Whether you have 2+ years&apos; service for unfair dismissal rights.</li>
                    <li>Notice length, bonus terms, and any garden leave period.</li>
                    <li>Any discrimination or whistleblowing claims (uncapped at tribunal).</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Section 3: Components & Tax */}
            <div className="space-y-4">
              <h2 className="guide-h2">3. What makes up a settlement agreement payout?</h2>
              <p className="guide-body">
                A settlement figure is rarely one single payment. Drafts split the money into separate pots, and HMRC taxes each pot differently.
              </p>

              <div className="space-y-5 mt-4">
                <div className="border-l-2 border-coral pl-4 py-1">
                  <strong className="text-ink block text-[16px]">Ex-Gratia Compensation (Tax-Free up to £30,000)</strong>
                  <span className="text-muted text-[15px] leading-relaxed">
                    This is the discretionary sum offered to settle potential claims. Under ITEPA 2003 s.403, the first £30,000 is usually{' '}
                    <Link href="/guides/tax-free-settlement-30000/" className="underline hover:text-ink">paid tax-free</Link>. Estimate your net take-home with our{' '}
                    <Link href="/settlement-agreement-tax-calculator/" className="underline hover:text-ink">settlement agreement tax calculator</Link>.
                  </span>
                </div>
                <div className="border-l-2 border-coral pl-4 py-1">
                  <strong className="text-ink block text-[16px]">Notice Pay, PILON, and Garden Leave</strong>
                  <span className="text-muted text-[15px] leading-relaxed">
                    Whether you work your notice on garden leave or take Payment in Lieu of Notice (PILON), it is always taxed as earnings: garden leave salary as normal wages, and PILON under the post-employment notice pay rules (ITEPA 2003 ss.402A to 402E). Statutory minimum notice is 1 week after one month's service, then 1 week per complete year from two years, up to 12 weeks. Read our{' '}
                    <Link href="/guides/pilon-tax-treatment-2026/" className="underline hover:text-ink">PILON tax guide</Link>.
                  </span>
                </div>
                <div className="border-l-2 border-coral pl-4 py-1">
                  <strong className="text-ink block text-[16px]">Statutory Redundancy Pay</strong>
                  <span className="text-muted text-[15px] leading-relaxed">
                    With two or more years of service, redundancy pay uses age multipliers capped at 20 years. Weekly pay is capped at{' '}
                    <Link href="/guides/redundancy-pay-cap-2026/" className="underline hover:text-ink">£751 in Great Britain</Link> (£783 in Northern Ireland), giving a maximum award of £22,530 in Great Britain (£23,490 in Northern Ireland).
                  </span>
                </div>
                <div className="border-l-2 border-coral pl-4 py-1">
                  <strong className="text-ink block text-[16px]">Solicitor Legal Fees Contribution</strong>
                  <span className="text-muted text-[15px] leading-relaxed">
                    Under Section 203(3) ERA 1996, you must get advice from an independent adviser (usually a solicitor) for the agreement to bind. The law does not require your employer to pay, but employers commonly contribute £350 to £500+ plus VAT upon completion, with any excess or abortive work subject to your solicitor engagement terms.
                  </span>
                </div>
              </div>

              {/* Unified 2-Column Comparison Cards */}
              <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-rule rounded-lg p-5 bg-paper-2/40">
                  <h3 className="font-sans text-[14px] font-semibold text-ink uppercase tracking-wider mb-2">Taxed as Wages</h3>
                  <ul className="list-disc pl-4 text-[14px] text-muted space-y-2">
                    <li>Salary earned while on garden leave.</li>
                    <li>Payment in Lieu of Notice (PILON).</li>
                    <li>Accrued, untaken holiday pay.</li>
                    <li>Separate payments for new non-compete clauses.</li>
                  </ul>
                </div>
                <div className="border border-rule rounded-lg p-5 bg-paper-2/40">
                  <h3 className="font-sans text-[14px] font-semibold text-ink uppercase tracking-wider mb-2">Tax-Free (Up to £30,000)</h3>
                  <ul className="list-disc pl-4 text-[14px] text-muted space-y-2">
                    <li>Statutory redundancy pay (counts toward £30k).</li>
                    <li>Genuine ex-gratia termination compensation.</li>
                  </ul>
                  <p className="text-[13px] text-muted mt-3">
                    Separately, an employer&apos;s contribution paid direct to your solicitor for advice on the termination is usually exempt on its own (HMRC EIM13740) and does not use up the £30,000.
                  </p>
                </div>
              </div>
            </div>

            {/* Section 4: Statutory limits (merged from /guides/settlement-agreement-how-much/) */}
            <div className="space-y-4">
              <h2 className="guide-h2">4. Which April 2026 statutory limits apply to your offer?</h2>
              <p className="guide-body">
                Checking your draft against current statutory rates gives you a clear calculated statutory baseline before speaking to a solicitor.
              </p>

              <ul className="space-y-4 mt-4">
                <li className="flex items-start gap-3">
                  <CheckIcon />
                  <div>
                    <strong className="text-ink font-semibold">Weekly Statutory Pay Cap (£751):</strong>
                    <p className="guide-body mt-0.5">
                      Under Section 227 ERA 1996 and{' '}
                      <a
                        href="https://www.legislation.gov.uk/uksi/2026/310/contents/made"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-coral"
                      >
                        SI 2026/310
                      </a>
                      , the weekly cap is £751 from 6 April 2026 (£783 in Northern Ireland). See past limits in our{' '}
                      <Link href="/statutory-rates-history/" className="underline hover:text-coral">
                        statutory rates history archive
                      </Link>
                      .
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <CheckIcon />
                  <div>
                    <strong className="text-ink font-semibold">The £30,000 Tax Exemption:</strong>
                    <p className="guide-body mt-0.5">
                      Under{' '}
                      <a
                        href="https://www.legislation.gov.uk/ukpga/2003/1/section/403"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-coral"
                      >
                        Section 403 of ITEPA 2003
                      </a>
                      , genuine termination payments are tax-free up to £30,000. Amounts above £30,000 are taxed at your marginal rate.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <CheckIcon />
                  <div>
                    <strong className="text-ink font-semibold">Unfair Dismissal Compensatory Award (no cap from 1 January 2027 in Great Britain):</strong>
                    <p className="guide-body mt-0.5">
                      In Great Britain, where your employment ends on or after 1 January 2027, there is no cap on the compensatory award for ordinary unfair dismissal (Employment Rights Act 2025). For earlier terminations it is capped at £123,543 or 52 weeks of gross pay, whichever is lower. Read more on{' '}
                      <Link href="/guides/unfair-dismissal-settlement-agreements/" className="underline hover:text-coral">
                        unfair dismissal settlements
                      </Link>
                      .
                    </p>
                  </div>
                </li>
              </ul>
            </div>

            {/* Section 5: Legal advice and time to decide (merged from /guides/settlement-agreement-how-much/) */}
            <div className="space-y-4">
              <h2 className="guide-h2">5. Who pays for legal advice and how long do you have?</h2>
              <p className="guide-body">
                Under{' '}
                <a
                  href="https://www.legislation.gov.uk/ukpga/1996/18/section/203"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-coral"
                >
                  Section 203(3) of the Employment Rights Act 1996
                </a>
                , a settlement agreement only waives statutory claims if all the conditions are met, including advice on its terms from an independent adviser (usually a solicitor) covered by insurance.
              </p>
              <p className="guide-body">
                The law does not require your employer to pay for that advice, but employers commonly contribute £350 to £500+ plus VAT directly to your solicitor upon completion. That usually covers reviewing the draft, while excess or abortive work is subject to your solicitor engagement terms. You can choose your own adviser rather than an{' '}
                <Link href="/guides/employer-recommended-solicitor/" className="underline hover:text-coral">
                  employer-recommended solicitor
                </Link>
                , and your discussions remain covered by legal privilege.
              </p>
              <p className="guide-body">
                ACAS Code of Practice 4 recommends 10 calendar days to consider an initial written offer, though this is guidance rather than a strict legal right. Read more if you feel{' '}
                <Link href="/guides/pressured-to-sign/" className="underline hover:text-coral">
                  pressured to sign quickly
                </Link>
                .
              </p>
            </div>

            {/* Section 6: Checking Your Offer & Legal Boundaries */}
            <div className="space-y-4">
              <h2 className="guide-h2">6. How can you check where your offer stands?</h2>
              <p className="guide-body">
                Before speaking to a solicitor, it helps to separate the statutory numbers from the negotiation rules.
              </p>

              <ol className="flex flex-col gap-5 mt-4">
                {[
                  {
                    n: 1,
                    title: 'Calculate your statutory baseline',
                    body: 'Work out your statutory redundancy pay, notice pay, and accrued holiday first. Subject to eligibility, this calculated statutory baseline shows your starting point before any ex-gratia uplift.',
                  },
                  {
                    n: 2,
                    title: 'Check non-financial clauses',
                    body: 'Look closely at garden leave dates, reference wording, and any non-compete restrictions that could affect your next role.',
                  },
                  {
                    n: 3,
                    title: 'Understand off-the-record rules and deadlines',
                    body: 'Section 111A ERA 1996 protects settlement talks only for ordinary unfair dismissal, not discrimination or whistleblowing. The 10-day ACAS consideration period above is guidance, not a binding legal right.',
                  },
                  {
                    n: 4,
                    title: 'Weigh counter-proposal risk with a solicitor',
                    body: 'Under UK contract law, an employer can withdraw an offer at any time before you accept it, and a counter-offer also ends the original offer. Conversations with an independent solicitor remain covered by legal privilege.',
                  },
                ].map(({ n, title, body }) => (
                  <li key={n} className="flex gap-4">
                    <span className="w-7 h-7 rounded-full bg-ink text-white text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5">{n}</span>
                    <div>
                      <p className="text-[15px] font-semibold text-ink mb-1">{title}</p>
                      <p className="guide-body">{body}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            {/* CTA */}
            <div className="bg-ink rounded-2xl p-8 text-center mt-10">
              <h2 className="font-serif text-white text-[22px] font-[460] tracking-[-0.012em] leading-snug mb-2">
                Check where your offer stands
              </h2>
              <p className="text-white/70 text-[15px] leading-relaxed mb-6">
                See your calculated statutory baseline, tax split, and illustrative settlement range before speaking to a solicitor.
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <Link href="/calculator/" className="btn-accent">
                  Check my offer now →
                </Link>
                <Link href="/redundancy-calculator/" className="btn-secondary">
                  Calculate my redundancy →
                </Link>
              </div>
              <p className="text-white/60 text-[12px] mt-4">
                Free, confidential, no email required · Employers commonly contribute £350 to £500+ plus VAT toward independent legal advice upon completion; any excess may be payable by you
              </p>
            </div>

            {/* FAQs */}
            <div className="space-y-4 pt-6">
              <h2 className="guide-h2">Frequently Asked Questions</h2>
              <div className="mt-4">
                <FaqAccordion faqs={FAQS} />
              </div>
              <DynamicFaqSection pathname="/guides/average-settlement-agreement-payout-uk/" />
            </div>

            {/* Related Articles */}
            <RelatedArticles
              title="Related Guides & Calculations"
              items={[
                {
                  href: '/guides/what-is-a-fair-settlement-agreement/',
                  title: 'What Is a Fair Settlement Agreement?',
                  description: 'Key checks to review how your employer’s offer compares to your entitlements.',
                  tag: 'Guide',
                },
                {
                  href: '/guides/how-to-negotiate-a-settlement-agreement/',
                  title: 'How to Negotiate a Settlement Agreement',
                  description: 'Understand without prejudice rules, counter-offers, and legal fee caps.',
                  tag: 'Guide',
                },
                {
                  href: '/guides/employment-tribunal-average-awards-uk/',
                  title: 'Average Employment Tribunal Awards UK (2026)',
                  description: 'How settlement ranges compare with official Ministry of Justice tribunal award statistics.',
                  tag: 'MoJ Statistics',
                },
                {
                  href: '/guides/tax-free-settlement-30000/',
                  title: 'The £30,000 Tax-Free Settlement Exemption',
                  description: 'How ITEPA 2003 s.403 separates tax-free compensation from taxable wages.',
                  tag: 'Tax Guide',
                },
                {
                  href: '/statutory-rates-history/',
                  title: 'Statutory Rates & Compensation Caps History',
                  description: 'Archive of UK statutory weekly pay caps (£751 in April 2026) and limits.',
                  tag: 'Data Archive',
                },
              ]}
            />

            {/* References */}
            <div className="pt-6 border-t border-rule">
              <h3 className="text-xs font-semibold text-muted uppercase tracking-wider mb-4">References and Legislation</h3>
              <ol className="list-decimal pl-4 text-xs text-muted flex flex-col gap-2">
                <li>
                  <a href="https://www.legislation.gov.uk/ukpga/1996/18/section/227" target="_blank" rel="noopener noreferrer" className="hover:text-ink underline">
                    Employment Rights Act 1996, Section 227 (as amended by SI 2026/310)
                  </a>
                </li>
                <li>
                  <a href="https://www.legislation.gov.uk/nisr/2026/57/contents/made" target="_blank" rel="noopener noreferrer" className="hover:text-ink underline">
                    The Employment Rights (Increase of Limits) Order (Northern Ireland) 2026 (SR 2026/57)
                  </a>
                </li>
                <li>
                  <a href="https://www.legislation.gov.uk/ukpga/2003/1/section/403" target="_blank" rel="noopener noreferrer" className="hover:text-ink underline">
                    Income Tax (Earnings and Pensions) Act 2003, Section 403
                  </a>
                </li>
                <li>
                  <a href="https://www.legislation.gov.uk/ukpga/2003/1/section/402D" target="_blank" rel="noopener noreferrer" className="hover:text-ink underline">
                    Income Tax (Earnings and Pensions) Act 2003, Section 402D
                  </a>
                </li>
                <li>
                  <a href="https://www.legislation.gov.uk/ukpga/1996/18/section/124" target="_blank" rel="noopener noreferrer" className="hover:text-ink underline">
                    Employment Rights Act 1996, Section 124 (as amended by SI 2026/310)
                  </a>
                </li>
                <li>
                  <a href="https://www.gov.uk/hmrc-internal-manuals/employment-income-manual/eim13740" target="_blank" rel="noopener noreferrer" className="hover:text-ink underline">
                    HMRC Employment Income Manual EIM13740: employer contributions to legal costs
                  </a>
                </li>
                <li>
                  <a href="https://www.legislation.gov.uk/ukpga/1996/18/section/203" target="_blank" rel="noopener noreferrer" className="hover:text-ink underline">
                    Employment Rights Act 1996, Section 203
                  </a>
                </li>
                <li>
                  <a href="https://www.legislation.gov.uk/ukpga/1996/18/section/119" target="_blank" rel="noopener noreferrer" className="hover:text-ink underline">
                    Employment Rights Act 1996, Section 119
                  </a>
                </li>
              </ol>
              <p className="text-[13px] text-muted leading-relaxed mt-6">
                Disclaimer: SettlementCheck is an independent introduction service and calculator, not a law firm. The information on this page is for general guidance only and does not constitute formal legal or tax advice.
              </p>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}
