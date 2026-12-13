import type { Metadata } from 'next'
import Link from 'next/link'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import { safeJsonLdStringify } from '@/lib/seo/safe-json-ld'
import { loadPublishedGuideRegistryEntries } from '@/lib/guides-registry'

export const metadata: Metadata = {
  title: 'Employment Settlement Agreement Guides | SettlementCheck',
  description:
    'Independent UK settlement agreement guides covering April 2026 redundancy caps (£751/wk), £30,000 tax exemptions, and Section 203 solicitor rights.',
  alternates: {
    canonical: 'https://settlementcheck.co.uk/guides/',
  },
  openGraph: {
    title: 'Employment Settlement Agreement Guides | SettlementCheck',
    description:
      'Independent UK settlement agreement guides covering April 2026 redundancy caps (£751/wk), £30,000 tax exemptions, and Section 203 solicitor rights.',
    url: 'https://settlementcheck.co.uk/guides/',
    type: 'website',
    locale: 'en_GB',
    images: [{ url: '/og-image.png', width: 1200, height: 630 }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Employment Settlement Agreement Guides | SettlementCheck',
    description:
      'Independent UK settlement agreement guides covering April 2026 redundancy caps (£751/wk), £30,000 tax exemptions, and Section 203 solicitor rights.',
  },
}

const GUIDES = [
  {
    href: '/guides/settlement-agreement-after-grievance/',
    eyebrow: 'Grievance & ACAS Code 1',
    title: 'Settlement Agreement After Raising a Grievance UK (2026)',
    description: 'Offered a settlement after raising a grievance? Learn your Section 111A rights, victimisation protection under Equality Act 2010 s.27, and payout calculations.',
    readTime: '9 min read',
  },
  {
    href: '/guides/settlement-agreement-time-limits/',
    eyebrow: 'Time Limits & Tribunal Rules',
    title: 'Settlement Agreement Time Limits: 3-Month Tribunal Rule (2026)',
    description: 'Understand settlement agreement time limits, the ACAS 10-day consideration rule, and why negotiations do not pause the 3-month tribunal deadline.',
    readTime: '8 min read',
  },
  {
    href: '/guides/how-long-does-a-settlement-agreement-take/',
    eyebrow: 'Timeline & Payouts',
    title: 'How Long Does a Settlement Agreement Take? UK 2026 Timeline',
    description: 'Offered a settlement agreement? Learn the full UK timeline, Acas 10-day consideration rule, solicitor certification speed, and bank payout dates.',
    readTime: '8 min read',
  },
  {
    href: '/guides/settlement-agreement-reference/',
    eyebrow: 'Agreed References',
    title: 'Settlement Agreement Reference: UK 2026 Rules & Clauses',
    description: 'Offered a settlement agreement? Learn your agreed reference rights, standard clause wording, bad reference remedies, and how solicitors protect your career.',
    readTime: '7 min read',
  },
  {
    href: '/guides/settlement-agreement-restrictive-covenants/',
    eyebrow: 'Restrictive Covenants',
    title: 'Restrictive Covenants in Settlement Agreements: UK 2026 Rules',
    description: 'Received a settlement agreement with restrictive covenants? Learn non-compete rules, Tillman enforceability, and Section 225 tax traps.',
    readTime: '8 min read',
  },
  {
    href: '/guides/settlement-agreement-how-much/',
    eyebrow: 'Payout Benchmarks',
    title: 'Settlement Agreement: How Much Should You Get? UK 2026 Guide',
    description: 'Find out how much a UK settlement agreement should be in 2026. Commercial negotiation benchmarks, notice pay rules, £751 weekly cap, and tax calculations.',
    readTime: '7 min read',
  },
  {
    href: '/guides/compromise-agreement-calculator-uk/',
    eyebrow: 'Compromise Agreements',
    title: 'Compromise Agreement UK: What It Is, Calculation & 2026 Rules',
    description: 'Received a compromise agreement? Calculate your payout under 2026 UK rules. Weekly cap £751, £30,000 tax exemption, and negotiation steps.',
    readTime: '8 min read',
  },
  {
    href: '/guides/settlement-agreement-instead-of-pip/',
    eyebrow: 'Capability & PIPs',
    title: 'Settlement Agreement Instead of a PIP UK',
    description: 'Offered a settlement agreement instead of a Performance Improvement Plan? Check 2026 statutory rates, tax rules, and practical negotiation scripts.',
    readTime: '8 min read',
  },
  {
    href: '/guides/settlement-agreement-sick-leave/',
    eyebrow: 'Sick Leave & Health',
    title: 'Settlement Agreement on Sick Leave: UK Rights & Pay',
    description: 'Off work sick and offered a settlement agreement? Learn your 2026 rights, statutory notice pay rules, disability protections, and tax limits.',
    readTime: '8 min read',
  },
  {
    href: '/guides/protected-conversations-without-prejudice/',
    eyebrow: 'Section 111A ERA 1996',
    title: 'Protected Conversations & Without Prejudice UK',
    description: 'Understand the difference between Section 111A and Without Prejudice. Learn your rights, improper behaviour rules, and the ACAS 10-day consideration period.',
    readTime: '7 min read',
  },
  {
    href: '/guides/whistleblowing-settlement-agreements/',
    eyebrow: 'Part IVA ERA 1996',
    title: 'Whistleblowing Settlement Agreements UK 2026',
    description: 'Learn your rights after making a protected disclosure. Uncapped compensation, day-one rights, void gagging clauses, and 2026 Vento bands.',
    readTime: '8 min read',
  },
  {
    href: '/guides/maternity-redundancy-settlement-agreement/',
    eyebrow: 'Maternity & Redundancy',
    title: 'Maternity Redundancy Settlement Agreement UK (2026): Rights & Payouts',
    description: 'Facing redundancy during pregnancy or maternity leave? Learn your 18-month protection window, Regulation 10 vacancy priority, ring-fenced SMP, and payout rules.',
    readTime: '9 min read',
  },
  {
    href: '/guides/discrimination-settlement-agreements/',
    eyebrow: 'Equality Act 2010',
    title: 'Discrimination Settlement Agreements UK 2026',
    description: 'Learn how discrimination settlements work under the Equality Act 2010. Understand uncapped compensation, the 2026 Vento bands, and tax-free rules.',
    readTime: '8 min read',
  },
  {
    href: '/guides/unfair-dismissal-settlement-agreements/',
    eyebrow: 'Employment Law',
    title: 'Unfair Dismissal Settlement Agreements UK 2026',
    description: 'Learn how unfair dismissal settlements work in the UK. Understand 2026 compensation caps, Polkey rules, tax-free limits, and negotiation steps.',
    readTime: '8 min read',
  },
  {
    href: '/guides/constructive-dismissal-settlement-agreements/',
    eyebrow: 'Employment Law',
    title: 'Constructive Dismissal Settlement Agreements UK 2026',
    description: 'Learn how constructive dismissal settlement agreements work in the UK. Understand statutory limits, the £30,000 tax-free rule, and how to value your offer.',
    readTime: '7 min read',
  },
  {
    href: '/guides/nhs-settlement-agreements/',
    eyebrow: 'NHS & Public Sector',
    title: 'NHS Settlement Agreements & MARS Calculator 2026',
    description: 'Calculate your NHS redundancy and MARS severance payout under Agenda for Change. HM Treasury approval rules, £100k cap, pension rules, and tax-free limits.',
    readTime: '6 min read',
  },
  {
    href: '/guides/settlement-agreement-vs-tribunal-claim/',
    eyebrow: 'Legal advice',
    title: 'Settlement Agreement vs Employment Tribunal UK 2026',
    description: 'Compare a private settlement agreement vs a public employment tribunal claim. Learn about compensation caps, timelines, upfront costs, and stress factors.',
    readTime: '7 min read',
  },
  {
    href: '/guides/average-settlement-agreement-payout-uk/',
    eyebrow: 'Settlement Agreements',
    title: 'Average Settlement Agreement Payouts UK 2026',
    description: 'What is a normal UK settlement agreement payout? Learn about typical ranges, redundancy pay caps, notice pay rules, and how to value your offer.',
    readTime: '7 min read',
  },
  {
    href: '/guides/what-is-a-fair-settlement-agreement/',
    eyebrow: 'Settlement Agreements',
    title: 'What Is a Fair Settlement Agreement?',
    description: 'A fair offer goes beyond the statutory minimum. Understand the multiplier ranges, what strengthens your position, and the red flags that signal an employer is offering too little.',
    readTime: '9 min read',
  },
  {
    href: '/guides/is-my-settlement-offer-fair/',
    eyebrow: 'Settlement Agreements',
    title: 'Is My Settlement Offer Fair?',
    description: 'Compare your offer against statutory minimums and typical UK ranges. Five red flags that signal an offer is too low, and what to do about it.',
    readTime: '7 min read',
  },
  {
    href: '/guides/redundancy-pay-cap-2026/',
    eyebrow: 'Redundancy',
    title: 'Redundancy Pay Cap 2026',
    description: 'The weekly pay cap is £751 from April 2026. Learn how it affects your calculation, see worked examples, and check if your employer is paying you correctly.',
    readTime: '7 min read',
  },
  {
    href: '/guides/pilon-tax-treatment-2026/',
    eyebrow: 'Tax',
    title: 'PILON Tax Treatment UK 2026',
    description: 'Is Pay in Lieu of Notice tax-free? Learn how PILON is taxed under ITEPA 2003 Section 402D and how to check your settlement.',
    readTime: '6 min read',
  },
  {
    href: '/guides/tax-free-settlement-30000/',
    eyebrow: 'Tax',
    title: 'Tax on Settlement Agreements: The £30,000 Rule',
    description: 'Is your settlement agreement tax-free? Learn how the £30,000 exemption limit works under ITEPA 2003 s.403, what qualifies, and how the rest is taxed.',
    readTime: '7 min read',
  },
  {
    href: '/guides/settlement-agreement-acas-calculations/',
    eyebrow: 'Calculations',
    title: 'ACAS-Based Settlement Calculations',
    description: 'How the statutory framework works: the £751 weekly pay cap, the three-tier redundancy formula, PILON tax rules, and the £30,000 tax-free limit.',
    readTime: '6 min read',
  },
  {
    href: '/guides/fair-work-agency/',
    eyebrow: 'UK Employment Law',
    title: 'What Is the Fair Work Agency?',
    description: 'The Fair Work Agency is a new UK enforcement body established by the Employment Rights Bill 2024-25. Not yet operational. Learn what it will do and whether it affects your settlement.',
    readTime: '5 min read',
  },
  {
    href: '/guides/how-to-negotiate-a-settlement-agreement/',
    eyebrow: 'Negotiation',
    title: 'How to Negotiate a Settlement Agreement',
    description: 'Without Prejudice rules, negotiation strategy, counter-offer tactics, and the step-by-step process from first offer to signed agreement.',
    readTime: '8 min read',
  },
  {
    href: '/guides/employer-recommended-solicitor/',
    eyebrow: 'Legal advice',
    title: 'Do You Have to Use the Solicitor Your Employer Recommends?',
    description: 'No. You are entitled to choose your own solicitor. Here is what the law says, why it matters, and how to find someone whose interests are aligned with yours.',
    readTime: '5 min read',
  },
  {
    href: '/guides/pressured-to-sign/',
    eyebrow: 'Employee Rights',
    title: 'My employer is pressuring me to sign quickly. What are my rights?',
    description: 'The ACAS 10-day rule, identifying "improper behaviour" under Section 111A, and what to do if you are threatened with dismissal for not signing.',
    readTime: '6 min read',
  },
  {
    href: '/guides/what-happens-if-you-do-not-sign/',
    eyebrow: 'Employee Rights',
    title: 'What happens if you do not sign a settlement agreement?',
    description: 'Your options if you reject the offer, including alternative processes (redundancy or PIPs), tribunal risks, and negotiating a counter-proposal.',
    readTime: '6 min read',
  },
  {
    href: '/guides/can-an-employer-withdraw-a-settlement-agreement/',
    eyebrow: 'Offer Withdrawal',
    title: 'Can an Employer Withdraw a Settlement Offer? UK (2026)',
    description: 'Understand UK contract rules, counter-offer risks under Hyde v Wrench, ACAS 10-day deadlines, and how to safely negotiate without losing your baseline compensation.',
    readTime: '7 min read',
  },
  {
    href: '/guides/protective-award/',
    eyebrow: 'Redundancy',
    title: 'What Is a Protective Award?',
    description: 'Tribunal compensation of up to 90 days\' gross pay for collective consultation failures. Learn how the calculation works and how to claim in 2026.',
    readTime: '6 min read',
  },
  {
    href: '/guides/employment-tribunal-average-awards-uk/',
    eyebrow: 'Tribunal Statistics',
    title: 'Average Employment Tribunal Awards UK 2026: MoJ Compensation Tables',
    description: 'Official Ministry of Justice median tribunal awards (£7,564 unfair dismissal), discrimination precedents, £123,543 cap, and settlement comparison.',
    readTime: '8 min read',
  },
  {
    href: '/guides/redundancy-vs-settlement-agreement/',
    eyebrow: 'Redundancy & Exits',
    title: 'Redundancy vs Settlement Agreement UK (2026)',
    description: 'Compare statutory redundancy pay against an enhanced settlement agreement package, severance premiums, and waiving tribunal rights.',
    readTime: '8 min read',
  },
  {
    href: '/guides/acas-statutory-timeline/',
    eyebrow: 'ACAS Code 4 & Deadlines',
    title: 'ACAS Statutory Timeline & 10-Day Limitation Calculator',
    description: 'Calculate ACAS Code 4 10-calendar-day consideration windows and 3-month-less-one-day tribunal deadlines under s.111(2) ERA 1996.',
    readTime: '7 min read',
  },
  {
    href: '/guides/acas-early-conciliation-timeline/',
    eyebrow: 'Section 18A ETA 1996',
    title: 'ACAS Early Conciliation & Settlement Agreement Timeline',
    description: 'Understand how Section 18A Employment Tribunals Act 1996 pauses the 3-month tribunal limitation clock during settlement negotiations.',
    readTime: '8 min read',
  },
  {
    href: '/guides/hmrc-tax-return-declaration/',
    eyebrow: 'HMRC Self Assessment',
    title: 'How to Declare a Settlement Agreement on Your UK Tax Return',
    description: 'Box-by-box SA100 and SA102 Self Assessment declaration guide for termination payments over £30,000, PENP, and employer tax indemnities.',
    readTime: '8 min read',
  },
  {
    href: '/guides/executive-settlement-agreements/',
    eyebrow: 'Senior & Director Exits',
    title: 'Executive Settlement Agreements UK (2026)',
    description: 'Director loss of office rules under Companies Act 2006 s.217, equity vesting, post-termination restrictive covenants, and D&O run-off cover.',
    readTime: '9 min read',
  },
  {
    href: '/guides/home-insurance-legal-cover-settlement-agreement/',
    eyebrow: 'Legal Fees & Cover',
    title: 'Home Insurance Legal Expenses Cover & Settlement Agreements',
    description: 'Why home insurance legal cover excludes voluntary settlement reviews and how customary employer contributions fund independent SRA solicitor advice.',
    readTime: '7 min read',
  },
]


const guidesHubSchema = {
  '@context': 'https://schema.org',
  '@type': 'CollectionPage',
  name: 'UK Settlement Agreement Guides & Statutory Rights Hub',
  description: 'Plain-English guides on settlement agreements, negotiation, legal advice, and your rights as an employee in the UK.',
  url: 'https://settlementcheck.co.uk/guides/',
  inLanguage: 'en-GB',
  breadcrumb: {
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: 'https://settlementcheck.co.uk/',
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Guides',
        item: 'https://settlementcheck.co.uk/guides/',
      },
    ],
  },
  mainEntity: {
    '@type': 'ItemList',
    numberOfItems: GUIDES.length,
    itemListElement: GUIDES.map((g, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: g.title,
      url: `https://settlementcheck.co.uk${g.href}`,
      description: g.description,
    })),
  },
}

