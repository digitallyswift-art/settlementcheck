import SegmentPlaceholder from '@/app/cockpit/components/SegmentPlaceholder';

export const metadata = { robots: { index: false, follow: false } };

export default function OutreachHomePage() {
  return (
    <SegmentPlaceholder
      segmentLabel="Outreach · Prospects"
      pathname="/cockpit/outreach/"
      phase="Phase 3"
      ownsIn="New segment: prospect firms not yet on panel. No employee PII (hard rule)."
    />
  );
}
