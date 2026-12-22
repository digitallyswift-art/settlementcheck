import SegmentPlaceholder from '@/app/cockpit/components/SegmentPlaceholder';

export const metadata = { robots: { index: false, follow: false } };

export default function CrmWorkflowPage() {
  return (
    <SegmentPlaceholder
      segmentLabel="CRM · Workflow"
      pathname="/cockpit/crm/workflow/"
      phase="Phase 2"
      ownsIn="No graph: diagram over the 5 deterministic workers (crm-dispatch, sla-watchdog, unclaimed-matter-alert, sra-practising-watchdog, territorial-supply-balancer)."
    />
  );
}
