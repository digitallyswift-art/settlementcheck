import SegmentPlaceholder from '@/app/cockpit/components/SegmentPlaceholder';

export const metadata = { robots: { index: false, follow: false } };

export default function OutreachWorkflowPage() {
  return (
    <SegmentPlaceholder
      segmentLabel="Outreach · Workflow"
      pathname="/cockpit/outreach/workflow/"
      phase="Phase 3"
      ownsIn="Diagram over outreach-graph (8 nodes). human_approval is a hard stop before send_and_log."
    />
  );
}
