import SegmentPlaceholder from '@/app/cockpit/components/SegmentPlaceholder';

export const metadata = { robots: { index: false, follow: false } };

export default function CrmHomePage() {
  return (
    <SegmentPlaceholder
      segmentLabel="CRM · Home"
      pathname="/cockpit/crm/"
      phase="Phase 2"
      ownsIn="Panel firms, SLA breaches, holds expiring. Replaces /cockpit/firms/."
    />
  );
}
