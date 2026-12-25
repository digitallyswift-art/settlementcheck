import type { Metadata } from 'next'
import Link from 'next/link'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import FaqAccordion from '@/components/FaqAccordion'
import EmbeddedCalculatorCard from '@/components/EmbeddedCalculatorCard'
import RelatedArticles from '@/components/RelatedArticles'
import { safeJsonLdStringify } from '@/lib/seo/safe-json-ld'

export const metadata: Metadata = {
  metadataBase: new URL('https://settlementcheck.co.uk'),
  title: 'Fair Work Agency 2026: What It Enforces | SettlementCheck',
  description:
    'The Fair Work Agency launched on 7 April 2026 under the Employment Rights Act 2025. See what it enforces, its tribunal powers, and how it affects settlements.',
  alternates: {
    canonical: 'https://settlementcheck.co.uk/guides/fair-work-agency/',
  },
  openGraph: {
    title: 'What Is the Fair Work Agency? Guide | SettlementCheck',
    description:
      'The Fair Work Agency launched on 7 April 2026 under the Employment Rights Act 2025. Learn what it enforces, its powers, and its impact on settlement talks.',
    url: 'https://settlementcheck.co.uk/guides/fair-work-agency/',
    type: 'website',
    locale: 'en_GB',
    images: [{ url: '/og-image.png', width: 1200, height: 630 }],
  },
}

const FAQS = [
  {
    q: 'Is the Fair Work Agency the same as ACAS-based enforcement?',
    a: 'No. ACAS provides dispute resolution and statutory guidance for settlement talks. The Fair Work Agency is a separate government enforcement agency for statutory minimum rights such as the minimum wage. They serve different functions.',
  },
  {
    q: 'Can the Fair Work Agency help if my settlement payout is too low?',
    a: 'The Fair Work Agency does not enforce the negotiated terms of a private settlement agreement. It enforces statutory minimum rights, so if you are owed minimum wage arrears it can investigate that breach and, in some cases, bring employment tribunal proceedings on a worker\'s behalf. Disputes about the amount you negotiated need independent legal advice.',
  },
  {
    q: 'What rights does the Fair Work Agency enforce?',
    a: 'Since launching on 7 April 2026, the FWA enforces the minimum wage, employment agency rules, gangmaster licensing standards and certain parts of the Modern Slavery Act 2015. The Government has said it will take on further rights such as holiday pay and statutory sick pay over time, with no date yet confirmed.',
  },
  {
    q: 'When did the Fair Work Agency start?',
    a: 'The Fair Work Agency launched on 7 April 2026. It was created under the Employment Rights Act 2025 (formerly the Employment Rights Bill) and is being rolled out in phases, with National Minimum Wage compliance work expected to move fully to the FWA from April 2027.',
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
  headline: 'What Is the Fair Work Agency and Does It Affect My Settlement Agreement?',
  url: 'https://settlementcheck.co.uk/guides/fair-work-agency/',
  datePublished: '2026-05-20',
  dateModified: '2026-12-18',
  publisher: {
    '@type': 'Organization',
    name: 'SettlementCheck',
    url: 'https://settlementcheck.co.uk',
  },
}

function CheckIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" className="text-coral flex-shrink-0 mt-0.5">
      <path d="M4 10.5L8 14.5L16 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function InfoIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" className="text-coral flex-shrink-0 mt-0.5">
      <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="2" />
      <path d="M10 9V14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <circle cx="10" cy="6.5" r="1" fill="currentColor" />
    </svg>
  )
}

