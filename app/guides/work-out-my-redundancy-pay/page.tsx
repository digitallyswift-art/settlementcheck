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
  title: "Calculate Your Redundancy Pay UK 2026",
  description: "Learn how to calculate your redundancy pay in the UK, including statutory entitlements, tax rules on PILON, and caps effective from April 2026.",
  alternates: {
    canonical: "https://settlementcheck.co.uk/guides/work-out-my-redundancy-pay/",
  },
  openGraph: {
    title: "Calculate Your Redundancy Pay UK 2026",
    description: "Learn how to calculate your redundancy pay in the UK, including statutory entitlements, tax rules on PILON, and caps effective from April 2026.",
    url: "https://settlementcheck.co.uk/guides/work-out-my-redundancy-pay/",
    type: 'article',
    locale: 'en_GB',
    images: [{ url: '/og-image.png', width: 1200, height: 630 }],
  },
  twitter: {
    card: 'summary_large_image',
    title: "Calculate Your Redundancy Pay UK 2026",
    description: "Learn how to calculate your redundancy pay in the UK, including statutory entitlements, tax rules on PILON, and caps effective from April 2026.",
  },
}

const KEY_TAKEAWAYS: string[] = [
  "Redundancy pay is calculated using age, service, and weekly pay.",
  "The weekly pay cap for redundancy is £751 from April 2026.",
  "Genuine redundancy pay is tax-free up to £30,000 under Section 403 ITEPA 2003.",
  "Both contractual and non-contractual PILON are fully taxable under Section 402D ITEPA 2003.",
  "Review your employment contract for any company-specific redundancy policies."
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
    "id": "understanding-statutory-redundancy-pay",
    "heading": "Understanding Statutory Redundancy Pay",
    "paragraphs": [
      "Statutory redundancy pay is a legal entitlement for employees who have been made redundant after at least two years of continuous service. The calculation takes into account your age, length of service, and weekly pay, with specific multipliers applied based on age categories.",
      "For each full year worked under the age of 22, you receive half a week's pay. Between ages 22 and 40, you are entitled to one week's pay per year. For years worked over the age of 41, the entitlement increases to one and a half weeks' pay. However, the weekly pay is capped at £751 from April 2026 under the statutory [redundancy pay cap](/guides/redundancy-pay-cap-2026/).",
      "It's important to check your employment contract or company handbook, as some employers offer enhanced redundancy packages beyond the statutory minimum."
    ],
    "bullets": [
      "Eligibility: Minimum 2 years of continuous service.",
      "Age multipliers: 0.5, 1.0, 1.5 weeks based on age.",
      "Weekly pay cap: £751 from April 2026."
    ]
  },
  {
    "id": "how-to-calculate-your-redundancy-pay",
    "heading": "How to Calculate Your Redundancy Pay",
    "paragraphs": [
      "Calculating your redundancy pay involves a straightforward process, or you can check your entitlement directly using our [redundancy calculator](/calculator/). First, determine your eligible years of service and apply the age-based multipliers. Then, multiply the result by your weekly pay, ensuring it does not exceed the £751 cap.",
      "For example, if you are 21 years old with 3 years of service and a weekly pay of £500, your calculation would be: 3 years at 0.5 weeks (1.5 weeks), resulting in a total of 1.5 weeks' pay. Therefore, the redundancy pay would be 1.5 weeks x £500 = £750.",
      "If you are 30 years old with 5 years of service and a weekly pay of £900, your calculation would be: 5 years at 1 week (5 weeks), but since your weekly pay exceeds the cap, use £751 for the calculation: 5 weeks x £751 = £3,755.",
      "For someone aged 45 with 10 years of service and a weekly pay of £800, the calculation would be: 5 years at 1.5 weeks (7.5 weeks) and 5 years at 1 week (5 weeks), totalling 12.5 weeks. Again, using the cap, the calculation is 12.5 weeks x £751 = £9,387.50."
    ],
    "bullets": [
      "Step 1: Determine years of service.",
      "Step 2: Apply age-based multipliers.",
      "Step 3: Multiply by capped weekly pay (£751)."
    ]
  },
  {
    "id": "tax-implications-of-redundancy-pay",
    "heading": "Tax Implications of Redundancy Pay",
    "paragraphs": [
      "Under Section 403 of the Income Tax (Earnings and Pensions) Act 2003 (ITEPA 2003), the first £30,000 of genuine non-contractual redundancy pay is exempt from income tax. However, both contractual and non-contractual payments in lieu of notice (PILON) are classified as general earnings under the post-employment notice pay (PENP) rules in Section 402D ITEPA 2003. As a result, all PILON is subject to income tax and National Insurance contributions and is never covered by the £30,000 tax-free exemption.",
      "Additionally, employer Class 1A National Insurance Contributions (NICs) at 15% apply to any non-contractual termination payments in excess of £30,000. It is crucial to distinguish between statutory redundancy compensation and notice pay to understand your final net payout accurately."
    ],
    "bullets": [
      "First £30,000: Tax-free for genuine non-contractual redundancy payments under Section 403 ITEPA 2003.",
      "PILON: Fully taxable under Section 402D ITEPA 2003 (PENP rules) with no £30,000 exemption.",
      "Over £30,000: Subject to income tax and 15% employer Class 1A NICs."
    ]
  },
  {
    "id": "enhanced-redundancy-packages",
    "heading": "Enhanced Redundancy Packages",
    "paragraphs": [
      "Some employers may offer enhanced redundancy packages that exceed the statutory minimum. These packages can include additional weeks of pay, extended notice periods, or other benefits. It's essential to review your employment contract or company handbook to understand any enhanced terms you may be entitled to.",
      "Enhanced packages are often negotiated as part of a [settlement agreement](/guides/redundancy-vs-settlement-agreement/), which may include confidentiality clauses and other terms. It's advisable to understand [how much a settlement agreement is worth](/guides/settlement-agreement-how-much/) and seek legal advice to ensure you fully understand the implications of accepting an enhanced package."
    ],
    "bullets": [
      "Check your contract for enhanced terms.",
      "Enhanced packages may include additional pay or benefits.",
      "Legal advice is recommended when negotiating enhanced terms."
    ]
  }
]

