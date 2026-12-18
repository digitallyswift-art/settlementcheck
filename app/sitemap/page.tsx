import type { Metadata } from 'next'
import Link from 'next/link'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'

export const metadata: Metadata = {
  title: 'Settlement Agreement Site Directory | SettlementCheck',
  description:
    'Complete directory of UK settlement agreement calculators, legal advice guides, redundancy tools, and employee resources on SettlementCheck.co.uk.',
  alternates: { canonical: 'https://settlementcheck.co.uk/sitemap/' },
  robots: { index: true, follow: true },
  openGraph: {
    title: 'Settlement Agreement Site Directory | SettlementCheck',
    description:
      'Complete directory of UK settlement agreement calculators, legal advice guides, redundancy tools, and employee resources on SettlementCheck.co.uk.',
    url: 'https://settlementcheck.co.uk/sitemap/',
    type: 'website',
    images: [{ url: '/og-image.png', width: 1200, height: 630 }],
  },
}

interface SitemapCategory {
  title: string
  description: string
  items: {
    title: string
    href: string
    description?: string
    badge?: string
  }[]
}

const sitemapData: SitemapCategory[] = [
  {
    title: 'Core Tools & Calculators',
    description: 'Free, confidential compensation estimators tailored to UK employment law regulations.',
    items: [
      {
        title: 'All Calculators Hub',
        href: '/calculators/',
        description: 'Complete directory of free UK employment compensation calculators and statutory evaluation tools.',
        badge: 'Hub',
      },
      {
        title: 'Settlement Agreement Calculator',
        href: '/calculator/',
        description: 'Instant estimation of your settlement agreement value based on salary, service length, and statutory formula.',
        badge: 'Popular',
      },
      {
        title: 'Employment Settlement Agreement Checker',
        href: '/settlement-agreement-review/',
        description: 'Instant confidential check verifying draft clauses, tax exemptions (s.403), statutory caps, and counter-offer strategy.',
        badge: 'Free Tool',
      },
      {
        title: 'Sector Redundancy & Restructuring Hub',
        href: '/redundancy/',
        description: 'Comprehensive directory comparing NHS Agenda for Change, Civil Service CSCS, City financial services, and statutory redundancy baselines.',
        badge: 'New Hub',
      },
      {
        title: 'Redundancy Pay Calculator',
        href: '/redundancy-calculator/',
        description: 'Calculate statutory redundancy pay and enhanced settlement compensation entitlements for 2026.',
      },
      {
        title: 'Unfair Dismissal Calculator',
        href: '/unfair-dismissal-calculator/',
        description: 'Estimate compensatory and basic awards under UK Employment Rights Act 1996 guidelines.',
      },
      {
        title: 'Constructive Dismissal Calculator',
        href: '/constructive-dismissal-calculator/',
        description: 'Assess claim strength and potential payout where employer breach forced your resignation.',
      },
      {
        title: 'Settlement Agreement Tax Calculator',
        href: '/settlement-agreement-tax-calculator/',
        description: 'Calculate tax-free vs taxable breakdown, £30,000 exemption under ITEPA 2003 s.403, and employer legal fee contributions.',
        badge: 'New',
      },
      {
        title: 'Protective Award Calculator',
        href: '/protective-award-calculator/',
        description: 'Calculate your entitlement of up to 180 days gross pay for collective redundancy consultation failure under TULRCA 1992 s.189.',
        badge: 'New Tool',
      },
      {
        title: 'PIP Settlement Calculator',
        href: '/pip-settlement-calculator/',
        description: 'Value fair settlement packages during performance improvement plans based on employer process cost avoidance and s.111A discussions.',
        badge: 'New Tool',
      },
      {
        title: 'PILON & Post-Employment Notice Pay (PENP) Calculator',
        href: '/penp-calculator/',
        description: 'Statutory calculation of Post-Employment Notice Pay under ITEPA 2003 s.402D and partitioning of £30,000 tax-free termination compensation.',
        badge: 'New Tool',
      },
      {
        title: 'NHS MARS & Redundancy Calculator 2026',
        href: '/nhs-mars-calculator/',
        description: 'Calculate NHS Mutually Agreed Resignation Scheme (MARS) and Agenda for Change Section 16 redundancy payouts for 2026.',
        badge: 'New Tool',
      },
      {
        title: 'TUPE Redundancy Calculator 2026',
        href: '/tupe-redundancy-calculator/',
        description: 'Calculate TUPE redundancy pay with combined continuous service, ETO dismissal checks, and April 2026 statutory caps.',
        badge: 'New Tool',
      },
      {
        title: 'Ill-Health Dismissal Calculator 2026',
        href: '/ill-health-dismissal-calculator/',
        description: 'Estimate statutory notice pay (ERA 1996 s.87), disability & Vento band baselines, and £30,000 tax-free exits.',
        badge: 'New Tool',
      },
      {
        title: 'Executive Settlement Calculator 2026',
        href: '/executive-settlement-calculator/',
        description: 'Model packages above £30,000 with 40%/45% tax, s.408 pension savings, Class 1A NIC, and City/Canary Wharf exit clauses.',
        badge: 'New Tool',
      },
      {
        title: 'Harassment & Discrimination Calculator 2026',
        href: '/harassment-discrimination-calculator/',
        description: 'Estimate illustrative Equality Act 2010 compensation using April 2026 Vento bands (£1,300 to £62,900+) and £30,000 tax rules.',
        badge: 'New Tool',
      },
      {
        title: 'Settlement Negotiation Calculator 2026',
        href: '/negotiate-settlement-calculator/',
        description: 'Compare your employer offer against April 2026 statutory baselines, MoJ tribunal averages, and ACAS Code 4 guidance.',
        badge: 'New Tool',
      },
      {
        title: 'Statutory Rates & Compensation Caps History (2000-2026)',
        href: '/statutory-rates-history/',
        description: 'Archive of UK statutory redundancy weekly caps, unfair dismissal limits, Vento bands, and £30,000 threshold inflation analysis.',
        badge: 'Data Asset',
      },
      {
        title: 'Tribunal Backlog & Wait-Time Tracker',
        href: '/tribunal-backlog-tracker/',
        description: 'Interactive tracker of 50,000+ open UK Employment Tribunal claims, regional listing delays, and employer defence cost exposure.',
        badge: 'Data Asset',
      },
      {
        title: 'UK Employment Settlement Index 2026',
        href: '/reports/uk-settlement-index-2026/',
        description: 'Annual 2026 UK settlement agreement benchmark report analysing 8-sector severance multiples, £751 weekly cap, and HMRC PENP compliance.',
        badge: 'Report',
      },
    ],
  },
  {
    title: 'Services & Advisory',
    description: 'How we match employees with vetted SRA-regulated employment solicitors.',
    items: [
      {
        title: 'Home',
        href: '/',
        description: 'Free settlement agreement review and solicitor matching service.',
      },
      {
        title: 'How It Works',
        href: '/how-it-works/',
        description: 'Learn how employer-funded independent legal advice works in three simple steps.',
      },
      {
        title: 'Get Matched with a Solicitor',
        href: '/get-matched/',
        description: 'Connect with a specialist SRA-regulated employment solicitor within 24 hours.',
      },
      {
        title: 'For Solicitors / Law Firms',
        href: '/for-solicitors/',
        description: 'Join our independent panel of verified UK employment law specialists.',
      },
      {
        title: 'SettlementCheck for Employers',
        href: '/for-employers/',
        description: 'B2B collective redundancy budget modeler, s.111A packs, and s.203 solicitor dispatch for HR leaders.',
        badge: 'B2B Portal',
      },
    ],
  },
  {
    title: 'Legal Guides & Knowledge Hub',
    description: 'Practical, solicitor-reviewed guides on negotiating settlements, ACAS rules, and statutory rights.',
    items: [
      {
        title: 'All Legal Guides',
        href: '/guides/',
        description: 'Browse all in-depth employment law and settlement agreement articles.',
      },
      {
        title: 'ACAS Statutory Timeline & Limitation Calculator',
        href: '/guides/acas-statutory-timeline/',
        description: 'Calculate the ACAS Code 4 10-day consideration benchmark and the 6-month-less-one-day tribunal limitation date under s.111(2) ERA 1996.',
        badge: 'Interactive Tool',
      },
      {
        title: 'Home Insurance Legal Expenses Cover & Settlement Agreements',
        href: '/guides/home-insurance-legal-cover-settlement-agreement/',
        description: 'Why home insurance legal cover excludes voluntary settlement agreements and how the employer customary contribution covers independent legal advice.',
        badge: 'New Guide',
      },
      {
        title: 'Settlement Agreement Reference: UK 2026 Rules & Clauses',
        href: '/guides/settlement-agreement-reference/',
        description: 'Agreed job references, model clause wording, oral reference protections, and remedies for breach of contract.',
        badge: 'New Guide',
      },
      {
        title: 'Settlement Agreement Restrictive Covenants & Non-Competes',
        href: '/guides/settlement-agreement-restrictive-covenants/',
        description: 'Post-termination restrictions, non-compete enforceability under Tillman, and the HMRC Section 225 tax trap.',
        badge: 'New Guide',
      },
      {
        title: 'Settlement Agreement: How Much Should You Get? UK 2026 Guide',
        href: '/guides/settlement-agreement-how-much/',
        description: 'Find out how much a UK settlement agreement should be, negotiation benchmarks, statutory redundancy caps, and tax rules.',
      },
      {
        title: 'Compromise Agreement UK: What It Is, Calculation & 2026 Rules',
        href: '/guides/compromise-agreement-calculator-uk/',
        description: 'Received a compromise agreement? Calculate your payout under 2026 UK rules, statutory caps, and tax exemptions.',
      },
      {
        title: 'Protected Conversations & Without Prejudice UK',
        href: '/guides/protected-conversations-without-prejudice/',
        description: 'Understand the difference between Section 111A and Without Prejudice, improper behaviour rules, and the ACAS 10-day period.',
      },
      {
        title: 'Unfair Dismissal Settlement Agreements UK 2026',
        href: '/guides/unfair-dismissal-settlement-agreements/',
        description: 'Learn how unfair dismissal settlements work in the UK, including compensation caps, Polkey rules, and negotiation steps.',
      },
      {
        title: 'Settlement Agreement on Sick Leave: UK Rights & Pay',
        href: '/guides/settlement-agreement-sick-leave/',
        description: 'Statutory pay rights, full notice pay rules, disability protections, and tax relief when off sick.',
      },
      {
        title: 'Settlement Agreement Instead of a PIP UK',
        href: '/guides/settlement-agreement-instead-of-pip/',
        description: 'Options when offered a settlement agreement instead of a Performance Improvement Plan.',
      },
      {
        title: 'Maternity Redundancy Settlement Agreement UK (2026)',
        href: '/guides/maternity-redundancy-settlement-agreement/',
        description: '18-month protection window, Regulation 10 vacancy priority, ring-fenced SMP, and 2026 payout benchmarks.',
      },
      {
        title: 'Discrimination Settlement Agreements & Vento Bands',
        href: '/guides/discrimination-settlement-agreements/',
        description: 'Uncapped compensation under the Equality Act 2010, 2026 Vento bands, and tax exemption rules.',
      },
      {
        title: 'How to Negotiate a Settlement Agreement',
        href: '/guides/how-to-negotiate-a-settlement-agreement/',
        description: 'Strategies for negotiating higher financial payouts and favourable departure terms.',
      },
      {
        title: 'Average Settlement Agreement Payout in the UK',
        href: '/guides/average-settlement-agreement-payout-uk/',
        description: 'Realistic benchmarks, compensation brackets, and factors that increase offer size.',
      },
      {
        title: 'Constructive Dismissal Settlement Agreements',
        href: '/guides/constructive-dismissal-settlement-agreements/',
        description: 'Legal considerations when negotiating departure following fundamental employer breaches.',
      },
      {
        title: 'Tax-Free £30,000 Settlement Exemption',
        href: '/guides/tax-free-settlement-30000/',
        description: 'HMRC rules governing tax exemptions on termination payments and legal fees.',
      },
      {
        title: 'PILON (Pay in Lieu of Notice) Tax Treatment 2026',
        href: '/guides/pilon-tax-treatment-2026/',
        description: 'How notice pay, PENP calculations, and national insurance are handled on settlements.',
      },
      {
        title: 'Statutory Redundancy Pay Cap (2026 Update)',
        href: '/guides/redundancy-pay-cap-2026/',
        description: 'The latest statutory weekly pay caps and statutory maximum entitlements.',
      },
      {
        title: 'ACAS-Based Settlement Calculations',
        href: '/guides/settlement-agreement-acas-calculations/',
        description: 'Understanding early conciliation benchmarks and ACAS Code of Practice uplift.',
      },
      {
        title: 'Do I Have to Use My Employer’s Recommended Solicitor?',
        href: '/guides/employer-recommended-solicitor/',
        description: 'Why you have the legal right to choose independent legal representation.',
      },
      {
        title: 'Pressured to Sign Quickly? Your 10-Day Right',
        href: '/guides/pressured-to-sign/',
        description: 'ACAS guidance on reasonable cooling-off periods and unlawful pressure tactics.',
      },
      {
        title: 'What Happens If You Do Not Sign?',
        href: '/guides/what-happens-if-you-do-not-sign/',
        description: 'Understanding your alternatives: negotiation, disciplinary procedures, or tribunal.',
      },
      {
        title: 'Can an Employer Withdraw a Settlement Offer? (2026 Rules)',
        href: '/guides/can-an-employer-withdraw-a-settlement-agreement/',
        description: 'Common law contract rules, counter-offer risks under Hyde v Wrench, ACAS 10-day limits, and how to safely negotiate without losing your offer.',
        badge: 'New Guide',
      },
      {
        title: 'Is My Settlement Offer Fair?',
        href: '/guides/is-my-settlement-offer-fair/',
        description: 'Key questions and calculation checklist to evaluate your employer’s initial proposal.',
      },
      {
        title: 'What Is a Fair Settlement Agreement?',
        href: '/guides/what-is-a-fair-settlement-agreement/',
        description: 'Detailed analysis of non-financial clauses, reference terms, and compensation packages.',
      },
      {
        title: 'NHS Settlement Agreements & Section 203',
        href: '/guides/nhs-settlement-agreements/',
        description: 'Specific rules, Mutually Agreed Resignation Schemes (MARS), and treasury caps in the NHS.',
      },
      {
        title: 'Settlement Agreement vs Employment Tribunal',
        href: '/guides/settlement-agreement-vs-tribunal-claim/',
        description: 'Cost, speed, confidentiality, and stress comparison between settlement and litigation.',
      },
      {
        title: 'Protective Awards & Collective Consultation Failure',
        href: '/guides/protective-award/',
        description: 'How to claim up to 180 days gross pay when 20+ redundancies occur without consultation.',
      },
      {
        title: 'Average Employment Tribunal Awards UK (MoJ Tables)',
        href: '/guides/employment-tribunal-average-awards-uk/',
        description: 'Official Ministry of Justice tribunal compensation tables, £123,543 cap, and settlement comparison.',
        badge: 'New',
      },
      {
        title: 'Fair Work Agency & Workers Rights Overview',
        href: '/guides/fair-work-agency/',
      },
      {
        title: 'Executive Settlement Agreements UK (Senior Director Exits)',
        href: '/guides/executive-settlement-agreements/',
        description: 'Director loss of office rules (Companies Act s.217), equity vesting, restrictive covenants, and D&O run-off cover.',
        badge: 'New Guide',
      },
      {
        title: 'How to Declare a Settlement Agreement on Your UK Tax Return',
        href: '/guides/hmrc-tax-return-declaration/',
        description: 'Box-by-box Self Assessment SA100 and SA102 declaration guide for payments over £30,000 and employer tax indemnities.',
        badge: 'New Guide',
      },
      {
        title: 'Redundancy vs Settlement Agreement UK',
        href: '/guides/redundancy-vs-settlement-agreement/',
        description: 'Statutory redundancy pay vs settlement agreement packages, severance premiums, and waiving tribunal rights.',
        badge: 'New Guide',
      },
      {
        title: 'ACAS Early Conciliation & Settlement Agreement Timeline',
        href: '/guides/acas-early-conciliation-timeline/',
        description: 'How Section 18A ETA 1996 freezes the tribunal limitation clock during settlement negotiations.',
        badge: 'New Guide',
      },
      {
        title: 'Settlement Agreement After Raising a Grievance UK',
        href: '/guides/settlement-agreement-after-grievance/',
        description: 'Section 111A rights, victimisation protection under Equality Act 2010 s.27, and settlement calculations after a workplace grievance.',
        badge: 'New Guide',
      },
      {
        title: 'Settlement Agreement Time Limits (6-Month Tribunal Rule)',
        href: '/guides/settlement-agreement-time-limits/',
        description: 'Understand the ACAS 10-day consideration period and why settlement discussions do not pause the 6-month tribunal deadline.',
      },
      {
        title: 'How Long Does a Settlement Agreement Take? UK Timeline',
        href: '/guides/how-long-does-a-settlement-agreement-take/',
        description: 'Full UK settlement agreement timeline covering negotiation, solicitor certification, and bank payout dates.',
      },
      {
        title: 'Whistleblowing Settlement Agreements UK (Part IVA ERA 1996)',
        href: '/guides/whistleblowing-settlement-agreements/',
        description: 'Uncapped compensation, day-one rights, void gagging clauses under s.43J ERA 1996, and 2026 Vento bands.',
      },
    ],
  },
  {
    title: 'Legal, Compliance & Machine Sitemaps',
    description: 'Regulatory disclosures, terms of service, and search engine directives.',
    items: [
      {
        title: 'Regulatory Framework',
        href: '/regulatory-framework/',
        description: 'SRA Rule 5.1 disclosure, FSMA 2000 non-claims-management declaration, and LASPO 2012 compliance.',
        badge: 'Regulatory',
      },
      {
        title: 'Privacy Policy',
        href: '/privacy/',
        description: 'UK GDPR data compliance, collection standards, and data retention policies.',
      },
      {
        title: 'Terms of Use',
        href: '/terms/',
        description: 'Conditions of use for SettlementCheck.co.uk and our introduction platform.',
      },
      {
        title: 'Legal Disclaimer',
        href: '/disclaimer/',
        description: 'Important details on our introduction status and non-solicitor regulatory distinction.',
      },
      {
        title: 'Raw XML Sitemap (For Search Engines)',
        href: '/sitemap.xml',
        description: 'Machine-readable schema index for Googlebot, Bingbot, and search crawlers.',
        badge: 'XML',
      },
    ],
  },
]

