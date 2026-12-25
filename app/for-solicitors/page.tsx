import type { Metadata } from 'next'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import FaqAccordion from '@/components/FaqAccordion'
import { SETTLEMENT_CHECK_PUBLISHER } from '@/lib/seo/schema-constants'
import { safeJsonLdStringify } from '@/lib/seo/safe-json-ld'

const TITLE = 'Settlement Calculator for Law Firms | SettlementCheck'
const DESCRIPTION =
  'Add a settlement agreement calculator to your law firm website, in your colours. Uses 2026/27 statutory rates. See the working demo or ask about a trial.'
const URL = 'https://settlementcheck.co.uk/for-solicitors/'
const CONTACT = 'mailto:team@settlementcheck.co.uk?subject=Calculator%20for%20our%20website'

const FAQS = [
  {
    q: 'What does the calculator show visitors?',
    a: 'It shows statutory notice and redundancy figures for 2026/27, and how an offer compares with an illustrative range. It covers England, Scotland, and Wales. The range is a formula, not data from real settlements, and the calculator says so.',
  },
  {
    q: 'Do you receive our visitors\u2019 details?',
    a: 'During the trial the enquiry form is switched off. The answers visitors enter stay in their browser, and they contact your firm in the usual way. If you later turn the form on, enquiries are emailed to your firm through our systems.',
  },
  {
    q: 'Do you introduce clients to firms?',
    a: 'No. We license software. We do not sell leads, refer clients, or run a solicitor panel.',
  },
  {
    q: 'How is it added to our website?',
    a: 'You or your web developer paste two lines of code into the page. You can set your own main colour and logo.',
  },
]

const webPageSchema = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  name: TITLE,
  description: DESCRIPTION,
  url: URL,
  inLanguage: 'en-GB',
  publisher: SETTLEMENT_CHECK_PUBLISHER,
}

const faqSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  publisher: SETTLEMENT_CHECK_PUBLISHER,
  mainEntity: FAQS.map(({ q, a }) => ({
    '@type': 'Question',
    name: q,
    acceptedAnswer: { '@type': 'Answer', text: a },
  })),
}

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: URL },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: URL,
    type: 'website',
    images: [{ url: '/og-image.png', width: 1200, height: 630 }],
  },
  robots: { index: true, follow: true },
}

const STEPS = [
  { t: 'See the demo', d: 'Try the working calculator on a page for a made-up firm.' },
  { t: 'Add it to your site', d: 'We send you the code for your page, with your colour and logo.' },
  { t: 'Decide after the trial', d: 'Tell us whether it was useful. If not, remove the code and it is gone.' },
]

export default function ForSolicitorsPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(webPageSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(faqSchema) }} />
      <Nav />
      <main id="main-content">
        <section className="bg-paper pt-14 pb-12">
          <div className="max-w-2xl mx-auto px-5">
            <h1 className="sc-h1 mb-4">A settlement agreement calculator for your firm&apos;s website</h1>
            <p className="sc-lead mb-7">
              Employees often want to understand their figures before they call a solicitor. This lets them check on your
              site, in your colours.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <a href="/test-widget.html" className="btn-accent text-center">
                See the working demo →
              </a>
              <a href={CONTACT} className="btn-ghost text-center">
                Ask about a trial
              </a>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="bg-paper-2 border-y border-rule py-14 scroll-mt-24">
          <div className="max-w-2xl mx-auto px-5">
            <h2 className="sc-section-h2 mb-6">How it works</h2>
            <ol className="list-none p-0 m-0 divide-y divide-rule border-y border-rule">
              {STEPS.map((s, i) => (
                <li key={s.t} className="flex gap-4 py-5">
                  <span className="font-serif text-[22px] leading-none text-coral-ink" aria-hidden="true">
                    {i + 1}
                  </span>
                  <div>
                    <h3 className="text-[17px] font-semibold text-ink m-0 mb-1">{s.t}</h3>
                    <p className="sc-body m-0">{s.d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="bg-paper py-14">
          <div className="max-w-2xl mx-auto px-5">
            <h2 className="sc-section-h2 mb-6">Common questions</h2>
            <FaqAccordion faqs={FAQS} />
          </div>
        </section>

        <section id="contact" className="bg-paper-2 border-t border-rule py-14 scroll-mt-24">
          <div className="max-w-2xl mx-auto px-5">
            <h2 className="sc-section-h2 mb-3">Try it on your website</h2>
            <p className="sc-body mb-5">
              We are looking for three employment law firms to try it for 30 days at no charge. Email{' '}
              <a href={CONTACT} className="text-ink underline underline-offset-2">
                team@settlementcheck.co.uk
              </a>{' '}
              with your firm&apos;s name and website.
            </p>
            <p className="text-[13px] text-muted m-0">
              SettlementCheck is not a law firm and is not authorised by the Financial Conduct Authority.
            </p>
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}
