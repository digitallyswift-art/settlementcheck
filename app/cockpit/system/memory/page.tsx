import { redirect } from 'next/navigation';

export const metadata = { robots: { index: false, follow: false } };

/**
 * /cockpit/system/memory/ is the new home for the Memory Vault.
 * Until the existing /cockpit/memory/ page is moved in Phase 2 (System worker),
 * send visitors to the current location so no link breaks mid-restructure.
 */
export default function SystemMemoryPage(): never {
  redirect('/cockpit/memory/');
}
