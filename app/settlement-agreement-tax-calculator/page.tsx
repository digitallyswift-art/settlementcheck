import type { Metadata } from 'next'
import HomeClient from '../HomeClient'
import type { StepItem } from '../HomeClient'
import type { FaqItem } from '@/components/FaqAccordion'
import { calculateTotalIncomeTax } from '@/lib/calculations/tax-calculator'
import { formatCurrency } from '@/lib/calculations'
import { getTaxStatutoryRows, STATUTORY_RATES_2026_27 } from '@/lib/statutory-rates'
import DynamicFaqSection from '@/components/seo/DynamicFaqSection'
import { safeJsonLdStringify } from '@/lib/seo/safe-json-ld'
import { SETTLEMENT_CHECK_PUBLISHER } from '@/lib/seo/schema-constants'

import { resolveDynamicSeoMetadata } from '@/lib/seo/dynamic-metadata'

const STATIC_METADATA: Metadata = {
  metadataBase: new URL('https://settlementcheck.co.uk'),
  title: {
    absolute: 'Settlement Agreement Tax Calculator 2026 | SettlementCheck',
  },
  description:
    'Calculate tax on UK settlement agreements in 2026. Split your £30,000 tax-free ex-gratia exemption from taxable PILON & PENP notice pay. Free instant check.',
  alternates: {
    canonical: 'https://settlementcheck.co.uk/settlement-agreement-tax-calculator/',
  },
  openGraph: {
    title: 'Settlement Agreement Tax Calculator 2026 | SettlementCheck',
    description:
      'Calculate tax on UK settlement agreements in 2026. Split your £30,000 tax-free ex-gratia exemption from taxable PILON & PENP notice pay. Free instant check.',
    url: 'https://settlementcheck.co.uk/settlement-agreement-tax-calculator/',
    type: 'website',
    locale: 'en_GB',
    images: [{ url: '/og-image.png', width: 1200, height: 630 }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Settlement Agreement Tax Calculator 2026 | SettlementCheck',
    description:
      'Calculate tax on UK settlement agreements in 2026. Split your £30,000 tax-free ex-gratia exemption from taxable PILON & PENP notice pay. Free instant check.',
  },
}

export async function generateMetadata(): Promise<Metadata> {
  return resolveDynamicSeoMetadata('/settlement-agreement-tax-calculator/', STATIC_METADATA)
}

const TAX_STEPS: StepItem[] = [
  {
    n: '01',
    t: 'Separate compensation from notice pay',
    d: 'Under UK tax law, genuine compensation for loss of employment qualifies for the £30,000 exemption. In contrast, notice pay within the PENP rules is treated as earnings under s.402B. The calculator splits them automatically.',
  },
  {
    n: '02',
    t: 'Apply the £30,000 statutory tax exemption',
    d: 'Under Section 403 of ITEPA 2003, the first £30,000 of qualifying termination compensation is not charged to income tax. Anything above £30,000 is taxed at your marginal rate. Termination compensation also attracts no employee National Insurance.',
  },
  {
    n: '03',
    t: 'Explore pension sacrifice to reduce higher-rate tax',
    d: 'If your settlement package pushes you into the 40% or 45% tax bracket, you can discuss with your solicitor whether part of the taxable excess can be structured into your pension under s.408 ITEPA 2003.',
  },
]

const TAX_FAQS: FaqItem[] = [
  {
    q: 'How much of my settlement agreement payout is tax-free?',
    a: 'Under Section 403 of the Income Tax (Earnings and Pensions) Act 2003, the first £30,000 of compensation for loss of employment is tax-free. Statutory redundancy pay is exempt from income tax under Section 309 of ITEPA 2003, and it does not count towards that £30,000. The £30,000 threshold applies to enhanced redundancy and ex-gratia compensation. Notice pay, accrued holiday pay, and contractual bonuses do not qualify for this exemption.',
  },
  {
    q: 'How is PILON (Payment in Lieu of Notice) taxed?',
    a: 'Under ITEPA 2003 s.402D, post-employment notice pay (PENP) is calculated from your basic pay for the notice period. That amount is treated as earnings under s.402B (applied by s.402C) where the PENP rules apply, so income tax and employee Class 1 National Insurance apply. Any payment above it is split under s.402A.',
  },
  {
    q: 'Do I pay National Insurance on settlement agreement payments?',
    a: 'Employees do not pay National Insurance on genuine termination compensation, even on amounts exceeding £30,000. While income tax applies to any compensation above £30,000 at your marginal rate, employee National Insurance is zero. Employers, however, must pay Class 1A employer National Insurance (15.0%) on compensation over £30,000.',
  },
  {
    q: 'Can I put part of my settlement into a pension to avoid 40% tax?',
    a: 'Under Section 408 of ITEPA 2003, an employer contribution made directly into your registered pension scheme as part of termination arrangements may avoid income tax on amounts above £30,000, subject to your £60,000 annual allowance (tapered down to £10,000 for adjusted income above £260,000) and carry-forward rules.',
  },
  {
    q: 'Why does my settlement agreement include a tax indemnity clause?',
    a: 'A settlement agreement usually contains a tax indemnity. This clause states that if HMRC determines that more tax is owed on your settlement payment than was deducted at source, you are personally liable to repay that tax to your employer. A specialist employment solicitor will review this clause to ensure it is drafted fairly and does not expose you to unexpected penalties.',
  },
  {
    q: 'Are settlement agreements taxable, and what counts as an ex-gratia payment?',
    a: 'Under Section 403 of ITEPA 2003, up to £30,000 of genuine ex-gratia compensation for loss of employment is free of income tax and employee National Insurance. Contractual payments such as notice pay within the PENP rules, accrued holiday, and earned bonuses are taxable as earnings.',
  },
  {
    q: 'When do you need to declare a settlement agreement to HMRC?',
    a: 'Whether a separate HMRC return is needed depends on your circumstances, including whether tax was deducted correctly through PAYE. GOV.UK guidance or an accountant can confirm this.',
  },
  {
    q: 'Who pays the solicitor legal fees to check my settlement agreement?',
    a: "Under Section 203 of the Employment Rights Act 1996, you must receive independent legal advice for the agreement to be binding. In practice, employers standardly provide a capped contribution (typically £350 to £500 + VAT or higher) directly to your solicitor upon completion of the agreement. If you choose not to sign or work exceeds the cap, fees remain subject to the solicitor's terms.",
  },
]

const FAQ_SCHEMA_ITEMS = TAX_FAQS.map(({ q, a }) => ({ question: q, answer: a }))

const HOWTOCALCULATE_STEPS = [
  'Identify all components of your settlement agreement package: redundancy, ex-gratia, notice pay (PILON), and holiday pay.',
  'Calculate the Post-Employment Notice Pay (PENP) element under ITEPA 2003 ss.402A to 402E. PENP is treated as earnings, with income tax and NIC.',
  'Deduct the PENP and contractual earnings from the total offer to isolate the genuine termination compensation.',
  'Apply the statutory £30,000 exemption under ITEPA 2003 s.403 to the remaining compensation.',
  'Assess marginal income tax on any compensation exceeding £30,000 (20%, 40%, or 45% based on your annual earnings).',
  'Confirm that employee National Insurance is 0% on termination compensation, even on sums above £30,000.',
  'Consider whether pension sacrifice options may reduce income tax on any taxable excess.',
]

const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': ['WebApplication', 'SoftwareApplication'],
      name: 'UK Settlement Agreement Tax Calculator 2026',
      url: 'https://settlementcheck.co.uk/settlement-agreement-tax-calculator/',
      applicationCategory: ['BusinessApplication', 'FinanceApplication'],
      operatingSystem: 'All modern web browsers',
      browserRequirements: 'Requires JavaScript. Requires HTML5.',
      softwareVersion: '2026.1 (SI 2026/310)',
      isAccessibleForFree: true,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'GBP',
        availability: 'https://schema.org/InStock',
      },
      description:
        'Free UK settlement agreement tax calculator. Calculates your £30,000 tax-free allowance, PENP notice pay taxation, National Insurance exemptions, and estimated net take-home pay under April 2026 rates.',
      featureList: [
        'Automatic separation of tax-free £30,000 compensation and taxable PILON',
        'PENP calculation compliant with ITEPA 2003 Section 402D',
        'Accurate income tax estimation at basic, higher, and additional rates',
        'Zero employee National Insurance calculation on termination compensation',
        'Interactive pension sacrifice modelling to illustrate net settlement payout',
      ],
      screenshot: 'https://settlementcheck.co.uk/og-image.png',
      publisher: SETTLEMENT_CHECK_PUBLISHER,
      creator: {
        '@type': 'Organization',
        name: 'SettlementCheck',
        url: 'https://settlementcheck.co.uk',
      },
      reviewedBy: {
        '@type': 'Organization',
        name: 'SettlementCheck Legal Research Desk',
        url: 'https://settlementcheck.co.uk/how-it-works/',
      },
      isBasedOn: [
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
          name: 'Employment Rights Act 1996, Section 203',
          url: 'https://www.legislation.gov.uk/ukpga/1996/18/section/203',
        },
      ],
    },
    {
      '@type': 'FAQPage',
      publisher: SETTLEMENT_CHECK_PUBLISHER,
      mainEntity: FAQ_SCHEMA_ITEMS.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.answer,
        },
      })),
    },
    {
      '@type': 'HowTo',
      name: 'How to calculate tax on a settlement agreement in 2026',
      description:
        'Step-by-step method to calculate income tax, National Insurance, and the £30,000 exemption on UK settlement agreements.',
      publisher: SETTLEMENT_CHECK_PUBLISHER,
      step: HOWTOCALCULATE_STEPS.map((text, i) => ({
        '@type': 'HowToStep',
        position: i + 1,
        text,
      })),
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://settlementcheck.co.uk/' },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Settlement Agreement Tax Calculator',
          item: 'https://settlementcheck.co.uk/settlement-agreement-tax-calculator/',
        },
      ],
    },
  ],
}

