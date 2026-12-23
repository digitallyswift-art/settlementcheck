import { redirect } from 'next/navigation';

export const metadata = { robots: { index: false, follow: false } };

/**
 * Legacy learnings route. The outcomes ledger, degradation watchdog and
 * launch-cohort tracker are all SEO-owned, so the whole page redirects to
 * /cockpit/seo/outcomes/. If a Content-only learnings view is ever needed
 * (Loop 1 per-draft compliance only), the Content worker adds
 * /cockpit/content/learnings/ in Phase 2.
 */
export default function CockpitLearningsPage() {
  redirect('/cockpit/seo/outcomes/');
}