export default function FairWorkAgencyGuide() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(faqSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(articleSchema) }} />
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
              <span className="text-xs font-medium text-muted tracking-wide uppercase">Fair Work Agency</span>
            </div>
            <h1 className="sc-h1 mb-4">
              What is the Fair Work Agency and does it affect my settlement agreement?
            </h1>
            <p className="text-[14px] text-muted mb-5">
              Updated December 2026 · Checked against the Employment Rights Act 2025 and GOV.UK guidance
            </p>
            <p className="sc-lead leading-relaxed">
              Wondering if the Fair Work Agency changes your settlement agreement? The FWA launched on 7 April 2026 under the Employment Rights Act 2025 and now enforces statutory minimum rights such as the minimum wage. Check your statutory baseline in 60 seconds with no email required, see what the FWA covers, and prepare clear questions for an independent solicitor.
            </p>
            <div className="mt-6 rounded-xl border border-rule bg-white p-4 flex gap-3">
              <InfoIcon />
              <p className="text-[14px] text-ink leading-relaxed">
                Quick answer: the Fair Work Agency is a government enforcement agency that launched on 7 April 2026. It enforces the minimum wage, employment agency rules, gangmaster licensing and parts of the Modern Slavery Act 2015. It does not enforce the negotiated terms of your settlement agreement.
              </p>
            </div>
          </div>
        </section>

        {/* Embedded Calculator */}
        <section className="py-10 bg-card border-b border-rule">
          <div className="max-w-2xl mx-auto px-5">
            <EmbeddedCalculatorCard
              badge="April 2026 Statutory Check"
              title="How does your offer compare to the statutory baseline?"
              subtitle="Check your calculated statutory baseline, notice pay, and tax-free split under current April 2026 UK limits."
              disputeType="general"
              statutoryPills={[
                { label: 'Weekly Pay Cap', value: '£751/week', statute: 'SI 2026/310' },
                { label: 'Tax-Free Exemption', value: '£30,000', statute: 'ITEPA 2003 s.403' },
                { label: 'Legal Fee Contribution', value: '£350 to £500+ plus VAT', statute: 'Paid on Completion' },
              ]}
              initialSalary={45000}
              initialYears={4}
              initialAge={38}
              ctaText="Check my offer now →"
            />
          </div>
        </section>

        {/* What it will do */}
        <section className="py-12 border-b border-rule">
          <div className="max-w-2xl mx-auto px-5">
            <h2 className="guide-h2 mb-4">What does the Fair Work Agency do?</h2>
            <p className="guide-body mb-6">
              The Fair Work Agency enforces statutory minimum working standards. It can inspect workplaces, investigate complaints, issue penalties, and take action against employers who breach minimum rights. Its remit is growing in phases.
            </p>
            <ul className="flex flex-col gap-3">
              {[
                'Enforces the minimum wage, employment agency rules, gangmaster licensing and certain parts of the Modern Slavery Act 2015.',
                'Inspects workplaces and requires employers to produce documents and evidence.',
                'Issues Notices of Underpayment requiring employers to pay workers what they are owed, plus a penalty.',
                'Can bring employment tribunal proceedings on a worker\'s behalf.',
                'Will take on further rights such as holiday pay and statutory sick pay over time (no date confirmed).',
              ].map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <CheckIcon />
                  <span className="text-[15px] text-ink leading-relaxed">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Which bodies it replaces */}
        <section className="py-12 border-b border-rule bg-white">
          <div className="max-w-2xl mx-auto px-5">
            <h2 className="guide-h2 mb-4">Which enforcement bodies does the Fair Work Agency replace?</h2>
            <p className="guide-body mb-6">
              The FWA brings together enforcement work that used to be split across separate bodies. The transfer is happening in phases.
            </p>
            <div className="rounded-xl border border-rule overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-ink text-white">
                    <th className="text-left px-4 py-3 font-medium">Body</th>
                    <th className="text-left px-4 py-3 font-medium">What it enforced</th>
                    <th className="text-left px-4 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ['Gangmasters and Labour Abuse Authority (GLAA)', 'Labour exploitation, modern slavery, gangmaster licensing', 'Part of the FWA since April 2026'],
                    ['Employment Agency Standards Inspectorate (EASI)', 'Employment agency conduct, unlawful fees, record keeping', 'Part of the FWA since April 2026'],
                    ['Office of the Director of Labour Market Enforcement', 'Labour market enforcement strategy', 'Part of the FWA since April 2026'],
                    ['HMRC National Minimum Wage compliance', 'Minimum wage and Living Wage compliance', 'Moving to the FWA, expected from April 2027'],
                  ].map(([body, enforced, status], i) => (
                    <tr key={body} className={i % 2 === 0 ? 'bg-paper' : 'bg-white'}>
                      <td className="px-4 py-3 text-ink font-medium">{body}</td>
                      <td className="px-4 py-3 text-ink">{enforced}</td>
                      <td className="px-4 py-3 text-ink">{status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Settlement impact */}
        <section className="py-12 border-b border-rule">
          <div className="max-w-2xl mx-auto px-5">
            <h2 className="guide-h2 mb-4">Does the Fair Work Agency affect my settlement agreement?</h2>
            <p className="guide-body mb-4">
              The Fair Work Agency enforces statutory minimum standards, not private settlement terms. Your settlement agreement is a contract between you and your employer, so the FWA cannot settle disputes over negotiated amounts.
            </p>
            <p className="guide-body mb-4">
              However, if you are owed statutory money it enforces, such as minimum wage arrears, the FWA can investigate the underlying breach. Before you sign, check that unpaid statutory sums are dealt with, because a valid settlement agreement usually waives your right to claim them later. Under Section 203(3) of the Employment Rights Act 1996, a relevant independent adviser, such as a solicitor, must advise you before a waiver is valid, with employers standardly contributing £350 to £500+ plus VAT upon completion (excess or abortive work is subject to your solicitor engagement terms).
            </p>
            <p className="guide-body">
              To check how your offer compares to UK benchmarks, see our guide on{' '}
              <Link href="/guides/what-is-a-fair-settlement-agreement/" className="text-coral underline underline-offset-2 hover:text-ink">
                what makes a settlement agreement fair
              </Link>{' '}
              or check how your baseline is calculated under{' '}
              <Link href="/guides/settlement-agreement-acas-calculations/" className="text-coral underline underline-offset-2 hover:text-ink">
                ACAS-based settlement calculations
              </Link>.
            </p>
          </div>
        </section>

        {/* Launch timeline */}
        <section className="py-12 border-b border-rule bg-white">
          <div className="max-w-2xl mx-auto px-5">
            <h2 className="guide-h2 mb-4">When did the Fair Work Agency launch?</h2>
            <p className="guide-body mb-4">
              The Fair Work Agency launched on 7 April 2026, after the Employment Rights Bill became the Employment Rights Act 2025. It is being rolled out in phases: it first brought together the existing enforcement bodies, with National Minimum Wage compliance work expected to move across fully from April 2027 and holiday pay and statutory sick pay to follow at a later date.
            </p>
            <p className="guide-body">
              The FWA does not change the underlying employment rights you already have. If you are currently negotiating an exit or facing redundancy, see our guide on{' '}
              <Link href="/guides/how-to-negotiate-a-settlement-agreement/" className="text-coral underline underline-offset-2 hover:text-ink">
                how to negotiate a settlement agreement
              </Link>{' '}
              for your next steps.
            </p>
          </div>
        </section>

        {/* CTA */}
        <section className="py-12 border-b border-rule bg-ink">
          <div className="max-w-2xl mx-auto px-5 text-center">
            <h2 className="font-serif text-white text-[22px] font-[460] tracking-[-0.012em] leading-snug mb-2">
              Check where your offer stands
            </h2>
            <p className="text-white/70 text-[15px] leading-relaxed mb-6">
              See your calculated statutory baseline, tax split, and commercial settlement range before speaking to a solicitor.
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
              Free, confidential, no email required · Employers standardly contribute £350 to £500+ plus VAT toward independent legal advice upon completion
            </p>
          </div>
        </section>

        {/* FAQs */}
        <section className="py-12 border-b border-rule">
          <div className="max-w-2xl mx-auto px-5">
            <h2 className="guide-h2 mb-8">Frequently asked questions</h2>
            <FaqAccordion faqs={FAQS} />

            {/* Related Articles Component */}
            <RelatedArticles
              title="Related Guides & Calculators"
              items={[
                {
                  href: '/guides/settlement-agreement-acas-calculations/',
                  title: 'ACAS-Based Settlement Calculations',
                  description: 'Learn how statutory redundancy formulas, the £751 weekly cap, and notice pay interact.',
                  tag: 'Calculations',
                },
                {
                  href: '/guides/what-is-a-fair-settlement-agreement/',
                  title: 'What Is a Fair Settlement Agreement?',
                  description: 'Understand multiplier ranges, statutory baselines, and warning signs of a low offer.',
                  tag: 'Settlement Guides',
                },
                {
                  href: '/guides/how-to-negotiate-a-settlement-agreement/',
                  title: 'How to Negotiate a Settlement Agreement',
                  description: 'How settlement talks work, without prejudice rules, and legal fee contributions.',
                  tag: 'Negotiation',
                },
                {
                  href: '/redundancy-calculator/',
                  title: 'Redundancy Pay Calculator',
                  description: 'Free tool applying 2026/2027 statutory weekly caps and age multipliers.',
                  tag: 'Calculator',
                },
              ]}
            />
          </div>
        </section>

        {/* References */}
        <section className="py-12 bg-paper">
          <div className="max-w-2xl mx-auto px-5">
            <h3 className="text-xs font-semibold text-muted uppercase tracking-wider mb-4">Statutory Framework &amp; Government Sources</h3>
            <ol className="list-decimal pl-4 text-xs text-muted flex flex-col gap-2">
              <li>
                <a href="https://www.gov.uk/government/publications/employment-rights-bill-factsheets/fair-work-agency" target="_blank" rel="noopener noreferrer" className="hover:text-ink underline">
                  GOV.UK: Fair Work Agency factsheet (launch date, remit and powers)
                </a>
              </li>
              <li>
                <a href="https://bills.parliament.uk/bills/3737" target="_blank" rel="noopener noreferrer" className="hover:text-ink underline">
                  UK Parliament: Employment Rights Act 2025 bill stages (establishing the Fair Work Agency)
                </a>
              </li>
              <li>
                <a href="https://www.gov.uk/government/organisations/department-for-business-and-trade" target="_blank" rel="noopener noreferrer" className="hover:text-ink underline">
                  Department for Business and Trade (DBT) - Labour Market Enforcement Directives
                </a>
              </li>
              <li>
                <a href="https://www.legislation.gov.uk/ukpga/1996/18/contents" target="_blank" rel="noopener noreferrer" className="hover:text-ink underline">
                  Employment Rights Act 1996 (Primary UK workplace rights framework)
                </a>
              </li>
              <li>
                <a href="https://www.acas.org.uk/code-of-practice-settlement-agreements" target="_blank" rel="noopener noreferrer" className="hover:text-ink underline">
                  Acas Code of Practice on Settlement Agreements
                </a>
              </li>
            </ol>
            <div className="mt-8 pt-6 border-t border-rule text-xs text-muted leading-relaxed">
              <strong>Disclaimer:</strong> SettlementCheck is an independent information service and calculation tool. We are not affiliated with the UK Government or any public enforcement agency. This guide provides factual analysis on labour market enforcement reforms and does not constitute formal legal counsel.
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}
