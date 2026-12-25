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
  title: "Average Unfair Dismissal Payout UK",
  description: "Calculate average payout for unfair dismissal under April 2026 UK rates. Review the £751 weekly cap, compensatory award limits, and tax rules.",
  alternates: {
    canonical: "https://settlementcheck.co.uk/guides/average-payout-for-unfair-dismissal/",
  },
  openGraph: {
    title: "Average Unfair Dismissal Payout UK",
    description: "Calculate average payout for unfair dismissal under April 2026 UK rates. Review the £751 weekly cap, compensatory award limits, and tax rules.",
    url: "https://settlementcheck.co.uk/guides/average-payout-for-unfair-dismissal/",
    type: 'article',
    locale: 'en_GB',
    images: [{ url: '/og-image.png', width: 1200, height: 630 }],
  },
  twitter: {
    card: 'summary_large_image',
    title: "Average Unfair Dismissal Payout UK",
    description: "Calculate average payout for unfair dismissal under April 2026 UK rates. Review the £751 weekly cap, compensatory award limits, and tax rules.",
  },
}

const KEY_TAKEAWAYS: string[] = [
  "Statutory compensation consists of a formulaic Basic Award (up to £22,530) and a Compensatory Award for actual financial loss. In Great Britain, its £123,543 cap applies only to dismissals taking effect before 1 January 2027. Later dismissals have no cap.",
  "Employers commonly offer settlement packages equivalent to 2 to 6 months of gross salary plus notice to avoid tribunal proceedings.",
  "Post-Employment Notice Pay (PENP) is strictly taxable as earnings, but ex-gratia compensation qualifies for the £30,000 tax-free exemption under Section 403 ITEPA 2003.",
  "In Great Britain, you have 6 months less 1 day to start ACAS Early Conciliation if your employment ended on or after 1 October 2026 (3 months less 1 day if it ended earlier)."
]

