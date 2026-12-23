import { Suspense } from 'react';
import TerritoriesClient from './TerritoriesClient';

export const metadata = { robots: { index: false, follow: false } };

export default function CrmTerritoriesPage() {
  return (
    <Suspense fallback={<p className="text-body-sm text-muted">Loading territories</p>}>
      <TerritoriesClient />
    </Suspense>
  );
}
