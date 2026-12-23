/**
 * Consumer cron — drains pending leads.supply_gap and crm.coverage_changed
 * handshakes addressed to the Outreach segment. Updates outreach_prospects
 * fit_score / holds; marks each handshake done or rejected.
 *
 * Direction: Leads → Outreach (supply_gap), CRM → Outreach (coverage_changed).
 * The handshake payload carries counts and postcode areas only; no PII.
 */

import { NextRequest, NextResponse } from 'next/server';
import { constantTimeEqual } from '@/lib/security/otp-tokens';
import { cleanEnv } from '@/lib/security/admin-auth';
import { outreachHandshakeConsumer } from '@/lib/agentic-engine/workers/outreach-handshake-consumer-worker';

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

  const report = await outreachHandshakeConsumer.run(25);
  return NextResponse.json({ success: true, report });
}

export async function GET(req: NextRequest) {
  return handle(req);
}
export async function POST(req: NextRequest) {
  return handle(req);
}
