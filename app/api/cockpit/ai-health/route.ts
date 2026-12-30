import { NextRequest, NextResponse } from 'next/server';
import { verifyCockpitReader } from '@/lib/security/admin-auth';
import { checkAllAiProvidersHealth } from '@/lib/ai/model-registry';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
};

/**
 * GET /api/cockpit/ai-health/
 * Runs free, 0-token metadata lookups against Gemini, Anthropic, and OpenAI
 * to confirm configured model IDs are live (not retired) and API keys are valid.
 */
export async function GET(req: NextRequest) {
  const { error: authError } = await verifyCockpitReader(req);
  if (authError) return authError;

  try {
    const report = await checkAllAiProvidersHealth();
    return NextResponse.json(
      {
        success: true,
        report,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    console.error('[Cockpit AI Health API] Error:', err);
    return NextResponse.json(
      {
        success: false,
        error: err?.message || 'Failed to check AI provider health.',
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
