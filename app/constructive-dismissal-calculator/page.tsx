import type { Metadata } from 'next'
import Script from 'next/script'
import HomeClient from '../HomeClient'
import type { StatutoryRow, StepItem } from '../HomeClient'
import type { FaqItem } from '@/components/FaqAccordion'
import { getConstructiveDismissalStatutoryRows } from '@/lib/statutory-rates'
import DynamicFaqSection from '@/components/seo/DynamicFaqSection'
import { safeJsonLdStringify } from '@/lib/seo/safe-json-ld'
import { SETTLEMENT_CHECK_PUBLISHER } from '@/lib/seo/schema-constants'

import { resolveDynamicSeoMetadata } from '@/lib/seo/dynamic-metadata'

const STATIC_METADATA: Metadata = {
  metadataBase: new URL('https://settlementcheck.co.uk'),
  title: 'Constructive Dismissal Calculator UK 2026 | SettlementCheck',
  description:
    'Forced to resign by your employer? Estimate your constructive dismissal settlement using April 2026 statutory rates. Free check, no email.',
  alternates: {
    canonical: 'https://settlementcheck.co.uk/constructive-dismissal-calculator/',
  },
  openGraph: {
    title: 'Constructive Dismissal Calculator UK 2026 | SettlementCheck',
    description:
      'Forced to resign by your employer? Estimate your constructive dismissal settlement using April 2026 statutory rates. Free check, no email.',
    url: 'https://settlementcheck.co.uk/constructive-dismissal-calculator/',
    type: 'website',
    locale: 'en_GB',
    images: [{ url: '/og-image.png', width: 1200, height: 630 }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Constructive Dismissal Calculator UK 2026 | SettlementCheck',
    description:
      'Forced to resign? Calculate your constructive dismissal settlement under April 2026 UK rates. Free instant tool.',
  },
}

export async function generateMetadata(): Promise<Metadata> {
  return resolveDynamicSeoMetadata('/constructive-dismissal-calculator/', STATIC_METADATA)
}

const CONSTRUCTIVE_DISMISSAL_STEPS: StepItem[] = [
  {
    n: '01',
    t: 'Reviewing legal standing before resignation, not after',
    d: 'Legal rights change significantly once resignation occurs. Under ERA 1996 s.95(1)(c), an employee must establish that employer conduct constituted a fundamental breach of contract and that resignation occurred in direct response. Consulting an SRA-regulated solicitor before taking action preserves statutory options, as negotiations can often proceed while still in employment.',
  },
  {
    n: '02',
    t: 'Assessing statutory basic and compensatory award ceilings',
    d: 'Constructive dismissal claims are assessed using the statutory unfair dismissal formula. Inputting age, weekly earnings, and completed service outlines the statutory basic award and the compensatory award. In Great Britain, where employment ends on or after 1 January 2027, the compensatory award is uncapped (Employment Rights Act 2025); for earlier terminations it is capped at £123,543 or 52 weeks gross pay, whichever is lower (ERA 1996 s.124).',
  },
  {
    n: '03',
    t: 'Evaluating estimated net take-home figures',
    d: 'Under ITEPA 2003 s.403, the first £30,000 of compensation for loss of office is exempt from income tax and employee NICs. Contractual notice pay (PILON) is taxed separately as earnings under s.402D. Examining estimated net proceeds provides an accurate financial baseline.',
  },
]

const CONSTRUCTIVE_DISMISSAL_FAQS: FaqItem[] = [
  {
    q: 'My employer is making my life at work unbearable. Do I have a claim?',
    a: 'Possibly, but the legal test is specific. Constructive dismissal requires a fundamental breach of your employment contract by your employer, and you must resign in direct response to it. Common examples include a unilateral cut to your pay or hours, demotion without your consent, sustained bullying or harassment, or serious damage to the trust and confidence that underpins the employment relationship. The key word is fundamental. Not every difficult working situation meets the legal threshold. Getting advice before you resign is the most important step, because a solicitor can assess whether what you are experiencing is likely to qualify.',
  },
  {
    q: 'Why does it matter so much that I get advice before resigning?',
    a: 'Because your position is strongest while you are still employed. Before you resign, a solicitor can assess whether the breach is serious enough to support a claim, advise you on how to document what is happening, and in many cases open without prejudice discussions with your employer. That can result in a negotiated settlement where you leave on agreed terms with a financial package, without the risk and delay of a tribunal claim. If you resign first, without that preparation, you have fewer options and weaker negotiation standing.',
  },
  {
    q: 'What does it mean to "affirm" the breach?',
    a: 'If you continue working for a significant period after the event you say forced your resignation, a tribunal may find that you accepted the breach and carried on under the contract, which would undermine your constructive dismissal claim. There is no fixed time limit and it depends on the circumstances, but it is one reason acting promptly matters. Raising a formal grievance is often an important step to show you have not accepted the situation.',
  },
  {
    q: 'Do I need two years of service to claim?',
    a: 'For a standard constructive dismissal claim under ERA 1996 s.95(1)(c), you need six months of continuous employment where your employment in Great Britain ends on or after 1 January 2027 (two years for earlier terminations). However, if the conduct that forced you to resign was connected to a protected characteristic (such as your sex, race, disability, or age), a protected disclosure, pregnancy or maternity leave, or trade union membership, you may have additional claims that carry no qualifying period and can be worth significantly more. A solicitor will look at all potential heads of claim, not just the constructive dismissal route.',
  },
  {
    q: 'How much is a constructive dismissal settlement worth?',
    a: 'A constructive dismissal claim is valued on the same basis as unfair dismissal. The basic award is calculated using your age, weekly pay (capped at £751 from April 2026), and years of service. The compensatory award covers your actual financial loss. In Great Britain, where your employment ends on or after 1 January 2027, there is no cap on the compensatory award (Employment Rights Act 2025); for earlier terminations it is capped at £123,543 or 52 weeks\' gross pay, whichever is lower, under ERA 1996 s.124. If your employer failed to follow a fair grievance or disciplinary process, a tribunal can increase the award by up to 25%.',
  },
  {
    q: 'My employer has asked to have a "without prejudice" conversation. What does that mean?',
    a: 'A without prejudice conversation is one held with a genuine view to settling a dispute. What is said in that meeting generally cannot be used as evidence in tribunal proceedings. Under ERA 1996 s.111A, pre-termination negotiations (including settlement offers made before any formal dispute exists) are also protected from disclosure in ordinary unfair dismissal claims. If your employer has approached you about leaving, that conversation may have legal protection, but it does not stop you from seeking independent advice before responding or agreeing to anything.',
  },
  {
    q: 'How is a constructive dismissal settlement taxed?',
    a: 'The first £30,000 of a termination payment, including the basic award and compensatory element, is tax-free under ITEPA 2003 s.403. Amounts above £30,000 are taxable at your marginal rate. Payment in lieu of notice (PILON) is always taxed as earnings under ITEPA 2003 s.402D, regardless of what the agreement calls it. How the settlement is structured and allocated in the agreement affects your net take-home, which is one reason having a solicitor review and draft the document matters.',
  },
  {
    q: 'Do I need a solicitor to sign a settlement agreement?',
    a: 'Yes. Under ERA 1996 s.203, a settlement agreement is only legally binding if you have received advice from a relevant independent adviser, such as a solicitor. The adviser must be insured and named in the agreement. Without that, the agreement cannot validly waive your right to bring a claim. Your employer customarily contributes to the legal fees, typically between £350 and £750, which often covers the full cost of standard advice. It is the legal mechanism required to make the waiver binding.',
  },
]

const FAQ_SCHEMA_ITEMS = CONSTRUCTIVE_DISMISSAL_FAQS.map(({ q, a }) => ({ question: q, answer: a }))

const HOWTOCALCULATE_STEPS = [
  'Identifying the fundamental breach of contract: the specific act or omission by an employer that made the employment relationship untenable.',
  'Confirming resignation occurred in direct response to the breach without affirming the contract through ongoing unprotested service.',
  'Verifying qualifying service under ERA 1996 s.108 (six months where employment in Great Britain ends on or after 1 January 2027, two years for earlier terminations), or identifying whether an automatically unfair reason applies.',
  'Calculating the statutory basic award: capped weekly pay (£751), years of service (up to 20), and age multipliers under ERA 1996 ss.162-163.',
  'Estimating the compensatory award: financial losses arising from termination under ERA 1996 s.123.',
  'Checking the compensatory cap: none where employment ends on or after 1 January 2027 (Employment Rights Act 2025); for earlier terminations, the lower of £123,543 or 52 weeks gross pay under ERA 1996 s.124.',
  'Assessing potential Acas uplift of up to 25% where an employer unreasonably failed to comply with statutory grievance procedures.',
  'Applying the £30,000 tax-free threshold to eligible termination elements under ITEPA 2003 s.403, with notice pay taxed as earnings under s.402D.',
]

const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': ['WebApplication', 'SoftwareApplication'],
      name: 'UK Constructive Dismissal Settlement Calculator 2026',
      url: 'https://settlementcheck.co.uk/constructive-dismissal-calculator/',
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
        'Free UK constructive dismissal settlement calculator. Evaluates resignation claims following employer breach of contract, calculating statutory basic award and compensatory award caps under April 2026 rates.',
      featureList: [
        'Assessment of fundamental breach of contract and qualifying service (six months from 1 January 2027 in Great Britain, two years before)',
        'Basic award calculation using the April 2026 weekly pay cap of £751',
        'Compensatory award assessment: uncapped from 1 January 2027 in Great Britain, capped at the lower of £123,543 or 52 weeks gross pay before then',
        'Net take-home estimation splitting taxable PILON from the £30,000 exemption',
        'Immediate estimation with no email or personal information required',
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
          name: 'Employment Rights Act 1996, Section 95(1)(c)',
          url: 'https://www.legislation.gov.uk/ukpga/1996/18/section/95',
        },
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
      name: 'How to assess a constructive dismissal claim in 2026',
      description:
        'Step-by-step guide to evaluating a UK constructive dismissal claim and estimating settlement value using April 2026 statutory rates.',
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
          name: 'Constructive Dismissal Calculator',
          item: 'https://settlementcheck.co.uk/constructive-dismissal-calculator/',
        },
      ],
    },
  ],
}

