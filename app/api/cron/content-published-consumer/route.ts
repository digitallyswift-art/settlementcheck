/**
 * Consumer cron: drains pending content.published messages (Content to SEO).
 * Checks that each published guide has a launch record, so its search results are tracked.
 * Add ?dryRun=1 to see what a run would do without claiming or changing anything.
 */

import { NextRequest, NextResponse } from 'next/server';
import { constantTimeEqual } from '@/lib/security/otp-tokens';
import { cleanEnv } from '@/lib/security/admin-auth';
import { runSeoHandshakeConsumer } from '@/lib/agentic-engine/workers/seo-handshake-consumer-worker';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

async function handle(req: NextRequest) {
  const authHeader = req.headers.get('authorization');
  const cronSecret = cleanEnv(process.env.CRON_SECRET);
  if (!cronSecret || !authHeader || !constantTimeEqual(authHeader, `Bearer ${cronSecret}`)) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized: Valid cron authorization required.' },
      { status: 401 }
    );
  }

  const dryRun = req.nextUrl.searchParams.get('dryRun') === '1';
  try {
    const report = await runSeoHandshakeConsumer({ kinds: ['content.published'], maxBatch: 25, dryRun });
    // A non-2xx status fails the scheduled run, so errors are seen.
    const success = report.errors.length === 0;
    return NextResponse.json({ success, report }, { status: success ? 200 : 500 });
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error('[content.published consumer] run failed:', error);
    return NextResponse.json({ success: false, error }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  return handle(req);
}
export async function POST(req: NextRequest) {
  return handle(req);
}