const SECTIONS: Array<{
  id: string
  heading: string
  paragraphs: string[]
  bullets?: string[]
  calloutTitle?: string
  calloutBody?: string
}> = [
  {
    "id": "understanding-unfair-dismissal-awards",
    "heading": "How Unfair Dismissal Compensation Is Calculated in 2026",
    "paragraphs": [
      "When an Employment Tribunal finds an employee has been unfairly dismissed under Section 98 of the Employment Rights Act 1996, it calculates financial remedy across two distinct heads: the Basic Award and the Compensatory Award. Knowing these exact mechanics allows you to evaluate any settlement offer against your genuine legal baseline.",
      "The Basic Award mirrors statutory redundancy pay. It is calculated using your age, continuous years of service (capped at 20 years), and gross weekly pay. From 6 April 2026, the statutory weekly pay cap in Great Britain is £751 (and £783 in Northern Ireland). Employees receive 0.5 weeks' pay per year worked under age 22, 1 week per year worked between ages 22 and 40, and 1.5 weeks' pay per year worked aged 41 and over, resulting in an absolute maximum Basic Award of £22,530.",
      "The Compensatory Award covers net financial loss directly resulting from the dismissal, including lost wages, pension loss, and company benefits. In Great Britain, Section 124 of the Employment Rights Act 1996 caps this award at the lower of 52 weeks' gross pay or £123,543 for dismissals taking effect before 1 January 2027. The Employment Rights Act 2025 removes that cap for dismissals taking effect on or after that date. You can model these scenarios using our [settlement agreement calculator](/calculator/) to verify whether an employer's proposal reflects your realistic tribunal valuation."
    ],
    "bullets": [
      "Basic Award formula: Age multiplier × service years (up to 20) × gross weekly pay (capped at £751).",
      "Compensatory Award limit (Great Britain): the lower of 52 weeks' gross pay or £123,543 before 1 January 2027, and no cap from that date.",
      "Duty to mitigate: Claimants must demonstrate active steps to secure replacement employment to recover full compensatory damages."
    ]
  },
  {
    "id": "settlement-versus-tribunal-averages",
    "heading": "Tribunal Averages vs Private Settlement Amounts",
    "paragraphs": [
      "Official Ministry of Justice tribunal statistics often show median unfair dismissal compensation awards hovering between £7,000 and £14,000. However, these figures are heavily skewed downward because many claimants find new employment quickly, reducing their ongoing loss of earnings under the statutory duty to mitigate.",
      "Private settlement agreements frequently result in higher real payouts. Employers face legal defence costs ranging from £10,000 to £35,000 plus substantial internal management distraction. Consequently, sensible employers offer ex-gratia packages typically ranging from 2 to 6 months of gross salary, alongside paid notice, to secure a binding waiver of claims under Section 203 of the Employment Rights Act 1996.",
      "When workplace disputes involve whistleblowing or unlawful discrimination under the Equality Act 2010, no statutory compensation cap applies, whether dismissal takes effect before or after 1 January 2027. In those circumstances, settlements can also account for injury to feelings under the Ninth Addendum Vento bands, which span from £1,300 for isolated incidents up to £62,900 or more in the most severe cases."
    ],
    "calloutTitle": "April 2026 Worked Settlement Example",
    "calloutBody": "An employee aged 44 with 6 years of service earning £60,000 per year (£1,153.85 weekly) faces unfair dismissal. Basic Award: (3 years × 1.5 weeks) + (3 years × 1 week) = 7.5 weeks × £751 cap = £5,632.50. Estimated compensatory loss over 4 months: £15,000 net pay plus £2,000 pension loss = £17,000. Benchmark baseline: £22,632.50. A standard commercial settlement offer would sit around £25,000 to £32,000 ex-gratia plus 3 months' contractual notice."
  },
  {
    "id": "tax-rules-penp-and-exemption",
    "heading": "Tax Treatment: The £30,000 Exemption and PENP Rules",
    "paragraphs": [
      "How a termination package is structured determines your actual take-home recovery. Under Section 403 of the Income Tax (Earnings and Pensions) Act 2003 (ITEPA 2003), genuine compensation payments for loss of office qualify for an exemption from income tax and National Insurance contributions on the first £30,000. Any balance above £30,000 is taxed at your marginal income tax rate, and the employer must pay 15.0% Class 1A Employer National Insurance on the excess.",
      "Payments representing contractual earnings cannot be disguised as tax-free ex-gratia sums. Statutory rules on Post-Employment Notice Pay (PENP) under Section 402D of ITEPA 2003 require basic salary for any unworked portion of notice to be carved out and taxed fully as earnings.",
      "Accrued untaken statutory holiday pay and earned contract bonuses are likewise subjected to standard PAYE deductions. To ensure your agreement does not fall foul of HMRC audits, consult our guide to [tax-free settlement agreements](/guides/tax-free-settlement-30000/) before approving draft tax indemnity wording."
    ],
    "bullets": [
      "Contractual notice and PENP: Subject to standard PAYE tax and employee/employer National Insurance.",
      "Accrued statutory holiday: Fully taxable as employment income.",
      "Ex-gratia termination settlement: Zero tax or National Insurance on the first £30,000.",
      "Excess over £30,000: Subject to marginal income tax rates and 15.0% Class 1A Employer NIC."
    ]
  },
  {
    "id": "negotiating-maximum-settlement-value",
    "heading": "Key Levers to Increase Your Unfair Dismissal Payout",
    "paragraphs": [
      "Accepting the initial figure proposed by HR or an external legal team rarely yields the best financial outcome. Employers expect a counter-proposal when initiating discussions under Section 111A of the Employment Rights Act 1996.",
      "Focus negotiations on objective, verifiable factors: your notice period entitlement under Section 86 of the Employment Rights Act 1996, accrued pension entitlements, outstanding commission, and the realistic timeline required to secure comparable work in your sector. Review our playbook on [how to negotiate a settlement agreement](/guides/how-to-negotiate-a-settlement-agreement/) for structured strategies on handling off-the-record meetings.",
      "Non-financial terms also carry significant commercial value. Ensure the agreement includes an agreed, objective employment reference that cannot be altered, a comprehensive mutual non-disparagement clause, and the retention of company work tools or professional training allowances."
    ]
  },
  {
    "id": "statutory-requirements-and-legal-fees",
    "heading": "Legal Advice Mandate and Strict Tribunal Deadlines",
    "paragraphs": [
      "For a settlement agreement to be legally binding, Section 203(3) of the Employment Rights Act 1996 requires the employee to obtain advice from an independent relevant adviser, typically an SRA-regulated solicitor. The legal adviser must confirm the terms and their effect on your ability to pursue employment claims.",
      "Employers almost invariably provide a direct financial contribution towards your legal fees, customarily between £350 and £500 plus VAT for standard sign-offs, and £750 to £1,500 plus VAT where substantive negotiation is required. This fee is paid directly to your chosen solicitor upon execution of the agreement. You can arrange representation through our [independent solicitor settlement agreement review](/settlement-agreement-review/) service.",
      "Never allow protracted negotiations to distract you from the strict statutory deadline for legal action. In Great Britain, Section 111 of the Employment Rights Act 1996 gives you 6 months less 1 day from your effective date of termination, where that date is on or after 1 October 2026 (3 months less 1 day if it was earlier). You must lodge an Early Conciliation notification with ACAS within that time. Missing this cut-off permanently extinguishes your unfair dismissal claim, eliminating your primary negotiating position."
    ]
  }
]

