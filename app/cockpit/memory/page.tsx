import { redirect } from 'next/navigation';

export const metadata = { robots: { index: false, follow: false } };

/**
 * Legacy memory route. Redirects into the unified System bucket.
 */
export default function LegacyCockpitMemoryPage() {
  redirect('/cockpit/system/memory/');
}
