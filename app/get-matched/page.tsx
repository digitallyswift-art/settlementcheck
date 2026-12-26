import type { Metadata } from 'next'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import FindSolicitorCard from '@/components/FindSolicitorCard'

export const metadata: Metadata = {
  title: 'Find an Employment Solicitor Near You | SettlementCheck',
  description:
    'Use the official Law Society directories to find an independent employment solicitor for your settlement agreement. You are free to choose any solicitor.',
  alternates: {
    canonical: 'https://settlementcheck.co.uk/get-matched/',
  },
  robots: { index: false, follow: true },
}

export default function FindSolicitorPage() {
  return (
    <>
      <Nav />
      <main id="main-content" className="bg-paper-2 py-10 sm:py-16">
        <div className="max-w-xl mx-auto px-4">
          <FindSolicitorCard headingLevel="h1" />
        </div>
      </main>
      <Footer />
    </>
  )
}