const FAQS: Array<{ q: string; a: string }> = [
  {
    "q": "What is the average payout for unfair dismissal in the UK?",
    "a": "Tribunal awards for ordinary unfair dismissal typically average between £12,000 and £18,000 due to earnings mitigation. However, negotiated settlement agreements often range between 2 to 6 months of gross pay plus contractual notice, allowing both parties to avoid the costs of a public hearing."
  },
  {
    "q": "What is the maximum compensation I can receive for unfair dismissal in 2026?",
    "a": "From 6 April 2026, the maximum Basic Award is £22,530 (£751 per week for up to 20 years with age multipliers). In Great Britain, the Compensatory Award is capped at the lower of 52 weeks' gross pay or £123,543 for dismissals taking effect before 1 January 2027, with no cap from that date. Claims involving unlawful discrimination or whistleblowing have no statutory cap."
  },
  {
    "q": "Is an unfair dismissal settlement payout subject to tax?",
    "a": "Yes in part. Under Section 403 of ITEPA 2003, the first £30,000 of genuine ex-gratia compensation is tax-free. However, contractual notice, Post-Employment Notice Pay (PENP), accrued holiday, and bonus payments are fully liable for income tax and National Insurance."
  },
  {
    "q": "Do I have to pay for my own solicitor to review the settlement offer?",
    "a": "No in most cases. Employers typically contribute between £350 and £500 plus VAT (or higher for complex disputes) directly to your independent solicitor upon completion, ensuring compliance with Section 203(3) of the Employment Rights Act 1996 without out-of-pocket costs to you."
  },
  {
    "q": "How long do I have to decide on a settlement agreement offer?",
    "a": "The ACAS Code of Practice recommends that employers provide a minimum of 10 calendar days for employees to consider the formal written terms and obtain independent legal advice, unless a shorter period is mutually agreed."
  },
  {
    "q": "What is the deadline for filing an unfair dismissal claim if talks collapse?",
    "a": "In Great Britain, you must contact ACAS to start Early Conciliation within 6 months less 1 day from your effective date of termination, where that date is on or after 1 October 2026 (3 months less 1 day if it was earlier). Entering ACAS conciliation pauses the limitation clock, but failing to register within this window extinguishes your claim."
  }
]

const RELATED_ITEMS = [
  {
    "href": "/calculator/",
    "title": "settlement agreement calculator",
    "description": "Allows employees to benchmark unfair dismissal awards against April 2026 statutory limits.",
    "tag": "Calculator"
  },
  {
    "href": "/guides/tax-free-settlement-30000/",
    "title": "tax-free settlement agreements",
    "description": "Explains how Section 403 ITEPA 2003 and PENP rules apply to severance payouts.",
    "tag": "UK Guide"
  },
  {
    "href": "/guides/how-to-negotiate-a-settlement-agreement/",
    "title": "how to negotiate a settlement agreement",
    "description": "Provides practical negotiation tactics to maximise ex-gratia compensation.",
    "tag": "UK Guide"
  },
  {
    "href": "/settlement-agreement-review/",
    "title": "independent solicitor settlement agreement review",
    "description": "Assists employees in obtaining the mandatory legal advice under Section 203(3) ERA 1996.",
    "tag": "UK Guide"
  }
]

