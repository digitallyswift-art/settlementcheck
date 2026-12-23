import SegmentPlaceholder from '@/app/cockpit/components/SegmentPlaceholder';

export const metadata = { robots: { index: false, follow: false } };

export default function SystemHomePage() {
  return (
    <SegmentPlaceholder
      segmentLabel="System · Jobs"
      pathname="/cockpit/system/"
      phase="Phase 4"
      ownsIn="Live cockpit_jobs feed filtered by segment, AI provider health, LangGraph checkpoint summaries. Replaces /cockpit/jobs/."
    />
  );
}
