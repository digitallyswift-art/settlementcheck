import SegmentPlaceholder from '@/app/cockpit/components/SegmentPlaceholder';

export const metadata = { robots: { index: false, follow: false } };

export default function SeoHomePage() {
  return (
    <SegmentPlaceholder
      segmentLabel="SEO · Home"
      pathname="/cockpit/seo/"
      phase="Phase 2"
      ownsIn="app/cockpit/seo/** · SEO workflow graph · seo-* workers"
    />
  );
}