const STATUTORY_CITATIONS: Array<{ label: string; url: string }> = [
  {
    "label": "Employment Rights Act 1996, Section 98",
    "url": "https://www.legislation.gov.uk/ukpga/1996/18/section/98"
  },
  {
    "label": "Employment Rights Act 1996, Section 124",
    "url": "https://www.legislation.gov.uk/ukpga/1996/18/section/124"
  },
  {
    "label": "Employment Rights Act 1996, Section 203",
    "url": "https://www.legislation.gov.uk/ukpga/1996/18/section/203"
  },
  {
    "label": "Income Tax (Earnings and Pensions) Act 2003, Section 403",
    "url": "https://www.legislation.gov.uk/ukpga/2003/1/section/403"
  },
  {
    "label": "Income Tax (Earnings and Pensions) Act 2003, Section 402D",
    "url": "https://www.legislation.gov.uk/ukpga/2003/1/section/402D"
  }
]

const faqSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQS.map(({ q, a }) => ({
    '@type': 'Question',
    name: q,
    acceptedAnswer: {
      '@type': 'Answer',
      text: a.replace(/\[([^\]]+)\]\(\/[a-z0-9\-\/]+\/?\)/gi, '$1'),
    },
  })),
}

const articleSchema = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: "Average Payout For Unfair Dismissal: UK Employee Rights & 2026 Rules",
  url: "https://settlementcheck.co.uk/guides/average-payout-for-unfair-dismissal/",
  image: ['https://settlementcheck.co.uk/og-image.png'],
  datePublished: "2026-12-15",
  dateModified: "2026-12-25",
  author: {
    '@type': 'Organization',
    name: 'SettlementCheck',
    url: 'https://settlementcheck.co.uk',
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
    '@id': "https://settlementcheck.co.uk/guides/average-payout-for-unfair-dismissal/",
  },
}

function labelFromInternalPath(href: string): string {
  const clean = href.replace(/^\/+|\/+$/g, '')
  if (!clean) return 'SettlementCheck'
  if (clean === 'calculator') return 'settlement agreement calculator'
  if (clean === 'calculators') return 'UK settlement calculators'
  const slug = clean.split('/').pop() || clean
  const words = slug.replace(/-/g, ' ')
  return clean.startsWith('guides/') ? words + ' guide' : words
}

function renderProseWithLinks(text: string) {
  const tokenRegex = /\[([^\]]+)\]\((\/[a-z0-9\-/]+\/?)\)|(?<![a-zA-Z0-9])(\/(?:guides\/[a-z0-9-]+|calculators?|[a-z0-9-]+-calculator|settlement-agreement-review|redundancy|how-it-works)\/)/g
  const parts: Array<string | { label: string; href: string }> = []
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index))
    }
    if (match[1] && match[2]) {
      const href = match[2].endsWith('/') ? match[2] : match[2] + '/'
      parts.push({ label: match[1], href })
    } else if (match[3]) {
      const href = match[3].endsWith('/') ? match[3] : match[3] + '/'
      parts.push({ label: labelFromInternalPath(href), href })
    }
    lastIndex = tokenRegex.lastIndex
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex))
  }

  return parts.map((part, idx) =>
    typeof part === 'string' ? (
      part
    ) : (
      <Link
        key={idx}
        href={part.href}
        className="text-coral hover:underline underline-offset-2 font-medium"
      >
        {part.label}
      </Link>
    )
  )
}

