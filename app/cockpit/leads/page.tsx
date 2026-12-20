import { Suspense } from 'react';
import LeadsListClient from '../components/LeadsListClient';

export default function CockpitLeadsPage() {
  return (
    <Suspense fallback={<p className="text-body-sm text-muted">Loading leads</p>}>
      <LeadsListClient />
    </Suspense>
  );
}