export default function ConstructiveDismissalCalculatorPage() {
  const statutoryRows = getConstructiveDismissalStatutoryRows()
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(JSON_LD) }}
      />
      <HomeClient
        alertBanner={
          <div
            style={{
              background: '#ffffff',
              border: '2px solid #D9603B',
              borderRadius: 12,
              padding: '16px 20px',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              boxShadow: '0 4px 16px rgba(11, 31, 58, 0.06)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span
                style={{
                  background: 'rgba(217, 96, 59, 0.12)',
                  color: '#D9603B',
                  fontSize: 11,
                  fontFamily: 'var(--font-mono)',
                  fontWeight: 700,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  padding: '3px 8px',
                  borderRadius: 4,
                }}
              >
                Critical Safeguard
              </span>
              <strong style={{ fontSize: 15, color: '#0B1F3A' }}>
                Important Consideration: Seeking Specialist Employment Advice Prior to Resignation
              </strong>
            </div>
            <p style={{ margin: 0, fontSize: 13, color: '#5B6577', lineHeight: 1.55 }}>
              Ministry of Justice tribunal records show over 95% of constructive dismissal claims fail if an employee resigns prematurely. Your standing and financial protection are strongest while you remain employed. An SRA-regulated solicitor can often negotiate an agreed exit with legal fees covered by your employer.
            </p>
          </div>
        }
        title={
          <>
            Calculate your{' '}
            <em style={{ fontStyle: 'italic', color: '#D9603B' }}>constructive dismissal</em>{' '}
            settlement
          </>
        }
        leadBullets={[
          {
            label: 'Get advice before you resign',
            detail: 'Your position is strongest while you are still employed. A solicitor can assess your situation and often negotiate a settlement without you needing to resign at all.',
          },
          {
            label: 'Understand what a settlement could look like',
            detail: 'A constructive dismissal claim is valued the same as unfair dismissal. The calculator shows your basic award, compensatory range, and where any offer sits against the April 2026 caps.',
          },
          {
            label: 'Know your actual take-home figure',
            detail: 'The first £30,000 is tax-free. PILON is always taxed as earnings. The calculator shows you the net figure after tax, not just the headline number.',
          },
          {
            label: 'Other claims may apply alongside constructive dismissal',
            detail: 'If the conduct involved discrimination or whistleblowing, there may be additional claims with no qualifying period and a higher potential value. A solicitor will look at all of them.',
          },
        ]}
        steps={CONSTRUCTIVE_DISMISSAL_STEPS}
        faqItems={CONSTRUCTIVE_DISMISSAL_FAQS}
        ctaLabel="Calculate constructive dismissal estimate →"
        ctaHref="/calculator/?reason=constructive"
        howItWorksTitle="Three steps to understand your constructive dismissal position."
        howItWorksLead="From what you could be owed, to the net figure after tax. Free, no email required. Independent, not a law firm."
        taxSectionTitle="How much tax will you pay on a constructive dismissal settlement?"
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
            href: '/redundancy-calculator/',
            label: 'Redundancy Pay Calculator',
          },
          {
            href: '/guides/constructive-dismissal-settlement-agreements/',
            label: 'Constructive Dismissal Guide',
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
        ]}
      />
      <DynamicFaqSection pathname="/constructive-dismissal-calculator/" />
    </>
  )
}
