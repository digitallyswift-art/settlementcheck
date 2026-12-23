import ContentHomeClient from '@/app/cockpit/components/ContentHomeClient';

export const metadata = { robots: { index: false, follow: false } };

export default function ContentHomePage() {
  return <ContentHomeClient />;
}
