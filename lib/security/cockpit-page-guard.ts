import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { NextRequest } from 'next/server';
import { resolveCockpitIdentity } from '@/lib/security/cockpit-identity';

/**
 * Call first in any cockpit page that loads records on the server. The middleware already blocks
 * these pages; this is the second check, next to the data, in case that is ever misconfigured.
 */
export async function requireAdminPage(): Promise<void> {
  const req = new NextRequest('https://settlementcheck.co.uk/cockpit/', { headers: new Headers(headers()) });
  const { role } = await resolveCockpitIdentity(req);
  if (role !== 'admin') notFound();
}
