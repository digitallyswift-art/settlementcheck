import { Metadata } from 'next';
import CockpitClientLayout from './components/CockpitClientLayout';

export const metadata: Metadata = {
  title: 'Website Cockpit | SettlementCheck',
  description:
    'Visual command cockpit for SettlementCheck autonomous SEO workflows, guide publishing, and live execution traces.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function CockpitLayout({ children }: { children: React.ReactNode }) {
  return <CockpitClientLayout>{children}</CockpitClientLayout>;
}
