/**
 * Consumer cron: drains pending seo.gap_topic messages (SEO to Content).
 * Makes sure each missing topic is in the guide queue. It only adds topics, never changes one.
 * Add ?dryRun=1 to see what a run would do without claiming or changing anything.
 */

import { NextRequest, NextResponse } from 'next/server';
import { constantTimeEqual } from '@/lib/security/otp-tokens';
import { cleanEnv } from '@/lib/security/admin-auth';
import { consumeSeoGapTopics } from '@/lib/agentic-engine/workers/seo-gap-topic-consumer-worker';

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
    const report = await consumeSeoGapTopics({ maxBatch: 25, dryRun });
    // A non-2xx status fails the scheduled run, so errors are seen.
    const success = report.errors.length === 0;
    return NextResponse.json({ success, report }, { status: success ? 200 : 500 });
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error('[seo.gap_topic consumer] run failed:', error);
    return NextResponse.json({ success: false, error }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  return handle(req);
}
export async function POST(req: NextRequest) {
  return handle(req);
}
