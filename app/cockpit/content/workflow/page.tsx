import SegmentPlaceholder from '@/app/cockpit/components/SegmentPlaceholder';

export const metadata = { robots: { index: false, follow: false } };

export default function ContentWorkflowPage() {
  return (
    <SegmentPlaceholder
      segmentLabel="Content · Workflow"
      pathname="/cockpit/content/workflow/"
      phase="Phase 2"
      ownsIn="Diagram over research-publisher-graph + topic-publisher-subgraph"
    />
  );
}
