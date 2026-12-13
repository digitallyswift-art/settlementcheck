import JobDetailClient from '../../components/JobDetailClient';

export default function CockpitJobDetailPage({
  params,
}: {
  params: { id: string };
}) {
  return <JobDetailClient jobId={params.id} />;
}
