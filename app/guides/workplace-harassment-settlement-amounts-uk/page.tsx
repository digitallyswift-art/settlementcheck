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
  title: "Harassment Settlement Guide",
  description: "Discover typical UK workplace harassment settlement amounts under the Equality Act 2010. Learn Vento bands, tax rules, and how to negotiate your exit.",
  alternates: {
    canonical: "https://settlementcheck.co.uk/guides/workplace-harassment-settlement-amounts-uk/",
  },
  openGraph: {
    title: "Harassment Settlement Guide",
    description: "Discover typical UK workplace harassment settlement amounts under the Equality Act 2010. Learn Vento bands, tax rules, and how to negotiate your exit.",
    url: "https://settlementcheck.co.uk/guides/workplace-harassment-settlement-amounts-uk/",
    type: 'article',
    locale: 'en_GB',
    images: [{ url: '/og-image.png', width: 1200, height: 630 }],
  },
  twitter: {
    card: 'summary_large_image',
    title: "Harassment Settlement Guide",
    description: "Discover typical UK workplace harassment settlement amounts under the Equality Act 2010. Learn Vento bands, tax rules, and how to negotiate your exit.",
  },
}

const KEY_TAKEAWAYS: string[] = [
  "Injury to feelings compensation is structured around the April 2026 Vento bands, spanning from £1,300 to over £62,900.",
  "Claims brought under the Equality Act 2010 carry no statutory compensation cap for financial losses at an employment tribunal.",
  "Genuine termination payments and injury compensation remain tax-free up to £30,000 under Section 403 of ITEPA 2003.",
  "You must receive advice from a relevant independent adviser, such as a solicitor, for a settlement agreement to be legally binding."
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
    "id": "how-harassment-settlement-amounts-are-calculated",
    "heading": "How Workplace Harassment Settlement Amounts Are Calculated",
    "paragraphs": [
      "Calculating a fair settlement amount for workplace harassment requires assessing both injury to feelings and any direct financial losses. Under the Equality Act 2010, harassment related to a protected characteristic such as sex, race, disability, or age is unlawful. Employment tribunals assess injury to feelings using the Vento bands, which are regularly updated for inflation.",
      "For cases arising in 2026, the updated Ninth Addendum Vento bands apply. The lower band covers minor or isolated incidents, the middle band covers more serious conduct that does not merit an upper bracket award, and the upper band handles the most severe, persistent campaigns of harassment. To evaluate your wider financial entitlements alongside these figures, you can estimate your package with our [settlement agreement calculator](/calculator/).",
      "When formalising your exit terms, checking how different elements are categorised is vital. Guidance on compensation thresholds is explored further in our [discrimination settlement agreements guide](/guides/discrimination-settlement-agreements/), which breaks down statutory protections in greater detail."
    ],
    "bullets": [
      "Lower Vento band (£1,300 to £12,600) for less serious or isolated incidents.",
      "Middle Vento band (£12,600 to £37,700) for serious cases below the maximum bracket.",
      "Upper Vento band (£37,700 to £62,900) for the most serious cases, with exceptional awards exceeding £62,900."
    ],
    "calloutTitle": "Statutory Vento Guidance",
    "calloutBody": "Vento bands apply exclusively to injury to feelings and are awarded separately from financial losses like lost earnings."
  },
  {
    "id": "financial-losses-and-aggravated-damages",
    "heading": "Financial Losses and Aggravated Damages",
    "paragraphs": [
      "Beyond injury to feelings, your settlement figure should account for past and future financial losses. If the harassment forced you to resign or led to your dismissal, you can claim for lost wages, pension contributions, and job-hunting expenses until you secure comparable employment.",
      "In cases where the employer acted in a particularly high-handed, malicious, or insulting manner, tribunals may award aggravated damages. Raising a formal grievance before discussing an exit package often strengthens your bargaining position by establishing a clear paper trail of employer liability, a process detailed in our [settlement agreement after a grievance guide](/guides/settlement-agreement-after-grievance/)."
    ],
    "bullets": [
      "Claim past loss of earnings from the date of termination to the settlement date.",
      "Project future loss of earnings based on the time required to find a new role.",
      "Factor in potential aggravated damages for egregious employer conduct."
    ],
    "calloutTitle": "Building Your Claim",
    "calloutBody": "Document every incident of harassment with dates, times, witnesses, and copies of any formal complaints submitted."
  },
  {
    "id": "tax-treatment-of-harassment-settlements",
    "heading": "Tax Treatment of Harassment Settlements Under Section 403",
    "paragraphs": [
      "The tax treatment of your settlement package is governed by Section 403 of ITEPA 2003. Genuine compensation for injury to feelings and non-contractual termination losses can benefit from the £30,000 tax-free exemption. Any amount exceeding this threshold is subject to Income Tax.",
      "Contractual notice pay, accrued holiday pay, and payments in lieu of notice remain fully taxable as earnings regardless of the £30,000 limit. Your independent solicitor will structure the settlement breakdown in the agreement to ensure correct tax compliance, alongside your overall exit estimate from our [settlement agreement calculator](/calculator/)."
    ],
    "bullets": [
      "First £30,000 of qualifying compensation is tax-free under s.403 ITEPA 2003.",
      "Notice pay and PILON are subject to standard income tax and national insurance deductions.",
      "Proper drafting by your solicitor prevents unexpected tax liabilities from HMRC."
    ],
    "calloutTitle": "Tax Exemption Limit",
    "calloutBody": "The £30,000 threshold covers all non-contractual termination payments combined, including any statutory redundancy pay."
  },
  {
    "id": "independent-legal-advice-and-employer-fees",
    "heading": "Independent Legal Advice and Employer Fee Contributions",
    "paragraphs": [
      "A workplace harassment settlement agreement is only legally binding if you receive independent legal advice from a relevant qualified adviser, such as an SRA-regulated solicitor, pursuant to Section 203 of the Employment Rights Act 1996.",
      "Employers customarily contribute towards your legal fees, with standard contributions typically ranging from £350 to £500 plus VAT. While there is no strict statutory duty forcing employers to pay legal costs, this practice is nearly universal to ensure the agreement is valid. You can learn more about managing your exit terms in our [discrimination settlement agreements guide](/guides/discrimination-settlement-agreements/)."
    ],
    "bullets": [
      "Independent advice, usually from a solicitor, covers the terms and the claims you waive.",
      "Employer fee contributions usually cover standard review and negotiation time.",
      "Confidentiality clauses must be carefully reviewed to ensure they do not breach public interest disclosures."
    ],
    "calloutTitle": "Section 203 ERA 1996",
    "calloutBody": "Without a signed adviser certificate attached to the agreement, your waiver of employment tribunal claims has no legal effect."
  }
]

