import type { Metadata } from 'next'
import Script from 'next/script'
import HomeClient from '../HomeClient'
import type { StatutoryRow, StepItem } from '../HomeClient'
import type { FaqItem } from '@/components/FaqAccordion'
import { getUnfairDismissalStatutoryRows } from '@/lib/statutory-rates'
import DynamicFaqSection from '@/components/seo/DynamicFaqSection'
import { safeJsonLdStringify } from '@/lib/seo/safe-json-ld'
import { SETTLEMENT_CHECK_PUBLISHER } from '@/lib/seo/schema-constants'

import { resolveDynamicSeoMetadata } from '@/lib/seo/dynamic-metadata'

const STATIC_METADATA: Metadata = {
  metadataBase: new URL('https://settlementcheck.co.uk'),
  title: {
    absolute: 'Unfair Dismissal Calculator UK 2026 | SettlementCheck',
  },
  description:
    'Estimate your unfair dismissal basic and compensatory award using current UK statutory rates. Check where your offer stands in 60 seconds.',
  alternates: {
    canonical: 'https://settlementcheck.co.uk/unfair-dismissal-calculator/',
  },
  openGraph: {
    title: 'Unfair Dismissal Calculator UK 2026 | SettlementCheck',
    description:
      'Estimate your unfair dismissal basic and compensatory award using current UK statutory rates. Check where your offer stands in 60 seconds.',
    url: 'https://settlementcheck.co.uk/unfair-dismissal-calculator/',
    type: 'website',
    locale: 'en_GB',
    images: [{ url: '/og-image.png', width: 1200, height: 630 }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Unfair Dismissal Calculator UK 2026 | SettlementCheck',
    description:
      'Estimate your unfair dismissal award using current UK statutory rates. Free check, no email required.',
  },
}

export async function generateMetadata(): Promise<Metadata> {
  return resolveDynamicSeoMetadata('/unfair-dismissal-calculator/', STATIC_METADATA)
}

const UNFAIR_DISMISSAL_STEPS: StepItem[] = [
  {
    n: '01',
    t: 'Understand what the law says you could be owed',
    d: 'An unfair dismissal award has two parts: a basic award calculated from your age, pay, and service, and a compensatory award for your actual financial loss. Enter your details and the calculator shows both, based on April 2026 statutory rates.',
  },
  {
    n: '02',
    t: 'See whether your settlement offer reflects your claim',
    d: 'The compensatory award can cover lost earnings, lost benefits, future job loss, and pension. In Great Britain, where your employment ends on or after 1 January 2027, there is no cap on the compensatory award (Employment Rights Act 2025). For earlier terminations it is capped at £123,543 or 52 weeks\' gross pay, whichever is lower. The calculator shows where the offer you have received sits against that range, so you can see whether it is reasonable before you decide anything.',
  },
  {
    n: '03',
    t: 'Know the net figure before you commit',
    d: 'The first £30,000 of an unfair dismissal settlement is tax-free. PILON is taxed separately as earnings. Getting the tax treatment wrong is one of the most common drafting errors in settlement agreements. The calculator separates both so you know what you will actually receive.',
  },
]

const UNFAIR_DISMISSAL_FAQS: FaqItem[] = [
  {
    q: 'I\'ve been dismissed. How do I know if it was unfair?',
    a: 'Dismissal is potentially unfair when your employer either had no valid reason, or had a reason but handled the process badly. A fair dismissal requires a potentially fair reason (such as conduct, capability, or redundancy) and a fair procedure. If you were not given a proper warning, not given a chance to respond, or feel the decision was made before any investigation took place, those are all things a solicitor will want to look at. You need six months\' continuous service to claim ordinary unfair dismissal where your employment in Great Britain ends on or after 1 January 2027 (two years for earlier terminations), but some reasons for dismissal are automatically unfair with no qualifying period at all.',
  },
  {
    q: 'What if I have not worked there long enough to claim?',
    a: 'For ordinary unfair dismissal you need six months\' continuous service where your employment in Great Britain ends on or after 1 January 2027 (two years for earlier terminations). That qualifying period does not apply to every type of claim. If your dismissal was connected to whistleblowing (a protected disclosure under ERA 1996 s.103A), pregnancy or maternity leave, trade union membership or activity, or asserting a statutory right, those are automatically unfair regardless of how long you have worked there. If any of these might apply to your situation, it is worth getting advice before assuming you have no claim.',
  },
  {
    q: 'How much could an unfair dismissal claim be worth?',
    a: 'An unfair dismissal award has two parts. The basic award is calculated on your age, weekly pay (capped at £751 from April 2026), and years of service, up to a maximum of £22,530. The compensatory award reflects your actual financial loss: immediate lost earnings, future job loss, lost benefits, and pension. In Great Britain, where your employment ends on or after 1 January 2027, there is no cap on the compensatory award (Employment Rights Act 2025). For earlier terminations it is capped at £123,543 or 52 weeks\' gross pay, whichever is lower. The total award can also be increased by up to 25% if your employer failed to follow a fair disciplinary process.',
  },
  {
    q: 'What does the compensatory award actually cover?',
    a: 'A tribunal, or the parties when settling, will look at your financial loss from the date of dismissal. That includes immediate lost earnings up to settlement or hearing, future earnings if you have not yet found a comparable job, loss of pension contributions, and a small conventional sum for loss of statutory rights. If you contributed to the dismissal in any way, the award may be reduced. If your employer failed to follow the ACAS Code of Practice on disciplinary procedures, the award can be increased.',
  },
  {
    q: 'What is the difference between settling and going to tribunal?',
    a: 'A settlement is certain, private, and faster. A tribunal claim can take many months and the outcome is never guaranteed. Your employer may argue that the dismissal was procedurally fair, that you contributed to it, or seek a Polkey reduction for factors that reduce the award. That is not a reason to accept a low offer, but it is a reason to get proper advice on what the claim is realistically worth before deciding. Most cases settle before a hearing, often during ACAS early conciliation.',
  },
  {
    q: 'Is my settlement payment taxable?',
    a: 'The first £30,000 of a termination payment, including the basic award and compensatory element, is tax-free under ITEPA 2003 s.403. Amounts above £30,000 are taxable at your marginal rate. Payment in lieu of notice (PILON) is always taxed as earnings under ITEPA 2003 s.402D, regardless of what your settlement agreement calls it. How the payment is allocated in the agreement affects what you take home, which is one reason the drafting matters.',
  },
  {
    q: 'Do I need a solicitor to sign a settlement agreement?',
    a: 'Yes. Under ERA 1996 s.203, a settlement agreement is only legally binding if you have received advice from a relevant independent adviser, such as a solicitor. The adviser must be insured and identified in the agreement. In practice, employers standardly provide a capped contribution (typically between £350 and £500+ plus VAT) upon agreement completion to cover standard advice. The settlement agreement cannot validly waive your employment claims without that advice being in place.',
  },
  {
    q: 'What is ACAS early conciliation?',
    a: 'Before you can bring a claim to an Employment Tribunal, you must first notify ACAS and allow them the opportunity to help resolve the dispute. This is a legal requirement under ERA 1996 s.18A and is known as early conciliation. The process is free and confidential, usually takes up to six weeks, and many cases settle during this window. If it does not resolve the matter, ACAS issues a certificate that allows you to proceed to tribunal.',
  },
]

const FAQ_SCHEMA_ITEMS = UNFAIR_DISMISSAL_FAQS.map(({ q, a }) => ({ question: q, answer: a }))

const HOWTOCALCULATE_STEPS = [
  'Confirm you have the qualifying service for ordinary unfair dismissal: six months where your employment in Great Britain ends on or after 1 January 2027, or two years for earlier terminations. Otherwise identify whether an automatically unfair reason applies. ERA 1996 ss.94 and 108.',
  'Calculate the basic award: capped weekly pay (£751), years of service (up to 20), and your age multiplier (0.5/1.0/1.5). ERA 1996 ss.162-163.',
  'Assess the compensatory award: immediate loss of earnings, future loss, lost benefits, and loss of pension.',
  'Check whether a compensatory cap applies: there is none where your employment ends on or after 1 January 2027 (Employment Rights Act 2025). For earlier terminations, the cap is the lower of £123,543 or 52 weeks\' gross pay (ERA 1996 s.124).',
  'Consider any Polkey reduction if your employer followed some (but not full) fair procedure.',
  'Consider an ACAS uplift of up to 25% if your employer failed to follow the ACAS Code of Practice on disciplinary and grievance procedures.',
  'Add PILON if included. PILON is always taxed as earnings under ITEPA 2003 s.402D.',
  'Apply the £30,000 tax-free threshold to the non-PILON termination elements under ITEPA 2003 s.403.',
]

const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': ['WebApplication', 'SoftwareApplication'],
      name: 'UK Unfair Dismissal Compensation Calculator 2026',
      url: 'https://settlementcheck.co.uk/unfair-dismissal-calculator/',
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
        'Free UK unfair dismissal compensation calculator. Evaluates basic and compensatory awards under April 2026 statutory rates, treating the compensatory award as uncapped for terminations from 1 January 2027 in Great Britain (capped at £123,543 or 52 weeks\' pay before then), Polkey reductions, and the £30,000 tax-free exemption.',
      featureList: [
        'Statutory basic award calculation capped at £751 per week (max £22,530)',
        'Compensatory award assessment: uncapped for terminations from 1 January 2027 in Great Britain, capped at £123,543 or 52 weeks gross pay before then',
        'Evaluation of Polkey reductions and ACAS Code 1 uplifts up to 25 percent',
        'Net take-home pay estimate separating PILON from the £30,000 tax-free threshold',
        'Free tool with instant calculation and no email required',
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
          name: 'Employment Rights Act 1996, Section 119',
          url: 'https://www.legislation.gov.uk/ukpga/1996/18/section/119',
        },
        {
          '@type': 'Legislation',
          name: 'Employment Rights Act 1996, Section 123',
          url: 'https://www.legislation.gov.uk/ukpga/1996/18/section/123',
        },
        {
          '@type': 'Legislation',
          name: 'Employment Rights Act 1996, Section 124',
          url: 'https://www.legislation.gov.uk/ukpga/1996/18/section/124',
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
      name: 'How to calculate an unfair dismissal award in 2026',
      description:
        'Step-by-step guide to estimating a UK unfair dismissal basic and compensatory award using April 2026 statutory rates.',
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
          name: 'Unfair Dismissal Calculator',
          item: 'https://settlementcheck.co.uk/unfair-dismissal-calculator/',
        },
      ],
    },
  ],
}

