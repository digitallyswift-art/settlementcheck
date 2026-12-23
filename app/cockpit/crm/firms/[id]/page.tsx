import { Suspense } from 'react';
import FirmDetailClient from './FirmDetailClient';

export const metadata = { robots: { index: false, follow: false } };

export default function CrmFirmDetailPage({ params }: { params: { id: string } }) {
  return (
    <Suspense fallback={<p className="text-body-sm text-muted">Loading firm</p>}>
      <FirmDetailClient firmId={params.id} />
    </Suspense>
  );
}
