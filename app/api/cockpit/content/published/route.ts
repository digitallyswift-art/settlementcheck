/**
 * Content segment · published guides API.
 *
 * Returns shipped guides from seo_launch_cohorts with Day 0 baseline
 * status, powering /cockpit/content/published/. Read-only.
 */

import { NextRequest, NextResponse } from 'next/server';
import { verifyCockpitReader } from '@/lib/security/admin-auth';
import { SeoStorageService } from '@/lib/agentic-engine/services/seo-storage-service';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
};

export async function GET(req: NextRequest) {
  const { error: authError } = await verifyCockpitReader(req);
  if (authError) return authError;

  try {
    const url = new URL(req.url);
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(url.searchParams.get('limit') || '30', 10) || 30),
    );
    const cohorts = await SeoStorageService.fetchLaunchCohorts(limit);
    return NextResponse.json(
      { success: true, cohorts },
      { headers: NO_STORE_HEADERS },
    );
  } catch (err: any) {
    console.error('[content/published] fetch failed:', err);
    return NextResponse.json(
      { success: false, cohorts: [], error: err?.message || 'Failed to load published guides.' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
