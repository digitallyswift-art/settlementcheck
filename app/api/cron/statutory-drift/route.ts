import { NextRequest, NextResponse } from 'next/server';
import { runStatutoryDriftCheck } from '@/lib/agentic-engine/workers/statutory-drift-worker';
import { sendStatutoryDriftAlertEmail } from '@/lib/agentic-engine/services/statutory-drift-watcher';
import { constantTimeEqual } from '@/lib/security/otp-tokens';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  return handleStatutoryDrift(req);
}

export async function POST(req: NextRequest) {
  return handleStatutoryDrift(req);
}

async function handleStatutoryDrift(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET;

    if (!cronSecret || !authHeader || !constantTimeEqual(authHeader, `Bearer ${cronSecret}`)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Valid cron authorization required.' },
        { status: 401 },
      );
    }

    const report = await runStatutoryDriftCheck();
    const notification = await sendStatutoryDriftAlertEmail(report);

    return NextResponse.json({
      success: true,
      checkedAt: report.checkedAt,
      hasDrift: report.hasDrift,
      validationErrors: report.validationErrors,
      diffs: report.diffs,
      notification,
      proposed: report.proposed
        ? {
            taxYear: report.proposed.taxYear,
            taxYearLabel: report.proposed.taxYearLabel,
            effectiveDate: report.proposed.effectiveDate,
          }
        : null,
      sources: report.sources.map(({ id, ok, status, lastUpdated, error }) => ({
        id,
        ok,
        status,
        lastUpdated,
        error,
      })),
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Statutory Drift Watcher failed';
    console.error('Statutory Drift cron execution failed:', error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