const EXAMPLE_SALARY = 45000

/** Figures come from lib/calculations/tax-calculator.ts and STATUTORY_RATES_2026_27, never typed by hand. */
function calcSettlementTaxExample(pilon: number, compensation: number) {
  const exempt = Math.min(compensation, STATUTORY_RATES_2026_27.taxFreeLimit)
  const taxableCompensation = compensation - exempt
  const taxableSettlement = pilon + taxableCompensation
  const taxAtSalary = calculateTotalIncomeTax(EXAMPLE_SALARY)
  const taxWithSettlement = calculateTotalIncomeTax(EXAMPLE_SALARY + taxableSettlement)
  return {
    exempt,
    taxableCompensation,
    taxableSettlement,
    taxAtSalary,
    taxWithSettlement,
    incomeTax: Math.round(taxWithSettlement - taxAtSalary),
  }
}

function TaxWorkedExamples() {
  const a = calcSettlementTaxExample(0, 25000)
  const b = calcSettlementTaxExample(10000, 60000)
  const bEffectiveRate = ((b.incomeTax / b.taxableSettlement) * 100).toFixed(1)
  return (
    <section className="py-section bg-paper-2 border-y border-rule">
      <div className="sc-container">
        <h2 className="sc-section-h2">How a settlement splits for tax in 2026/27</h2>
        <p className="sc-lead">
          These two illustrations use the SettlementCheck tax functions and the April 2026 statutory rates. They show how the figures are built, not what your settlement will be.
        </p>
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          <article className="bg-card border border-rule rounded-xl p-5 sm:p-6 flex flex-col gap-3">
            <h3 className="sc-h3 m-0">Example 1: £25,000 compensation and no notice pay</h3>
            <ul className="flex flex-col gap-2 sc-body m-0 pl-5 list-disc">
              <li>
                Compensation for loss of employment: {formatCurrency(25000)}. This sits within the {formatCurrency(a.exempt)} exemption under ITEPA 2003 s.403, so taxable compensation is {formatCurrency(a.taxableCompensation)}.
              </li>
              <li>
                Income tax on the settlement: {formatCurrency(a.incomeTax)}. Tax on a salary of {formatCurrency(EXAMPLE_SALARY)} is {formatCurrency(a.taxAtSalary)}, and tax with the settlement added is {formatCurrency(a.taxWithSettlement)}.
              </li>
              <li>Employee National Insurance on termination compensation is 0%.</li>
            </ul>
          </article>
          <article className="bg-card border border-rule rounded-xl p-5 sm:p-6 flex flex-col gap-3">
            <h3 className="sc-h3 m-0">Example 2: £10,000 PILON and £60,000 compensation</h3>
            <ul className="flex flex-col gap-2 sc-body m-0 pl-5 list-disc">
              <li>
                PILON: {formatCurrency(10000)}. The amount treated as post-employment notice pay under ITEPA 2003 ss.402A to 402E is taxed as earnings, and the exemption does not apply to it. This example assumes all of the £10,000 is post-employment notice pay.
              </li>
              <li>
                Compensation: {formatCurrency(60000)}. The first {formatCurrency(b.exempt)} is exempt under s.403. The remaining {formatCurrency(b.taxableCompensation)} is taxable at your marginal rate.
              </li>
              <li>Taxable amount in this settlement: {formatCurrency(b.taxableSettlement)}.</li>
              <li>
                Income tax on the settlement: {formatCurrency(b.incomeTax)}, or {bEffectiveRate}% of the taxable amount. Salary plus the taxable amount crosses into the higher-rate band. The first £5,270 of it is taxed at 20% and the rest at 40%.
              </li>
            </ul>
          </article>
        </div>
        <div className="mt-8 flex flex-col gap-3 sc-body">
          <p className="m-0">
            Both examples assume a salary of {formatCurrency(EXAMPLE_SALARY)} paid in the same tax year, no other income and no pension contribution. Employee National Insurance on PILON is not included in these figures.
          </p>
          <p className="m-0">
            Whether a payment is statutory redundancy pay, ex-gratia compensation or notice pay depends on your continuous service, the reason for dismissal and any gross misconduct. Statutory redundancy pay can also be lost if you unreasonably refuse suitable alternative employment (ERA 1996 s.138) or an offer of renewal or re-engagement (s.141).
          </p>
          <p className="m-0">
            Questions to discuss with an SRA-regulated solicitor or a qualified accountant include how each part of a package is taxed and whether any excess can be paid into a pension. SettlementCheck is an independent educational calculator, not legal or tax advice.
          </p>
        </div>
      </div>
    </section>
  )
}

