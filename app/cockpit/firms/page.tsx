import { Suspense } from 'react';
import FirmsDirectoryClient from '../components/FirmsDirectoryClient';

export default function CockpitFirmsPage() {
  return (
    <Suspense fallback={<p className="text-body-sm text-muted">Loading panel firms</p>}>
      <FirmsDirectoryClient />
    </Suspense>
  );
}