const FAQS: Array<{ q: string; a: string }> = [
  {
    "q": "Will my employer refuse to pay out if the harassment was carried out by a colleague rather than management?",
    "a": "No. Under the Equality Act 2010, employers are strictly vicariously liable for discriminatory acts and harassment committed by employees in the course of employment, unless the employer can prove they took all reasonable steps to prevent the conduct."
  },
  {
    "q": "Can my employer withdraw the settlement offer if I raise concerns about the amount being too low?",
    "a": "Yes, settlement offers are generally voluntary negotiations and can be withdrawn before acceptance. However, withdrawing an offer abruptly after an employee raises legitimate discrimination concerns can sometimes be used as evidence of retaliatory behaviour in subsequent tribunal proceedings."
  },
  {
    "q": "Will signing a settlement agreement stop me from reporting criminal harassment to the police?",
    "a": "No. A settlement agreement cannot restrict your statutory right to report criminal offences to the police or cooperate with criminal investigations. Standard non-disclosure clauses in settlement agreements must explicitly carve out reporting to law enforcement."
  },
  {
    "q": "What happens if my employer's fee contribution does not cover my solicitor's total bill?",
    "a": "If negotiations become complex or require extensive correspondence, your solicitor's fees may exceed the standard employer contribution of £350 to £500 plus VAT. You will need to agree with your solicitor in advance whether you will pay any shortfall out of your own pocket."
  },
  {
    "q": "How long do I have to sign a workplace harassment settlement agreement?",
    "a": "There is no fixed statutory deadline to sign, but your employer can set a deadline. The Acas Code says a minimum of 10 calendar days should generally be allowed, unless the parties agree otherwise. Without independent advice, the agreement cannot waive your statutory employment claims."
  },
  {
    "q": "Can I bring a harassment claim after signing a settlement agreement?",
    "a": "No. Once a settlement agreement is validly signed and you have had advice from a relevant independent adviser, such as a solicitor, it acts as a full and final waiver of all specified claims listed in the agreement, preventing you from pursuing a tribunal claim later."
  },
  {
    "q": "What if I feel pressured to sign the agreement quickly?",
    "a": "You should not feel pressured to sign a settlement agreement without fully understanding its terms. Seek independent legal advice to ensure the agreement is fair and that you are not waiving important rights without adequate compensation."
  },
  {
    "q": "Can I negotiate the terms of the settlement agreement?",
    "a": "Yes, you can negotiate the terms of a settlement agreement. It is advisable to discuss any concerns or desired changes with your solicitor, who can negotiate on your behalf to achieve a more favourable outcome."
  }
]

