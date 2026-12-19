import type { Metadata } from 'next'
import Script from 'next/script'
import HomeClient from '../HomeClient'
import type { StatutoryRow, StepItem } from '../HomeClient'
import type { FaqItem } from '@/components/FaqAccordion'
import { getRedundancyStatutoryRows } from '@/lib/statutory-rates'
import DynamicFaqSection from '@/components/seo/DynamicFaqSection'
import EmbeddedCalculatorCard from '@/components/EmbeddedCalculatorCard'
import { safeJsonLdStringify } from '@/lib/seo/safe-json-ld'
import { SETTLEMENT_CHECK_PUBLISHER } from '@/lib/seo/schema-constants'

import { resolveDynamicSeoMetadata } from '@/lib/seo/dynamic-metadata'

const STATIC_METADATA: Metadata = {
  metadataBase: new URL('https://settlementcheck.co.uk'),
  title: {
    absolute: 'Redundancy Pay Calculator UK 2026 | SettlementCheck',
  },
  description:
    'Calculate statutory redundancy (£751/wk cap, up to £22,530) plus enhanced severance, notice pay, and £30k tax-free take-home. Free instant check, no email.',
  alternates: {
    canonical: 'https://settlementcheck.co.uk/redundancy-calculator/',
  },
  openGraph: {
    title: 'Redundancy Pay Calculator UK 2026 | SettlementCheck',
    description:
      'Calculate statutory redundancy (£751/wk cap, up to £22,530) plus enhanced severance, notice pay, and £30k tax-free take-home. Free instant check, no email.',
    url: 'https://settlementcheck.co.uk/redundancy-calculator/',
    type: 'website',
    locale: 'en_GB',
    images: [{ url: '/og-image.png', width: 1200, height: 630 }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Redundancy Pay Calculator UK 2026 | SettlementCheck',
    description:
      'Calculate statutory redundancy (£751/wk cap, up to £22,530) plus enhanced severance, notice pay, and £30k tax-free take-home. Free instant check, no email.',
  },
}

export async function generateMetadata(): Promise<Metadata> {
  return resolveDynamicSeoMetadata('/redundancy-calculator/', STATIC_METADATA)
}

const REDUNDANCY_STEPS: StepItem[] = [
  {
    n: '01',
    t: 'Check your calculated statutory redundancy baseline (subject to eligibility)',
    d: 'Calculated statutory redundancy pay forms the statutory baseline (subject to eligibility under s.141 ERA 1996 regarding suitable alternative employment, and absence of gross misconduct for notice pay). Enter your age, salary, and length of service to see your baseline under April 2026 rates.',
  },
  {
    n: '02',
    t: 'Compare your offer against statutory and negotiation baselines',
    d: 'There is often a gap between what an employer first offers and what a reasonable settlement looks like. If you are also signing away the right to bring unfair dismissal claims (where the compensatory award is uncapped for terminations from 1 January 2027 in Great Britain, and capped at £123,543 for earlier ones), the total package should reflect that. The calculator shows where your offer sits.',
  },
  {
    n: '03',
    t: 'Know what you will actually take home',
    d: 'Redundancy pay and PILON are taxed differently. Getting this wrong is one of the most common errors in settlement agreements. The calculator separates both and gives you an estimated net figure: the number that actually matters.',
  },
]

const REDUNDANCY_FAQS: FaqItem[] = [
  {
    q: 'My employer says I am being made redundant. What am I actually entitled to?',
    a: 'If you have at least two years of continuous service, you are entitled to statutory redundancy pay as a legal minimum. The amount is based on your age, weekly pay (capped at £751 from April 2026), and years of service, up to a maximum of 20 qualifying years. On top of that, you are entitled to your full notice period (or payment in lieu), any accrued holiday pay, and any other contractual entitlements. Statutory redundancy pay alone is rarely the whole picture. A solicitor can help you identify everything you are owed before you sign.',
  },
  {
    q: 'How is statutory redundancy pay calculated?',
    a: 'The calculation uses three factors: your weekly pay (capped at £751 in Great Britain from April 2026), your complete years of continuous service (up to 20), and your age at the time of redundancy. The multiplier is 0.5 weeks per year for service under age 22, 1 week per year aged 22 to 40, and 1.5 weeks per year aged 41 and over. ERA 1996 ss.162-163. The calculator above applies these rates automatically.',
  },
  {
    q: 'Something feels off about my redundancy. Could it actually be unfair dismissal?',
    a: 'This is one of the most important questions to ask before you sign anything. Redundancy is a potentially fair reason for dismissal, but the process your employer follows must be fair too. If the selection process was not transparent, if you were not properly consulted, if the role is being advertised again shortly after, or if you suspect the real reason for your selection was something personal, a solicitor will look at whether a tribunal claim for unfair dismissal is available alongside your redundancy pay. Employers standardly contribute £350 to £500+ plus VAT toward independent legal advice upon completion, with excess or abortive work subject to your solicitor engagement terms.',
  },
  {
    q: 'Can I negotiate a higher redundancy payment?',
    a: 'Calculated statutory redundancy pay is the statutory baseline (subject to eligibility, including 2 years of service and not unreasonably refusing suitable alternative work under ERA 1996 s.141), not the final word. Many employers offer enhanced pay, and where you are signing a settlement agreement that includes waiving the right to bring tribunal claims, the total package should reflect that. If there are circumstances around your redundancy that give rise to other claims, that can affect the value of a negotiated settlement. A solicitor can advise you on whether the offer is reasonable before you commit to anything.',
  },
  {
    q: 'Is redundancy pay taxable?',
    a: 'Statutory redundancy pay is tax-free up to £30,000 under ITEPA 2003 s.403. If your total termination payment exceeds £30,000, the excess is taxable at your marginal rate. Payment in lieu of notice (PILON) is always taxed as earnings under ITEPA 2003 s.402D, regardless of what it is called in your agreement. This distinction matters when you are working out what you will actually receive, and it is one reason the way a settlement agreement is drafted can affect your net position.',
  },
  {
    q: 'Do I need a solicitor to sign a redundancy settlement agreement?',
    a: 'Yes, if your employer is asking you to sign a settlement agreement. Under ERA 1996 s.203, a settlement agreement is only legally valid if you have received independent legal advice from a qualified, SRA-regulated solicitor who is named in the agreement. In practice, employers standardly provide a capped contribution (typically £350 to £500+ plus VAT) directly to your solicitor upon completion of the agreement, while work exceeding the cap or abortive work remains subject to the solicitor engagement terms.',
  },
  {
    q: 'How do employers and HR calculate statutory redundancy, and how can I check their figures?',
    a: 'Employers calculate statutory redundancy pay using your age, complete years of service (capped at 20), and gross weekly pay (capped at £751 in Great Britain or £783 in Northern Ireland from 6 April 2026, up to a £22,530 GB maximum). To verify whether HR has applied the right cap, 12-week variable-pay average, or notice rules, enter your details into the calculator above before speaking with a solicitor.',
  },
  {
    q: 'What counts as a week\'s pay for redundancy purposes?',
    a: 'A week\'s pay is your gross contractual pay for a normal working week under ERA 1996 ss.221-224. For salaried employees with fixed hours, that is your weekly rate. If your hours or pay vary, a 12-week average is used. Contractually guaranteed overtime counts. Discretionary bonuses, pension contributions, and benefits in kind do not.',
  },
  {
    q: 'What if my employer has used the wrong weekly pay cap?',
    a: 'If your redundancy date falls on or after 6 April 2026 and your employer has calculated your statutory pay using the old 2025 cap of £719 rather than the current £751, they have underpaid you. You can raise this in writing. If it is not resolved, an Employment Tribunal claim is available, but you should start ACAS Early Conciliation within 6 months less 1 day of the date payment was due (3 months less 1 day if that was before 1 October 2026). A solicitor can help you draft the letter or advise on next steps.',
  },
]

const FAQ_SCHEMA_ITEMS = REDUNDANCY_FAQS.map(({ q, a }) => ({ question: q, answer: a }))

const HOWTOCALCULATE_STEPS = [
  'Find your gross weekly pay: divide your annual salary by 52.',
  'Apply the weekly cap: £751 in Great Britain (£783 in Northern Ireland). ERA 1996 s.227, SI 2026/310.',
  'Count your complete years of continuous service, up to a maximum of 20 qualifying years.',
  'Apply the age multiplier for each year: 0.5 for years under age 22, 1.0 for years aged 22-40, 1.5 for years aged 41 and over. ERA 1996 ss.162-163.',
  'Multiply the capped weekly pay by the multiplier for each year of service and total all years.',
  'Check whether a PILON (Payment in Lieu of Notice) is included. PILON is always taxed as earnings under ITEPA 2003 s.402D.',
  'Apply the £30,000 tax-free threshold to the non-PILON redundancy element under ITEPA 2003 s.403.',
  'Subtract income tax and National Insurance from any taxable element to find your estimated net take-home.',
]

const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': ['WebApplication', 'SoftwareApplication'],
      name: 'UK Statutory Redundancy Pay Calculator 2026',
      url: 'https://settlementcheck.co.uk/redundancy-calculator/',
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
        'Free UK statutory redundancy pay calculator. Calculates exact redundancy entitlement under April 2026 statutory rates (£751 weekly cap, age-band multipliers, 20-year service limit) and estimates net take-home pay.',
      featureList: [
        'Automatic application of age multipliers (0.5x under 22, 1.0x 22 to 40, 1.5x 41 and over)',
        'April 2026 statutory weekly pay cap (£751 in Great Britain, £783 in Northern Ireland)',
        'Maximum statutory redundancy calculation up to £22,530',
        'Net take-home estimation splitting taxable PILON from the £30,000 exemption',
        'Instant result with zero email requirement',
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
          name: 'Employment Rights Act 1996, Section 162',
          url: 'https://www.legislation.gov.uk/ukpga/1996/18/section/162',
        },
        {
          '@type': 'Legislation',
          name: 'Employment Rights Act 1996, Section 227',
          url: 'https://www.legislation.gov.uk/ukpga/1996/18/section/227',
        },
        {
          '@type': 'Legislation',
          name: 'The Employment Rights (Increase of Limits) Order 2026',
          url: 'https://www.legislation.gov.uk/uksi/2026/index',
        },
        {
          '@type': 'Legislation',
          name: 'Income Tax (Earnings and Pensions) Act 2003, Section 403',
          url: 'https://www.legislation.gov.uk/ukpga/2003/1/section/403',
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
      name: 'How to calculate statutory redundancy pay in 2026',
      description:
        'Step-by-step calculation of UK statutory redundancy pay using April 2026 rates: £751 weekly cap in Great Britain, age multipliers, and tax treatment.',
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
          name: 'Redundancy Pay Calculator',
          item: 'https://settlementcheck.co.uk/redundancy-calculator/',
        },
      ],
    },
  ],
}

