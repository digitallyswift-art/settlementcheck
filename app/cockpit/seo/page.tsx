import SeoHomeClient from './SeoHomeClient';

export const metadata = { robots: { index: false, follow: false } };

export default function SeoHomePage() {
  return <SeoHomeClient />;
}
