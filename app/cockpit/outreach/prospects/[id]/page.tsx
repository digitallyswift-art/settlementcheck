import { Suspense } from 'react';
import ProspectDetailClient from './ProspectDetailClient';

export const metadata = { robots: { index: false, follow: false } };

export default function ProspectDetailPage({ params }: { params: { id: string } }) {
  return (
    <Suspense fallback={<p className="text-body-sm text-muted">Loading prospect</p>}>
      <ProspectDetailClient prospectId={params.id} />
    </Suspense>
  );
}
