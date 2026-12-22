import SegmentPlaceholder from '@/app/cockpit/components/SegmentPlaceholder';

export const metadata = { robots: { index: false, follow: false } };

export default function SeoOpportunitiesPage() {
  return (
    <SegmentPlaceholder
      segmentLabel="SEO · Opportunities"
      pathname="/cockpit/seo/opportunities/"
      phase="Phase 2"
      ownsIn="Replaces /cockpit/optimisations/ — see components/OptimisationsClient.tsx"
    />
  );
}
