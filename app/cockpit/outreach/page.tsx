import { Suspense } from 'react';
import OutreachHomeClient from './OutreachHomeClient';

export const metadata = { robots: { index: false, follow: false } };

export default function OutreachHomePage() {
  return (
    <Suspense fallback={<p className="text-body-sm text-muted">Loading prospects</p>}>
      <OutreachHomeClient />
    </Suspense>
  );
}
