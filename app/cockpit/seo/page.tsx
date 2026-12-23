import OptimisationsClient from '@/app/cockpit/components/OptimisationsClient';

export const metadata = { robots: { index: false, follow: false } };

/**
 * Unified SEO bucket default view (Opportunities queue).
 * Outcomes and Workflow are sibling tabs in app/cockpit/seo/layout.tsx.
 */
export default function SeoBucketPage() {
  return <OptimisationsClient />;
}
