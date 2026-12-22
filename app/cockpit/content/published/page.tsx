import SegmentPlaceholder from '@/app/cockpit/components/SegmentPlaceholder';

export const metadata = { robots: { index: false, follow: false } };

export default function ContentPublishedPage() {
  return (
    <SegmentPlaceholder
      segmentLabel="Content · Published"
      pathname="/cockpit/content/published/"
      phase="Phase 2"
      ownsIn="Shipped guides, Day 0 baselines (seo_launch_cohorts), outcome ledger links"
    />
  );
}
