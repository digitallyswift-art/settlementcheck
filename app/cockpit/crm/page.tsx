import { Suspense } from 'react';
import FirmsDirectoryClient from './FirmsDirectoryClient';

export const metadata = { robots: { index: false, follow: false } };

export default function CockpitCrmPage() {
  return (
    <Suspense fallback={<p className="text-body-sm text-muted">Loading panel firms</p>}>
      <FirmsDirectoryClient />
    </Suspense>
  );
}
