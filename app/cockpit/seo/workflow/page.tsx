import SegmentPlaceholder from '@/app/cockpit/components/SegmentPlaceholder';

export const metadata = { robots: { index: false, follow: false } };

export default function SeoWorkflowPage() {
  return (
    <SegmentPlaceholder
      segmentLabel="SEO · Workflow"
      pathname="/cockpit/seo/workflow/"
      phase="Phase 2"
      ownsIn="Diagram from compiledGraph.getGraph().drawMermaid() over seo-workflow-graph.ts + consolidated-opportunity-subgraph.ts"
    />
  );
}