export default function SettlementTaxCalculatorPage() {
  const statutoryRows = getTaxStatutoryRows()
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(JSON_LD) }}
      />
      <HomeClient
        title={
          <>
            Calculate tax on your{' '}
            <em style={{ fontStyle: 'italic', color: '#D9603B' }}>settlement agreement</em>
          </>
        }
        leadBullets={[
          {
            label: 'The first £30,000 is tax-free',
            detail: 'Under Section 403 of ITEPA 2003, genuine compensation for loss of employment is tax-free up to £30,000. Anything above that threshold is taxed at your marginal income tax rate.',
          },
          {
            label: 'Notice pay (PILON) is taxed separately',
            detail: 'Under statutory PENP rules, payment in lieu of notice is taxed as earnings, subject to both income tax and National Insurance. The tax split depends on how the agreement describes each payment.',
          },
          {
            label: 'No employee National Insurance on compensation',
            detail: 'Even on settlement amounts exceeding £30,000, you pay zero employee National Insurance on genuine compensation. Only standard income tax applies to the excess.',
          },
          {
            label: 'Employer legal fee contribution',
            detail: 'Under Section 203(3) ERA 1996, independent legal advice is a statutory condition for a valid settlement agreement. In practice, employers standardly provide a capped contribution (£350 to £500 + VAT or higher) directly to your solicitor upon completion, while excess or abortive work remains subject to your solicitor engagement terms.',
          },
        ]}
        steps={TAX_STEPS}
        faqItems={TAX_FAQS}
        ctaLabel="Calculate my take-home pay →"
        ctaHref="/calculator/"
        howItWorksTitle="Three steps to calculate your net settlement pay."
        howItWorksLead="From your statutory tax-free allowance to your net take-home figure. Free, no email required."
        taxSectionTitle="Current UK tax rates on termination payments (2026/27)"
        workedExamples={<TaxWorkedExamples />}
        statutoryRows={statutoryRows}
        pageLinks={[
          {
            href: '/calculator/',
            label: 'Settlement Agreement Calculator',
          },
          {
            href: '/redundancy-calculator/',
            label: 'Redundancy Pay Calculator',
          },
          {
            href: '/unfair-dismissal-calculator/',
            label: 'Unfair Dismissal Calculator',
          },
          {
            href: '/constructive-dismissal-calculator/',
            label: 'Constructive Dismissal Calculator',
          },
          {
            href: '/guides/tax-free-settlement-30000/',
            label: 'The £30,000 Tax-Free Exemption Explained',
          },
          {
            href: '/guides/pilon-tax-treatment-2026/',
            label: 'PILON Tax Treatment & PENP Rules',
          },
          {
            href: '/guides/average-settlement-agreement-payout-uk/',
            label: 'Average Settlement Agreement Payouts UK',
          },
          {
            href: '/guides/how-to-negotiate-a-settlement-agreement/',
            label: 'How to Negotiate Your Settlement Offer',
          },
          {
            href: '/penp-calculator/',
            label: 'Post-Employment Notice Pay (PENP) Calculator',
          },
          {
            href: '/guides/hmrc-tax-return-declaration/',
            label: 'Declaring a Settlement Agreement on Your HMRC Tax Return',
          },
          {
            href: '/reports/uk-settlement-index-2026/',
            label: 'UK Employment Settlement Index 2026: Statutory Figures',
          },
        ]}
      />
      <DynamicFaqSection pathname="/settlement-agreement-tax-calculator/" />
    </>
  )
}
