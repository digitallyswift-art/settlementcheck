import type { Metadata } from 'next'
import ForSolicitorsClient from './ForSolicitorsClient'
import { SETTLEMENT_CHECK_PUBLISHER } from '@/lib/seo/schema-constants'
import { safeJsonLdStringify } from '@/lib/seo/safe-json-ld'
import { CLAIM_HOLD_HOURS_NOTE, CLAIM_HOLD_LABEL } from '@/lib/leads/claim-hold'

const SOLICITOR_FAQS = [
  {
    q: 'How do employer legal fee contributions work under Section 203(3)?',
    a: 'While Section 203(3) ERA 1996 requires independent legal advice for a valid waiver, UK employers standardly provide a capped commercial contribution (typically £350 to £500 + VAT, and higher for senior exits) paid directly to your firm upon completion of the agreement. For completed standard Section 203(3) statutory reviews where the employer contribution is £500 + VAT or higher, partner firms covenant not to bill the employee for any shortfall; abortive costs (if an employee declines to sign) or extended negotiation work remain governed by your firm\u2019s engagement terms.',
  },
  {
    q: 'Are introductions exclusive to our firm?',
    a: `For matters in your agreed coverage area, yes, for a set window. Each matter goes first to the firm that holds the employee\u2019s postcode district, or else to the nearest firm whose coverage radius includes it. That firm has it alone for ${CLAIM_HOLD_LABEL} (${CLAIM_HOLD_HOURS_NOTE}). If it does not accept, the matter passes to another panel firm. Matters from areas no panel firm covers are offered to all panel firms at once, and the first to accept takes it. Only the accepting firm receives the client\u2019s contact details. We never sell the same instruction to several firms.`,
  },
  {
    q: 'How are employee contact details and offers verified?',
    a: 'Enquiries made on settlementcheck.co.uk have their email address verified with a one-time code before a solicitor match. Phone numbers are optional and are not verified. Employees usually enter their salary, length of service, reason for leaving, and any offer into our calculator first. These figures are their own and are not checked against documents. Some enquiries arrive before an offer has been made.',
  },
  {
    q: 'What happens if a contact is unreachable?',
    a: 'Enquiries made on settlementcheck.co.uk have their email address verified with a one-time code. If an introduced employee has invalid contact details or does not respond within 48 hours of initial outreach, we credit that introduction back to your account immediately with zero dispute.',
  },
  {
    q: 'Are there monthly subscription fees or long-term commitments?',
    a: 'No. There are zero software fees, no monthly retainers, and no minimum term contracts. Bespoke commercial terms and territorial allocation are agreed during onboarding, and you can pause or adjust your territory radius at any time.',
  },
  {
    q: 'What are the regulatory requirements to join the panel?',
    a: 'You must be an active law firm regulated by the Solicitors Regulation Authority (SRA) in England & Wales with specialist employment law practitioners and valid professional indemnity insurance.',
  },
]

const webPageSchema = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  name: 'Settlement Agreement Leads for Solicitors | SettlementCheck',
  description:
    'Settlement agreement enquiries from UK employees with verified email addresses. First refusal in your area, SRA-regulated firms only, no monthly retainers.',
  url: 'https://settlementcheck.co.uk/for-solicitors/',
  inLanguage: 'en-GB',
  publisher: SETTLEMENT_CHECK_PUBLISHER,
}

const faqSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  publisher: SETTLEMENT_CHECK_PUBLISHER,
  mainEntity: SOLICITOR_FAQS.map(({ q, a }) => ({
    '@type': 'Question',
    name: q,
    acceptedAnswer: { '@type': 'Answer', text: a },
  })),
}

export const metadata: Metadata = {
  title: {
    absolute: 'Settlement Agreement Leads for Solicitors | SettlementCheck',
  },
  description:
    'Settlement agreement enquiries from UK employees with verified email addresses. First refusal in your area, SRA-regulated firms only, no monthly retainers.',
  alternates: {
    canonical: 'https://settlementcheck.co.uk/for-solicitors/',
  },
  openGraph: {
    title: 'Settlement Agreement Leads for Solicitors | SettlementCheck',
    description:
      'Settlement agreement enquiries from UK employees with verified email addresses. First refusal in your area, SRA-regulated firms only, no monthly retainers.',
    url: 'https://settlementcheck.co.uk/for-solicitors/',
    type: 'website',
    images: [{ url: '/og-image.png', width: 1200, height: 630 }],
  },
  robots: { index: true, follow: true },
}

export default function ForSolicitorsPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(webPageSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(faqSchema) }}
      />
      <ForSolicitorsClient />
    </>
  )
}
