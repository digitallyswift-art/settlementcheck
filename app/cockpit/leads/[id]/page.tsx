import LeadDetailClient from '../../components/LeadDetailClient';

export default function CockpitLeadDetailPage({ params }: { params: { id: string } }) {
  return <LeadDetailClient leadId={params.id} />;
}