export default function SitemapPage() {
  return (
    <>
      <Nav />
      <main className="bg-paper min-h-screen">
        {/* Header / Hero */}
        <section className="pt-16 pb-12 border-b border-rule bg-white">
          <div className="max-w-5xl mx-auto px-4 sm:px-6">
            <div className="flex items-center gap-2 text-xs font-medium text-ink/60 uppercase tracking-wider mb-3">
              <Link href="/" className="hover:text-coral transition-colors">Home</Link>
              <span>/</span>
              <span className="text-ink">Sitemap</span>
            </div>
            <h1 className="sc-h1 mb-4">Website Sitemap &amp; Directory</h1>
            <p className="sc-lead max-w-3xl">
              An overview of all calculators, compensation tools, statutory rights guides, and legal resources available on SettlementCheck.co.uk.
            </p>
          </div>
        </section>

        {/* Directory Content */}
        <section className="py-16">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-16">
            {sitemapData.map((category) => (
              <div key={category.title} className="space-y-6">
                <div className="border-b border-rule pb-3">
                  <h2 className="text-2xl font-serif font-semibold text-ink tracking-tight">{category.title}</h2>
                  <p className="text-body text-ink/70 mt-1">{category.description}</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {category.items.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="group bg-white rounded-xl border border-rule p-5 hover:border-coral/50 hover:shadow-sm transition-all duration-200 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <h3 className="text-[16px] font-semibold text-ink group-hover:text-coral transition-colors">
                            {item.title}
                          </h3>
                          {item.badge && (
                            <span className="text-[11px] font-medium bg-coral/10 text-coral px-2 py-0.5 rounded-full whitespace-nowrap">
                              {item.badge}
                            </span>
                          )}
                        </div>
                        {item.description && (
                          <p className="text-[13px] text-ink/70 leading-relaxed">
                            {item.description}
                          </p>
                        )}
                      </div>
                      <div className="mt-3 text-[12px] font-medium text-coral flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <span>Visit page</span>
                        <span>&rarr;</span>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Bottom CTA Banner */}
        <section className="bg-ink text-white py-14 border-t border-rule">
          <div className="max-w-3xl mx-auto px-4 text-center">
            <h2 className="text-2xl font-serif font-medium mb-3">Received a Settlement Agreement?</h2>
            <p className="text-white/70 text-body mb-6 max-w-xl mx-auto">
              Check your offer in under 60 seconds with our free statutory calculator and get matched with an independent SRA-regulated solicitor. Standard employer fee contributions apply upon completion.
            </p>
            <Link href="/calculator/" className="btn-accent inline-block">
              Calculate my estimate →
            </Link>
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}
