import SegmentPlaceholder from '@/app/cockpit/components/SegmentPlaceholder';

export const metadata = { robots: { index: false, follow: false } };

export default function LeadsUnmatchedPage() {
  return (
    <SegmentPlaceholder
      segmentLabel="Leads · Unmatched"
      pathname="/cockpit/leads/unmatched/"
      phase="Phase 2"
      ownsIn="No-match leads + leads.supply_gap handshakes (emits to Outreach)"
    />
  );
}