export default function GuidesPage() {
  const dynamicGuides = loadPublishedGuideRegistryEntries()
  const existingHrefs = new Set(GUIDES.map((g) => g.href))
  const allGuides = [
    ...dynamicGuides.filter((g) => !existingHrefs.has(g.href)),
    ...GUIDES,
  ]
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(guidesHubSchema) }}
      />
      <Nav />
      <main>
        {/* ── HERO ─────────────────────────────────────────────── */}
        <section className="py-14 md:py-[72px]" style={{ background: '#F7F4EE' }}>
          <div className="sc-container">
            <div className="max-w-[640px]">
              <span className="sc-eyebrow">Guides</span>
              <h1 className="sc-h1 mt-4">
                Understand your rights.<br />
                <em style={{ fontStyle: 'italic', color: '#D9603B' }}>Before you sign.</em>
              </h1>
              <p className="sc-lead mt-6">
                Plain-English guides written for employees. No legal jargon. No sales pitch. New guides added regularly.
              </p>
            </div>
          </div>
        </section>

        {/* ── GUIDE CARDS ──────────────────────────────────────── */}
        <section className="py-section bg-paper">
          <div className="sc-container">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-2 max-w-[900px]">
              {allGuides.map((g) => (
                <Link
                  key={g.href}
                  href={g.href}
                  className="group bg-card border border-rule rounded-xl p-7 flex flex-col gap-4 hover:border-rule-strong hover:shadow-sm transition-all duration-[160ms] no-underline"
                >
                  <div className="flex items-center justify-between">
                    <span className="sc-eyebrow">{g.eyebrow}</span>
                    <span className="text-[12px] text-muted">{g.readTime}</span>
                  </div>
                  <h2 className="font-serif text-ink font-[460] leading-snug tracking-[-0.012em]"
                    style={{ fontSize: 'clamp(18px, 2vw, 21px)' }}>
                    {g.title}
                  </h2>
                  <p className="sc-body flex-1">{g.description}</p>
                  <span className="text-[14px] font-medium text-coral group-hover:underline underline-offset-2 mt-auto">
                    Read guide →
                  </span>
                </Link>
              ))}


            </div>
          </div>
        </section>

        {/* ── CALCULATORS CALLOUT ────────────────────────────── */}
        <section className="py-12 bg-paper-2 border-y border-rule">
          <div className="sc-container">
            <div className="max-w-[700px] mb-8">
              <span className="sc-eyebrow">Calculators</span>
              <h2 className="sc-section-h2 mt-2">Free UK Settlement & Redundancy Calculators</h2>
              <p className="sc-lead mt-3">
                Calculate your statutory rights, notice pay, and tax-free allowances under 2026 UK employment law limits.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  href: '/calculator/',
                  title: 'Settlement Calculator',
                  desc: 'Estimate your overall settlement package and net take-home pay.',
                },
                {
                  href: '/redundancy-calculator/',
                  title: 'Redundancy Calculator',
                  desc: 'Calculate statutory redundancy using the £751/wk statutory cap.',
                },
                {
                  href: '/unfair-dismissal-calculator/',
                  title: 'Unfair Dismissal Calculator',
                  desc: 'Estimate basic and compensatory awards up to the £123,543 cap.',
                },
                {
                  href: '/constructive-dismissal-calculator/',
                  title: 'Constructive Dismissal',
                  desc: 'Assess your compensation position if forced to resign.',
                },
              ].map((calc) => (
                <Link
                  key={calc.href}
                  href={calc.href}
                  className="bg-card border border-rule rounded-xl p-5 flex flex-col justify-between hover:border-coral hover:shadow-sm transition-all duration-[160ms] group no-underline"
                >
                  <div>
                    <h3 className="font-serif text-[17px] font-[460] text-ink group-hover:text-coral transition-colors mb-1.5">
                      {calc.title}
                    </h3>
                    <p className="text-[13px] text-muted leading-relaxed">{calc.desc}</p>
                  </div>
                  <span className="text-[13px] font-medium text-coral mt-4 inline-flex items-center gap-1 group-hover:underline">
                    Use calculator →
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* ── CTA BANNER ───────────────────────────────────────── */}
        <section
          className="relative overflow-hidden py-16 md:py-[88px]"
          style={{ background: '#0B1F3A' }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{ background: 'radial-gradient(ellipse 36% 80% at 90% 50%, rgba(217,96,59,0.18) 0%, transparent 70%)' }}
          />
          <div className="sc-container relative">
            <div className="flex flex-col gap-8 md:flex-row md:items-center md:justify-between md:gap-10">
              <div>
                <h2 className="sc-section-h2 text-white" style={{ maxWidth: '22ch' }}>
                  Ready to find out where your offer stands?
                </h2>
                <p className="sc-lead mt-3" style={{ color: 'rgba(247,244,238,0.78)', maxWidth: '46ch' }}>
                  Free estimate in under two minutes. Standard employer fee contributions apply upon completion.
                </p>
              </div>
              <Link href="/calculator/" className="btn-accent whitespace-nowrap self-start md:self-auto">
                Check my offer →
              </Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}
