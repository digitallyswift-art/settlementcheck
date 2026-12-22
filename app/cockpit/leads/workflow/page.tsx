import SegmentPlaceholder from '@/app/cockpit/components/SegmentPlaceholder';

export const metadata = { robots: { index: false, follow: false } };

export default function LeadsWorkflowPage() {
  return (
    <SegmentPlaceholder
      segmentLabel="Leads · Workflow"
      pathname="/cockpit/leads/workflow/"
      phase="Phase 2"
      ownsIn="Diagram over case-dossier-graph + triage-worker + no-match-followup cron"
    />
  );
}