const RELATED_ITEMS = [
  {
    "href": "/calculator/",
    "title": "Settlement Calculator",
    "description": "Allows the user to calculate their potential settlement payout and financial loss baseline instantly.",
    "tag": "Calculator"
  },
  {
    "href": "/guides/discrimination-settlement-agreements/",
    "title": "Discrimination Settlement Guide",
    "description": "Provides detailed insight into Equality Act claims and Vento band calculations.",
    "tag": "UK Guide"
  },
  {
    "href": "/guides/settlement-agreement-after-grievance/",
    "title": "Settlement After a Grievance",
    "description": "Explains how raising an internal grievance about harassment affects exit negotiations.",
    "tag": "UK Guide"
  }
]

const STATUTORY_CITATIONS: Array<{ label: string; url: string }> = [
  {
    "label": "Equality Act 2010",
    "url": "https://www.legislation.gov.uk/ukpga/2010/15/contents"
  },
  {
    "label": "Employment Rights Act 1996, Section 203",
    "url": "https://www.legislation.gov.uk/ukpga/1996/18/section/203"
  },
  {
    "label": "Income Tax (Earnings and Pensions) Act 2003, Section 403",
    "url": "https://www.legislation.gov.uk/ukpga/2003/1/section/403"
  }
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
  headline: "Workplace Harassment Settlement Amounts UK: What Is a Fair Payout?",
  url: "https://settlementcheck.co.uk/guides/workplace-harassment-settlement-amounts-uk/",
  image: ['https://settlementcheck.co.uk/og-image.png'],
  datePublished: "2026-12-13",
  dateModified: "2026-12-13",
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
    '@id': "https://settlementcheck.co.uk/guides/workplace-harassment-settlement-amounts-uk/",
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

export default function WorkplaceHarassmentSettlementAmountsUkGuidePage() {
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
              <span className="text-xs text-ink truncate">Harassment Settlement Guide</span>
            </div>
            <p className="sc-eyebrow mb-4" style={{ letterSpacing: '0.10em' }}>
              WORKPLACE HARASSMENT SETTLEMENTS UK
            </p>
            <h1 className="sc-h1 mb-4">Workplace Harassment Settlement Amounts UK: What Is a Fair Payout?</h1>
            <p className="sc-lead mb-6">Typical UK workplace harassment settlement amounts are determined under the Equality Act 2010, with injury to feelings assessed using Vento bands. Tax rules under s.403 ITEPA 2003 allow for up to £30,000 of genuine compensation to be tax-free.</p>
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
              <span>6 min read</span>
              <span>·</span>
              <span>April 2026 UK Statutory Rates</span>
              <span>·</span>
              <span>Updated 2026-12-13</span>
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
                badge="2026 Statutory Benchmark"
                title="Check your settlement offer against April 2026 UK caps"
                subtitle="Compare your employer's offer against the £751/week statutory cap, notice pay rules, and the £30,000 tax-free threshold."
                
                ctaText="Run full settlement calculation →"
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