const FAQS: Array<{ q: string; a: string }> = [
  {
    "q": "How does my age affect redundancy pay calculation?",
    "a": "Your age determines the multiplier used for each year of service: 0.5 weeks' pay for each year under 22, 1 week for 22 to 40, and 1.5 weeks for over 41."
  },
  {
    "q": "Why is there a cap on weekly pay?",
    "a": "The cap of £751 on weekly pay ensures fairness and consistency in redundancy calculations, preventing excessive payouts."
  },
  {
    "q": "How do I know if my redundancy pay is fair?",
    "a": "Your redundancy pay is fair if it follows the statutory formula based on age, service, and the weekly pay cap. Verify calculations against the statutory guidelines."
  },
  {
    "q": "Is all redundancy pay tax-free?",
    "a": "No. Only genuine non-contractual redundancy pay is tax-free up to £30,000 under Section 403 ITEPA 2003. Both contractual and non-contractual PILON represent post-employment notice pay under Section 402D ITEPA 2003 and are subject to income tax and National Insurance."
  },
  {
    "q": "What if my weekly pay is below the cap?",
    "a": "If your weekly pay is below £751, use your actual weekly pay for calculations. The cap only limits higher earnings."
  },
  {
    "q": "Can my employer offer more than the statutory redundancy pay?",
    "a": "Yes, employers can offer more than the statutory amount, often through a [settlement agreement](/guides/redundancy-vs-settlement-agreement/). Check your contract or company handbook for any enhanced redundancy policies."
  }
]

const RELATED_ITEMS = [
  {
    "href": "/calculator/",
    "title": "Calculate Your Redundancy Pay",
    "description": "Use our tool to estimate your statutory redundancy pay based on your circumstances.",
    "tag": "Calculator"
  },
  {
    "href": "/guides/redundancy-pay-cap-2026/",
    "title": "Redundancy Pay Cap 2026",
    "description": "Learn more about the statutory cap on weekly pay for redundancy calculations.",
    "tag": "UK Guide"
  },
  {
    "href": "/guides/redundancy-vs-settlement-agreement/",
    "title": "Redundancy & Settlement Agreements",
    "description": "Explore the differences between redundancy and settlement agreements.",
    "tag": "UK Guide"
  },
  {
    "href": "/guides/settlement-agreement-how-much/",
    "title": "How Much Is a Settlement Agreement Worth?",
    "description": "Understand the valuation of settlement agreements and what you might expect.",
    "tag": "UK Guide"
  }
]

const STATUTORY_CITATIONS: Array<{ label: string; url: string }> = [
  {
    "label": "Employment Rights Act 1996, Section 162",
    "url": "https://www.legislation.gov.uk/ukpga/1996/18/section/162"
  },
  {
    "label": "Income Tax (Earnings and Pensions) Act 2003, Section 402D",
    "url": "https://www.legislation.gov.uk/ukpga/2003/1/section/402D"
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
    acceptedAnswer: {
      '@type': 'Answer',
      text: a.replace(/\[([^\]]+)\]\(\/[a-z0-9\-\/]+\/?\)/gi, '$1'),
    },
  })),
}

const articleSchema = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: "How to Work Out Your Redundancy Pay",
  url: "https://settlementcheck.co.uk/guides/work-out-my-redundancy-pay/",
  image: ['https://settlementcheck.co.uk/og-image.png'],
  datePublished: "2026-12-14",
  dateModified: "2026-12-14",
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
    '@id': "https://settlementcheck.co.uk/guides/work-out-my-redundancy-pay/",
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

export default function WorkOutMyRedundancyPayGuidePage() {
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
              <span className="text-xs text-ink truncate">{"Redundancy Pay"}</span>
            </div>
            <p className="sc-eyebrow mb-4" style={{ letterSpacing: '0.10em' }}>
              {"REDUNDANCY PAY GUIDE"}
            </p>
            <h1 className="sc-h1 mb-4">{"How to Work Out Your Redundancy Pay"}</h1>
            <p className="sc-lead mb-6">{renderProseWithLinks("To calculate your redundancy pay, use the statutory formula based on age, length of service, and weekly pay, capped at £751. This ensures you receive the correct entitlement under the Employment Rights Act 1996. Check your employment contract or company handbook for any enhanced redundancy policies.")}</p>
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
              <span>5 min read</span>
              <span>·</span>
              <span>April 2026 UK Statutory Rates</span>
              <span>·</span>
              <span>Updated 2026-12-14</span>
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
                badge={"Redundancy Calculator"}
                title={"Calculate Your Redundancy Pay"}
                subtitle={"Estimate your statutory redundancy pay based on age, service, and weekly pay cap."}
                disputeType={"redundancy"}
                ctaText={"Calculate Now"}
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
