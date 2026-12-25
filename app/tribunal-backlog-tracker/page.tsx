import type { Metadata } from 'next'
import Script from 'next/script'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import TribunalBacklog from './TribunalBacklog'
import { safeJsonLdStringify } from '@/lib/seo/safe-json-ld'
import { SETTLEMENT_CHECK_PUBLISHER } from '@/lib/seo/schema-constants'
import { LATEST_QUARTER, TRIBUNAL_RELEASE, WEEKS_TO_CLOSE } from '@/lib/tribunal-statistics'

const META_DESCRIPTION = `${LATEST_QUARTER.open.toLocaleString('en-GB')} single employment tribunal claims were open at ${TRIBUNAL_RELEASE.asAt}. Half of those closed that quarter took ${WEEKS_TO_CLOSE.latest.median} weeks or less. See the MoJ figures.`

export const metadata: Metadata = {
  metadataBase: new URL('https://settlementcheck.co.uk'),
  title: 'UK Employment Tribunal Backlog Tracker | SettlementCheck',
  description: META_DESCRIPTION,
  alternates: {
    canonical: 'https://settlementcheck.co.uk/tribunal-backlog-tracker/',
  },
  openGraph: {
    title: 'UK Employment Tribunal Backlog Tracker | SettlementCheck',
    description: META_DESCRIPTION,
    url: 'https://settlementcheck.co.uk/tribunal-backlog-tracker/',
    type: 'article',
    locale: 'en_GB',
    images: [{ url: '/og-image.png', width: 1200, height: 630 }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'UK Employment Tribunal Backlog Tracker | SettlementCheck',
    description: META_DESCRIPTION,
  },
}

export default function TribunalBacklogTrackerPage() {
  const jsonLdData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': 'https://settlementcheck.co.uk/tribunal-backlog-tracker/#webpage',
        url: 'https://settlementcheck.co.uk/tribunal-backlog-tracker/',
        name: 'UK Employment Tribunal Backlog Tracker',
        publisher: SETTLEMENT_CHECK_PUBLISHER,
        description:
          META_DESCRIPTION,
        breadcrumb: {
          '@id': 'https://settlementcheck.co.uk/tribunal-backlog-tracker/#breadcrumb',
        },
        inLanguage: 'en-GB',
      },
      {
        '@type': 'BreadcrumbList',
        '@id': 'https://settlementcheck.co.uk/tribunal-backlog-tracker/#breadcrumb',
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
            name: 'Calculators',
            item: 'https://settlementcheck.co.uk/calculators/',
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: 'Tribunal Backlog Tracker',
            item: 'https://settlementcheck.co.uk/tribunal-backlog-tracker/',
          },
        ],
      },
      {
        '@type': 'Dataset',
        '@id': 'https://settlementcheck.co.uk/tribunal-backlog-tracker/#dataset',
        name: 'Employment Tribunal Single Claims: Backlog, Time to Close and Regional Receipts',
        description:
          'Ministry of Justice figures for single employment tribunal claims in Great Britain: claims received, closed and open by quarter, age at closure, and claims received by region.',
        url: 'https://settlementcheck.co.uk/tribunal-backlog-tracker/',
        license: 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/',
        isAccessibleForFree: true,
        creator: {
          '@type': 'Organization',
          name: 'SettlementCheck',
          url: 'https://settlementcheck.co.uk/',
        },
        distribution: [
          {
            '@type': 'DataDownload',
            encodingFormat: 'text/csv',
            contentUrl: 'https://settlementcheck.co.uk/data/moj-tribunal-backlog-2026.csv',
          },
          {
            '@type': 'DataDownload',
            encodingFormat: 'application/json',
            contentUrl: 'https://settlementcheck.co.uk/data/moj-tribunal-backlog-2026.json',
          },
        ],
        temporalCoverage: '2022-10-01/2026-09-30',
        spatialCoverage: {
          '@type': 'Place',
          name: 'Great Britain (England, Wales, Scotland)',
        },
        variableMeasured: [
          'Single claims received per quarter',
          'Single claims closed per quarter',
          'Single claims open at quarter end',
          'Age of single claims when closed (weeks)',
          'Single claims received by region',
        ],
      },
    ],
  }

  return (
    <>
      <Script
        id="tribunal-backlog-jsonld"
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(jsonLdData) }}
      />
      <Nav />
      <main className="min-h-screen bg-paper text-ink pt-8 pb-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <TribunalBacklog />
        </div>
      </main>
      <Footer />
    </>
  )
}