export default function RedundancyCalculatorPage() {
  const statutoryRows = getRedundancyStatutoryRows()
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(JSON_LD) }}
      />
      <HomeClient
        title={
          <>
            <em style={{ fontStyle: 'italic', color: '#D9603B' }}>Redundancy pay</em>{' '}
            calculator UK (2026)
          </>
        }
        postHeroSlot={
          <EmbeddedCalculatorCard
            badge="Instant 2026 Redundancy Check"
            title="Estimate Your Redundancy & Settlement Baseline"
            subtitle="Check your April 2026 statutory redundancy minimum (£751/wk cap) and illustrative settlement range before speaking with HR."
            disputeType="redundancy"
            ctaText="Calculate My Full Take-Home Package →"
          />
        }
        leadBullets={[
          {
            label: 'Check your calculated statutory baseline (subject to eligibility)',
            detail: 'Calculated statutory redundancy pay forms the statutory baseline (subject to eligibility under s.141 ERA 1996). Based on your age, salary, and length of service at April 2026 rates, the calculator shows your baseline before you consult a solicitor.',
          },
          {
            label: 'Compare your offer against statutory baselines',
            detail: 'Many employers offer exactly the statutory minimum and no more. If you are also signing away the right to bring a tribunal claim, the total package should reflect that.',
          },
          {
            label: 'Understand your actual take-home pay',
            detail: 'Redundancy pay and PILON are taxed differently. The calculator separates both and shows the net figure after tax, because that is the number that actually matters.',
          },
          {
            label: 'Independent legal advice under s.203(3) ERA 1996',
            detail: 'Under Section 203(3) ERA 1996, a settlement agreement is only legally binding once you have received advice from an independent adviser. In practice, employers standardly provide a capped contribution (£350 to £500+ plus VAT) toward legal fees upon completion.',
          },
        ]}
        steps={REDUNDANCY_STEPS}
        faqItems={REDUNDANCY_FAQS}
        ctaLabel="Calculate my redundancy pay →"
        ctaHref="/calculator/?reason=redundancy"
        howItWorksTitle="Three steps to understand your redundancy position."
        howItWorksLead="From your statutory minimum to what you will actually take home. Free, no email required."
        taxSectionTitle="How much tax will you pay on your redundancy package?"
        statutoryRows={statutoryRows}
        pageLinks={[
          {
            href: '/calculator/',
            label: 'Settlement Agreement Calculator',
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
            href: '/guides/redundancy-pay-cap-2026/',
            label: 'Redundancy Pay Cap 2026 Explained',
          },
          {
            href: '/nhs-mars-calculator/',
            label: 'NHS Redundancy & MARS Calculator',
          },
          {
            href: '/tupe-redundancy-calculator/',
            label: 'TUPE Redundancy Calculator',
          },
          {
            href: '/penp-calculator/',
            label: 'PILON & PENP Notice Pay Calculator',
          },
          {
            href: '/protective-award-calculator/',
            label: 'Protective Award Calculator (Up to 180 Days)',
          },
          {
            href: '/guides/settlement-agreement-acas-calculations/',
            label: 'ACAS-Based Calculations Guide',
          },
          {
            href: '/guides/what-is-a-fair-settlement-agreement/',
            label: 'What Is a Fair Settlement Agreement?',
          },
          {
            href: '/guides/how-to-negotiate-a-settlement-agreement/',
            label: 'How to Negotiate Your Settlement',
          },
          {
            href: '/redundancy/',
            label: 'Sector Redundancy & Restructuring Guide (NHS, Civil Service, Finance)',
          },
          {
            href: '/guides/redundancy-vs-settlement-agreement/',
            label: 'Redundancy Pay vs Settlement Agreement Comparison',
          },
          {
            href: '/statutory-rates-history/',
            label: 'Statutory Redundancy Weekly Cap History (2000-2026)',
          },
        ]}
      />
      <DynamicFaqSection pathname="/redundancy-calculator/" />
    </>
  )
}
