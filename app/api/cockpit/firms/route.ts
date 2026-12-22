import { NextRequest, NextResponse } from 'next/server'
import { verifyAdminRequest } from '@/lib/security/admin-auth'
import { supabase } from '@/lib/supabase'
import {
  LEAD_CLAIM_COLUMNS,
  type ApiResponse,
  type LeadClaimRow,
  type LeadEventRow,
} from '@/lib/leads/crm-types'
import { normaliseClaimRow } from '@/lib/leads/crm-loader'
import { fetchAllPaged } from '@/lib/leads/paged-fetch'
import {
  PANEL_FIRM_COLUMNS,
  buildFirmsDirectory,
  type FirmsDirectoryResponseData,
  type PanelFirmRow,
} from '@/lib/leads/firm-metrics'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
}

function fail(error: string, status: number) {
  const body: ApiResponse<FirmsDirectoryResponseData> = { success: false, error }
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS })
}

export async function GET(req: NextRequest) {
  const authError = await verifyAdminRequest(req);
  if (authError) return authError;

  try {
    const firmsResult = await fetchAllPaged<PanelFirmRow>(async (from, to) => {
      const res = await supabase
        .from('solicitor_panel')
        .select(PANEL_FIRM_COLUMNS)
        .order('firm_name', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to)
      return { data: res.data as unknown as PanelFirmRow[] | null, error: res.error }
    })

    const claimsResult = await fetchAllPaged<unknown>(async (from, to) => {
      const res = await supabase
        .from('lead_claims')
        .select(LEAD_CLAIM_COLUMNS)
        .not('panel_firm_id', 'is', null)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to)
      return { data: res.data as unknown[] | null, error: res.error }
    })
    const claims: LeadClaimRow[] = claimsResult.rows.map(normaliseClaimRow)

    const declineEventsResult = await fetchAllPaged<Pick<LeadEventRow, 'panel_firm_id' | 'type' | 'details'>>(
      async (from, to) => {
        const res = await supabase
          .from('lead_events')
          .select('panel_firm_id, type, details')
          .eq('type', 'firm_declined')
          .not('panel_firm_id', 'is', null)
          .order('created_at', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to)
        return {
          data: res.data as unknown as Pick<LeadEventRow, 'panel_firm_id' | 'type' | 'details'>[] | null,
          error: res.error,
        }
      }
    )

    // Exclude test leads from per-firm metrics so sandbox trials never skew live performance figures.
    const testLeadsRes = await fetchAllPaged<{ id: string }>(async (from, to) => {
      const res = await supabase
        .from('leads')
        .select('id')
        .contains('benchmark_data', { is_test: true })
        .order('id', { ascending: true })
        .range(from, to)
      return { data: res.data as unknown as { id: string }[] | null, error: res.error }
    })
    const testLeadIds = new Set(testLeadsRes.rows.map((r) => r.id))

    const directory = buildFirmsDirectory({
      firms: firmsResult.rows,
      claims,
      declineEvents: declineEventsResult.rows,
      testLeadIds,
      now: new Date(),
    })

    const body: ApiResponse<FirmsDirectoryResponseData> = { success: true, data: directory }
    return NextResponse.json(body, { headers: NO_STORE_HEADERS })
  } catch (err) {
    console.error('[Cockpit Firms API] Load failed:', err instanceof Error ? err.message : 'unknown error')
    return fail(err instanceof Error && err.message ? err.message : 'Could not load panel firms.', 500)
  }
}
