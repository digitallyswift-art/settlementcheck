import { Suspense } from 'react';
import SystemMapClient from './SystemMapClient';

export const metadata = { robots: { index: false, follow: false } };

export default function CockpitMapPage() {
  return (
    <Suspense fallback={<p className="text-body-sm text-muted">Loading system map</p>}>
      <SystemMapClient />
    </Suspense>
  );
}
