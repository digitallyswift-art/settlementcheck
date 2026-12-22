import SegmentPlaceholder from '@/app/cockpit/components/SegmentPlaceholder';

export const metadata = { robots: { index: false, follow: false } };

export default function ContentQueuePage() {
  return (
    <SegmentPlaceholder
      segmentLabel="Content · Topic Queue"
      pathname="/cockpit/content/queue/"
      phase="Phase 2"
      ownsIn="Replaces /cockpit/guides/queue/ — see components/TopicQueueClient.tsx"
    />
  );
}
