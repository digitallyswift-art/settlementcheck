import SegmentPlaceholder from '@/app/cockpit/components/SegmentPlaceholder';

export const metadata = { robots: { index: false, follow: false } };

export default function SeoOutcomesPage() {
  return (
    <SegmentPlaceholder
      segmentLabel="SEO · Outcomes"
      pathname="/cockpit/seo/outcomes/"
      phase="Phase 2"
      ownsIn="Replaces SEO portion of /cockpit/learnings/"
    />
  );
}
