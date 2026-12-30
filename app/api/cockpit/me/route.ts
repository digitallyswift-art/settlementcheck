/** GET /api/cockpit/me/ - the signed-in person's cockpit role. The sign-in screen asks this. */
import { NextRequest, NextResponse } from 'next/server';
import { verifyCockpitReader } from '@/lib/security/admin-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { error, role } = await verifyCockpitReader(req);
  if (error) return error;
  return NextResponse.json({ role }, { headers: { 'Cache-Control': 'no-store' } });
}
