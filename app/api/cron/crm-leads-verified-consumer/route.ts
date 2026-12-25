/**
 * Consumer cron — drains pending leads.verified handshakes (Leads → CRM).
 * Confirms a firm has each enquiry or flags it for a person. Flagged enquiries are emailed to operations.
 */

import { NextRequest, NextResponse } from 'next/server';
import { constantTimeEqual } from '@/lib/security/otp-tokens';
import { cleanEnv } from '@/lib/security/admin-auth';
import { CrmLeadsVerifiedConsumer } from '@/lib/agentic-engine/workers/crm-leads-verified-consumer-worker';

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

  const report = await CrmLeadsVerifiedConsumer.run(25);
  // A non-2xx status fails the scheduled run, so errors are seen.
  const success = report.errors.length === 0;
  return NextResponse.json({ success, report }, { status: success ? 200 : 500 });
}

export async function GET(req: NextRequest) {
  return handle(req);
}
export async function POST(req: NextRequest) {
  return handle(req);
}
