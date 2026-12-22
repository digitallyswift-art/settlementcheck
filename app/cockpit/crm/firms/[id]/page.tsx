import SegmentPlaceholder from '@/app/cockpit/components/SegmentPlaceholder';

export const metadata = { robots: { index: false, follow: false } };

export default function CrmFirmDetailPage({ params }: { params: { id: string } }) {
  return (
    <SegmentPlaceholder
      segmentLabel={`CRM · Firm ${params.id}`}
      pathname={`/cockpit/crm/firms/${params.id}/`}
      phase="Phase 2"
      ownsIn="Firm detail: claims, outcomes, notes. Backed by solicitor_panel + lead_claims (co-owned)."
    />
  );
}