export default function UnfairDismissalCalculatorPage() {
  const statutoryRows = getUnfairDismissalStatutoryRows()
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(JSON_LD) }}
      />
      <HomeClient
        title={
          <>
            Calculate your{' '}
            <em style={{ fontStyle: 'italic', color: '#D9603B' }}>unfair dismissal</em> settlement
          </>
        }
        leadBullets={[
          {
            label: 'Understand what you may be owed',
            detail: 'An unfair dismissal award has two parts: a basic award based on your age, pay, and service, and a compensatory award for your actual financial loss. The calculator shows both.',
          },
          {
            label: 'See if the offer on the table is reasonable',
            detail: 'In Great Britain, where your employment ends on or after 1 January 2027, the compensatory award is uncapped. For earlier terminations the cap is £123,543 or 52 weeks\' gross pay. Northern Ireland keeps a cap (£123,785 from 6 April 2026). The calculator shows where any offer you have received sits against that range.',
          },
          {
            label: 'Know your actual take-home figure',
            detail: 'The first £30,000 is tax-free. PILON is always taxed as earnings. The calculator separates both so you know what you will receive, not just what the headline figure says.',
          },
          {
            label: 'A settlement agreement needs independent legal advice',
            detail: 'Independent legal advice is a statutory validity condition under s.203(3) ERA 1996. In practice, employers standardly provide a capped contribution (£350 to £500+ plus VAT) toward your solicitor\'s fees upon completion of the agreement.',
          },
        ]}
        steps={UNFAIR_DISMISSAL_STEPS}
        faqItems={UNFAIR_DISMISSAL_FAQS}
        ctaLabel="Estimate my unfair dismissal award →"
        ctaHref="/calculator/?reason=performance"
        howItWorksTitle="Three steps to understand your unfair dismissal position."
        howItWorksLead="From what the law says you could be owed, to the net figure after tax. Free, no email required."
        taxSectionTitle="How much tax will you pay on an unfair dismissal settlement?"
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
            href: '/constructive-dismissal-calculator/',
            label: 'Constructive Dismissal Calculator',
          },
          {
            href: '/guides/unfair-dismissal-settlement-agreements/',
            label: 'Unfair Dismissal Settlement Guide 2026',
          },
          {
            href: '/guides/what-happens-if-you-do-not-sign/',
            label: 'What Happens If You Do Not Sign?',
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
            href: '/guides/pressured-to-sign/',
            label: 'Being Pressured to Sign? Know Your Rights',
          },
          {
            href: '/tribunal-backlog-tracker/',
            label: 'UK Employment Tribunal Backlog Tracker',
          },
          {
            href: '/guides/employment-tribunal-average-awards-uk/',
            label: 'Average UK Employment Tribunal Awards (MoJ Tables)',
          },
          {
            href: '/pip-settlement-calculator/',
            label: 'PIP Settlement Agreement Calculator',
          },
        ]}
      />
      <DynamicFaqSection pathname="/unfair-dismissal-calculator/" />
    </>
  )
}
