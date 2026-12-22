import SegmentPlaceholder from '@/app/cockpit/components/SegmentPlaceholder';

export const metadata = { robots: { index: false, follow: false } };

export default function CockpitMapPage() {
  return (
    <SegmentPlaceholder
      segmentLabel="System Map"
      pathname="/cockpit/map/"
      phase="Phase 4"
      ownsIn="Whole-system diagram: one box per segment, one arrow per handshake kind, live pending counts on each arrow."
    />
  );
}
