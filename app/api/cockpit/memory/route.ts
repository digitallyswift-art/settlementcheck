import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest, verifyCockpitReader } from '@/lib/security/admin-auth';
import { Graph2MemoryService } from '@/lib/agentic-engine/services/graph2-memory-service';
import { GithubEditorialService } from '@/lib/agentic-engine/services/github-editorial-service';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
};

export async function GET(req: NextRequest) {
  const { error: authError } = await verifyCockpitReader(req);
  if (authError) return authError;

  try {
    const [memoryDetails, digestPrs] = await Promise.all([
      Promise.resolve(Graph2MemoryService.readMemoryFileDetails()),
      GithubEditorialService.listMemoryDigestPrs(),
    ]);

    return NextResponse.json(
      {
        success: true,
        ...memoryDetails,
        digestPrs,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error('[Cockpit Memory API] Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load Karpathy memory vault.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
  const authError = await verifyAdminRequest(req);
  if (authError) return authError;

  try {
    const body = (await req.json().catch(() => ({}))) as {
      action?: 'merge_digest' | 'reject_digest';
      prNumber?: number;
    };
    const prNumber = Number(body.prNumber);
    if (!Number.isInteger(prNumber) || prNumber <= 0) {
      return NextResponse.json(
        { success: false, error: 'Missing valid PR number.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (body.action === 'merge_digest') {
      const res = await GithubEditorialService.approveAndPublishPr(prNumber, `memory-digest-${prNumber}`);
      if (!res.ok) {
        return NextResponse.json(
          { success: false, error: res.error || 'Could not merge memory digest PR.' },
          { status: res.statusCode || 502, headers: NO_STORE_HEADERS }
        );
      }
      return NextResponse.json(
        { success: true, message: `Merged memory digest PR #${prNumber} into main.` },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (body.action === 'reject_digest') {
      const res = await GithubEditorialService.rejectPr(prNumber);
      if (!res.ok) {
        return NextResponse.json(
          { success: false, error: res.error || 'Could not close memory digest PR.' },
          { status: res.statusCode || 502, headers: NO_STORE_HEADERS }
        );
      }
      return NextResponse.json(
        { success: true, message: `Closed memory digest PR #${prNumber}.` },
        { headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: false, error: 'Unsupported action.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error('[Cockpit Memory API POST] Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Memory action failed.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
