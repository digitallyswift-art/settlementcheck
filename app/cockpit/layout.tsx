import { Metadata } from 'next';
import CockpitClientLayout from './components/CockpitClientLayout';

const title = 'SettlementCheck Cockpit';
const description = 'AI agents propose the work and a person decides. Private, by invitation.';
const url = 'https://settlementcheck.co.uk/cockpit/';
// In public/, because everything under /cockpit/ needs a sign-in. Source: docs/cockpit/share-image.html
const image = {
  url: 'https://settlementcheck.co.uk/og-cockpit.png',
  width: 1200,
  height: 630,
  alt: 'SettlementCheck Cockpit: agents propose, a person decides',
};

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: url },
  openGraph: { title, description, url, siteName: 'SettlementCheck', locale: 'en_GB', type: 'website', images: [image] },
  twitter: { card: 'summary_large_image', title, description, images: [image] },
  robots: {
    index: false,
    follow: false,
  },
};

export default function CockpitLayout({ children }: { children: React.ReactNode }) {
  return <CockpitClientLayout>{children}</CockpitClientLayout>;
}
