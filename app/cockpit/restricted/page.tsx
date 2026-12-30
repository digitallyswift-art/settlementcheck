import Link from 'next/link';

/** Shown to read-only viewers in place of pages that hold personal or firm records. */
export default function CockpitRestrictedPage() {
  return (
    <section className="rounded-lg border border-rule bg-card p-6 space-y-3 max-w-xl">
      <h1 className="font-serif text-2xl font-bold text-ink">This page is for the owner only</h1>
      <p className="text-sm text-muted">
        It holds personal details or records about firms, so read-only access does not include it.
        You can still see how each part works on its Workflow page.
      </p>
      <Link href="/cockpit/map/" className="inline-block text-sm font-semibold text-coral-ink underline">
        See the system map
      </Link>
    </section>
  );
}
