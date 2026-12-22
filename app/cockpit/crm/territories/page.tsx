import SegmentPlaceholder from '@/app/cockpit/components/SegmentPlaceholder';

export const metadata = { robots: { index: false, follow: false } };

export default function CrmTerritoriesPage() {
  return (
    <SegmentPlaceholder
      segmentLabel="CRM · Territories"
      pathname="/cockpit/crm/territories/"
      phase="Phase 2"
      ownsIn="Coverage by postcode area. Emits crm.coverage_changed to Outreach when firms join/pause/leave."
    />
  );
}
