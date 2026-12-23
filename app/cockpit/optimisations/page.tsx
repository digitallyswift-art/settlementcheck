import { redirect } from 'next/navigation';

export const metadata = { robots: { index: false, follow: false } };

/**
 * Legacy SEO opportunities route. Moved to /cockpit/seo/opportunities/ in the
 * Phase 2 segment restructure. Kept as a 308 redirect so existing bookmarks
 * and in-product links continue to work.
 */
export default function CockpitOptimisationsPage() {
  redirect('/cockpit/seo/opportunities/');
}
