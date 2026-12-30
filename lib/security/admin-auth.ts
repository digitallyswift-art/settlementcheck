import { NextRequest, NextResponse } from 'next/server';
import { canCallCockpitApi, type CockpitRole } from '@/lib/security/cockpit-access';
import { cleanEnv, resolveCockpitIdentity } from '@/lib/security/cockpit-identity';

export { cleanEnv };

const unauthorized = () =>
  NextResponse.json(
    { success: false, error: 'Unauthorized: Valid authentication token required.' },
    { status: 401 }
  );

/**
 * Admin only. Returns null when allowed, or the error response to send back.
 * Use on anything that changes data or returns enquiries, firms or prospects.
 */
export async function verifyAdminRequest(req: NextRequest): Promise<NextResponse | null> {
  const { authenticated, role } = await resolveCockpitIdentity(req);
  if (!authenticated) return unauthorized();
  if (role !== 'admin') {
    return NextResponse.json(
      { success: false, error: 'Forbidden: Administrator privileges required.' },
      { status: 403 }
    );
  }
  return null;
}

/**
 * Admins, and viewers where the policy in cockpit-access.ts allows it. Returns the role so the
 * route can leave out record-level data for viewers.
 */
export async function verifyCockpitReader(
  req: NextRequest
): Promise<{ error: NextResponse; role: null } | { error: null; role: CockpitRole }> {
  const { authenticated, role } = await resolveCockpitIdentity(req);
  if (!authenticated) return { error: unauthorized(), role: null };
  if (!role || !canCallCockpitApi(role, req.method, req.nextUrl.pathname, req.nextUrl.searchParams)) {
    return {
      error: NextResponse.json({ success: false, error: 'Forbidden: no access to this.' }, { status: 403 }),
      role: null,
    };
  }
  return { error: null, role };
}
