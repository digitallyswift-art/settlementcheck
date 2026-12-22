import SegmentPlaceholder from '@/app/cockpit/components/SegmentPlaceholder';

export const metadata = { robots: { index: false, follow: false } };

export default function OutreachProspectPage({ params }: { params: { id: string } }) {
  return (
    <SegmentPlaceholder
      segmentLabel={`Outreach · Prospect ${params.id}`}
      pathname={`/cockpit/outreach/prospects/${params.id}/`}
      phase="Phase 3"
      ownsIn="Prospect research, draft email, human_approval gate. send_and_log is feature-flagged."
    />
  );
}