export default function AveragePayoutForUnfairDismissalGuidePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(faqSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(articleSchema) }}
      />
      <Nav />
      <main>
        {/* HERO SECTION */}
        <section className="bg-paper pt-14 pb-12 border-b border-rule">
          <div className="max-w-2xl mx-auto px-5">
            <div className="flex items-center gap-2 mb-6">
              <Link
                href="/guides/"
                className="text-xs font-medium text-muted hover:text-ink transition-colors tracking-wide uppercase"
              >
                Guides
              </Link>
              <span className="text-muted text-xs">/</span>
              <span className="text-xs text-ink truncate">{"Average Payout"}</span>
            </div>
            <p className="sc-eyebrow mb-4" style={{ letterSpacing: '0.10em' }}>
              {"UK Employment Law · 2026 Rules"}
            </p>
            <h1 className="sc-h1 mb-4">{"Average Payout For Unfair Dismissal: UK Employee Rights & 2026 Rules"}</h1>
            <p className="sc-lead mb-6">{renderProseWithLinks("Under the Employment Rights Act 1996 and April 2026 statutory rates, the average tribunal award for ordinary unfair dismissal sits between £12,000 and £18,000, although payouts via settlement agreements are often higher to reflect avoided legal risk. Statutory awards combine a basic award capped at £22,530 (£751 per week) and a compensatory award. In Great Britain, the compensatory award is capped at the lower of 52 weeks' gross pay or £123,543 for dismissals before 1 January 2027, with no cap from that date. Genuine compensation for loss of employment qualifies for the first £30,000 tax-free exemption under Section 403 of ITEPA 2003.")}</p>
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
              <span>7 min read</span>
              <span>·</span>
              <span>April 2026 UK Statutory Rates</span>
              <span>·</span>
              <span>Updated 2026-12-25</span>
            </div>
          </div>
        </section>

        {/* BODY CONTENT */}
        <article className="bg-white py-12">
          <div className="max-w-2xl mx-auto px-5 space-y-10">
            {/* Key Takeaways Box */}
            <div className="rounded-xl bg-paper border border-rule p-6 space-y-3">
              <h2 className="font-serif text-lg font-medium text-ink">Key UK Legal Takeaways</h2>
              <ul className="space-y-2.5 text-[15px] text-ink/90 leading-relaxed list-disc pl-5">
                {KEY_TAKEAWAYS.map((point, idx) => (
                  <li key={idx}>{renderProseWithLinks(point)}</li>
                ))}
              </ul>
            </div>

            {/* Structured Guide Sections */}
            {SECTIONS.map((section) => (
              <section key={section.id} id={section.id} className="space-y-4">
                <h2 className="sc-section-h2">{section.heading}</h2>
                {section.paragraphs.map((para, pIdx) => (
                  <p key={pIdx} className="sc-body leading-relaxed">
                    {renderProseWithLinks(para)}
                  </p>
                ))}
                {section.bullets && section.bullets.length > 0 && (
                  <ul className="space-y-2 text-[15px] text-ink/90 leading-relaxed list-disc pl-5">
                    {section.bullets.map((bullet, bIdx) => (
                      <li key={bIdx}>{renderProseWithLinks(bullet)}</li>
                    ))}
                  </ul>
                )}
                {section.calloutTitle && section.calloutBody && (
                  <div className="rounded-xl bg-paper border-l-4 border-coral p-5 space-y-1.5">
                    <p className="font-serif text-[16px] font-medium text-ink">
                      {section.calloutTitle}
                    </p>
                    <p className="text-[14px] text-muted leading-relaxed">
                      {renderProseWithLinks(section.calloutBody)}
                    </p>
                  </div>
                )}
              </section>
            ))}

            {/* Embedded Statutory Calculator */}
            <div className="pt-2">
              <EmbeddedCalculatorCard
                badge={"2026 Statutory Benchmark"}
                title={"Check your settlement offer against April 2026 UK caps"}
                subtitle={"Compare your employer's offer against the £751/week statutory cap, notice pay rules, and the £30,000 tax-free threshold."}
                disputeType={"unfair_dismissal"}
                ctaText={"Run full settlement calculation →"}
              />
            </div>

            {/* FAQ Section */}
            <section id="faqs" className="space-y-4 pt-4">
              <h2 className="sc-section-h2">Frequently Asked Questions</h2>
              <FaqAccordion faqs={FAQS} />
            </section>

            {/* Statutory Citations */}
            {STATUTORY_CITATIONS.length > 0 && (
              <section className="rounded-xl bg-paper border border-rule p-5 space-y-2.5">
                <h3 className="font-serif text-[16px] font-medium text-ink">
                  UK Statutory &amp; Official Sources
                </h3>
                <ul className="space-y-1.5 text-[13px] text-muted">
                  {STATUTORY_CITATIONS.map((cite, idx) => (
                    <li key={idx}>
                      <a
                        href={cite.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-ink hover:text-coral underline underline-offset-2"
                      >
                        {cite.label}
                      </a>
                    </li>
                  ))}
                </ul>
                <p className="text-[12px] text-muted pt-1 leading-relaxed">
                  General UK employment information only, not regulated legal advice. Under Section
                  203(3) Employment Rights Act 1996, a settlement agreement is only binding once
                  reviewed and certified by an independent relevant adviser.
                </p>
              </section>
            )}

            {/* Related Guides & Calculators */}
            <RelatedArticles items={RELATED_ITEMS} />
          </div>
        </article>
      </main>
      <Footer />
    </>
  )
}
