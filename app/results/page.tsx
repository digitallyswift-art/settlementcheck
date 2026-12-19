import type { Metadata } from 'next'
import ResultsClient from './ResultsClient'

export const metadata: Metadata = {
  title: 'Your Settlement Agreement Estimate | SettlementCheck',
  description:
    'Your free settlement agreement estimate and breakdown. Ask to be introduced to an SRA-regulated solicitor. Employer fee contributions are capped.',
  alternates: {
    canonical: 'https://settlementcheck.co.uk/results/',
  },
  robots: { index: false, follow: false },
}

export default function ResultsPage() {
  return <ResultsClient />
}
