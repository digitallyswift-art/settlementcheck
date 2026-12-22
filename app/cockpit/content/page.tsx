import SegmentPlaceholder from '@/app/cockpit/components/SegmentPlaceholder';

export const metadata = { robots: { index: false, follow: false } };

export default function ContentHomePage() {
  return (
    <SegmentPlaceholder
      segmentLabel="Content · Home"
      pathname="/cockpit/content/"
      phase="Phase 2"
      ownsIn="app/cockpit/content/** · research-publisher graph · GuidesHubClient"
    />
  );
}
