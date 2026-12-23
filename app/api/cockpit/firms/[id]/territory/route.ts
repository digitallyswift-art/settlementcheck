import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/security/admin-auth';
import { supabase } from '@/lib/supabase';
import { emitHandshake } from '@/lib/cockpit/handshakes';
import type { ApiResponse } from '@/lib/crm/crm-types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0' };

interface TerritoryUpdate {
  coverageRadiusMiles?: number | null;
  exclusiveOutwardCodes?: string[] | null;
  status?: 'active' | 'paused' | null;
}

interface TerritoryUpdateResult {
  id: string;
  coverage_radius_miles: number | null;
  exclusive_outward_codes: string[] | null;
  status: string;
}

function fail(error: string, status: number) {
  const body: ApiResponse<TerritoryUpdateResult> = { success: false, error };
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

function normaliseOutwardCode(code: string): string | null {
  const trimmed = code.trim().toUpperCase();
  if (!/^[A-Z]{1,2}[0-9][A-Z0-9]?$/.test(trimmed)) return null;
  return trimmed;
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  const authError = await verifyAdminRequest(req);
  if (authError) return authError;

  const firmId = params.id;
  if (!firmId) return fail('Missing firm id.', 400);

  let body: TerritoryUpdate;
  try {
    body = (await req.json()) as TerritoryUpdate;
  } catch {
    return fail('Request body is not valid JSON.', 400);
  }

  const patch: Record<string, unknown> = {};

  if (body.coverageRadiusMiles !== undefined) {
    if (body.coverageRadiusMiles === null) {
      patch.coverage_radius_miles = null;
    } else if (
      typeof body.coverageRadiusMiles !== 'number' ||
      !Number.isFinite(body.coverageRadiusMiles) ||
      body.coverageRadiusMiles < 0 ||
      body.coverageRadiusMiles > 500
    ) {
      return fail('coverage_radius_miles must be between 0 and 500.', 400);
    } else {
      patch.coverage_radius_miles = Math.round(body.coverageRadiusMiles);
    }
  }

  if (body.exclusiveOutwardCodes !== undefined) {
    if (body.exclusiveOutwardCodes === null) {
      patch.exclusive_outward_codes = null;
    } else if (!Array.isArray(body.exclusiveOutwardCodes)) {
      return fail('exclusive_outward_codes must be an array or null.', 400);
    } else {
      const codes: string[] = [];
      for (const raw of body.exclusiveOutwardCodes) {
        if (typeof raw !== 'string') return fail('Each outward code must be a string.', 400);
        const n = normaliseOutwardCode(raw);
        if (!n) return fail(`Invalid outward code: "${raw}". Use UK outward codes like "SW1" or "M1".`, 400);
        if (!codes.includes(n)) codes.push(n);
      }
      patch.exclusive_outward_codes = codes;
    }
  }

  if (body.status !== undefined) {
    if (body.status !== 'active' && body.status !== 'paused' && body.status !== null) {
      return fail('status must be "active", "paused" or null.', 400);
    }
    if (body.status !== null) patch.status = body.status;
  }

  if (Object.keys(patch).length === 0) {
    return fail('No territory fields provided to update.', 400);
  }

  const { data: existing, error: readErr } = await supabase
    .from('solicitor_panel')
    .select('id, coverage_radius_miles, exclusive_outward_codes, status')
    .eq('id', firmId)
    .maybeSingle();
  if (readErr) return fail(`Could not load firm: ${readErr.message}`, 500);
  if (!existing) return fail('Firm not found.', 404);

  const { data, error } = await supabase
    .from('solicitor_panel')
    .update(patch)
    .eq('id', firmId)
    .select('id, coverage_radius_miles, exclusive_outward_codes, status')
    .single();

  if (error || !data) return fail(error?.message ?? 'Update failed.', 500);

  // Emit crm.coverage_changed if coverage or status materially changed.
  try {
    const prevCodes = new Set<string>(existing.exclusive_outward_codes ?? []);
    const nextCodes = new Set<string>(data.exclusive_outward_codes ?? []);
    const added: string[] = [];
    const removed: string[] = [];
    for (const c of nextCodes) if (!prevCodes.has(c)) added.push(c);
    for (const c of prevCodes) if (!nextCodes.has(c)) removed.push(c);

    const statusChanged = existing.status !== data.status;
    const timestamp = new Date().toISOString();

    if (added.length > 0) {
      await emitHandshake({
        kind: 'crm.coverage_changed',
        idempotencyKey: `crm.coverage_changed:${firmId}:added:${timestamp}`,
        payload: { firmId, postcodeAreas: added, newCoverageState: 'added' },
      });
    }
    if (removed.length > 0) {
      await emitHandshake({
        kind: 'crm.coverage_changed',
        idempotencyKey: `crm.coverage_changed:${firmId}:removed:${timestamp}`,
        payload: { firmId, postcodeAreas: removed, newCoverageState: 'removed' },
      });
    }
    if (statusChanged && data.status === 'paused') {
      await emitHandshake({
        kind: 'crm.coverage_changed',
        idempotencyKey: `crm.coverage_changed:${firmId}:paused:${timestamp}`,
        payload: { firmId, postcodeAreas: Array.from(nextCodes), newCoverageState: 'paused' },
      });
    }
  } catch (err) {
    console.error('[CRM Territory API] coverage_changed emit failed', err instanceof Error ? err.message : err);
  }

  const resp: ApiResponse<TerritoryUpdateResult> = { success: true, data: data as TerritoryUpdateResult };
  return NextResponse.json(resp, { headers: NO_STORE_HEADERS });
}
