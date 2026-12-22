import { NextRequest, NextResponse } from 'next/server'
import { verifyAdminRequest } from '@/lib/security/admin-auth'
import { supabase } from '@/lib/supabase'
import type { ApiResponse } from '@/lib/leads/crm-types'
import {
  PANEL_FIRM_COLUMNS,
  evaluateFirmComplianceAlerts,
  parseCompliancePatch,
  type ComplianceAlert,
  type PanelFirmRow,
} from '@/lib/leads/firm-metrics'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_BODY_BYTES = 4 * 1024

interface CompliancePatchResponseData {
  id: string
  firmName: string
  compliance: {
    sraCheckedAt: string | null
    piiExpiryDate: string | null
    termsVersion: string | null
    termsSignedAt: string | null
  }
  alerts: ComplianceAlert[]
}

function fail(error: string, status: number) {
  const body: ApiResponse<CompliancePatchResponseData> = { success: false, error }
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS })
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const authError = await verifyAdminRequest(req);
  if (authError) return authError;

  if (!(req.headers.get('content-type') || '').toLowerCase().includes('application/json')) {
    return fail('Send the request as JSON.', 415)
  }

  const id = String(params?.id || '').trim()
  if (!UUID_RE.test(id)) return fail('That is not a valid firm ID.', 400)

  let rawBody: string
  try {
    rawBody = await req.text()
  } catch {
    return fail('The request could not be read.', 400)
  }
  if (Buffer.byteLength(rawBody, 'utf8') > MAX_BODY_BYTES) {
    return fail('That request is too large.', 413)
  }

  let json: unknown
  try {
    json = JSON.parse(rawBody)
  } catch {
    return fail('The request body is not valid JSON.', 400)
  }

  const parsed = parseCompliancePatch(json)
  if (!parsed.ok) return fail(parsed.message, 400)

  try {
    const upd = await supabase
      .from('solicitor_panel')
      .update(parsed.patch)
      .eq('id', id)
      .select(PANEL_FIRM_COLUMNS)
      .maybeSingle()

    if (upd.error) {
      console.error('[Cockpit Firms Compliance API] Update failed for firm', id, upd.error.message)
      return fail(`Could not update compliance fields: ${upd.error.message}`, 500)
    }
    if (!upd.data) return fail('No panel firm found with this ID.', 404)

    const row = upd.data as unknown as PanelFirmRow
    const alerts = evaluateFirmComplianceAlerts(row, new Date())
    const body: ApiResponse<CompliancePatchResponseData> = {
      success: true,
      data: {
        id: row.id,
        firmName: row.firm_name,
        compliance: {
          sraCheckedAt: row.sra_checked_at || row.sra_last_verified_at || null,
          piiExpiryDate: row.pii_expiry_date,
          termsVersion: row.terms_version,
          termsSignedAt: row.terms_signed_at,
        },
        alerts,
      },
    }
    return NextResponse.json(body, { headers: NO_STORE_HEADERS })
  } catch (err) {
    console.error('[Cockpit Firms Compliance API] Error for firm', id, err instanceof Error ? err.message : 'unknown error')
    return fail(err instanceof Error && err.message ? err.message : 'Could not update compliance fields.', 500)
  }
}
