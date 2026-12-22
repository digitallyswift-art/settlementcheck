import { NextRequest, NextResponse } from 'next/server'
import { verifyAdminRequest } from '@/lib/security/admin-auth'
import { getAdminActor } from '@/lib/security/admin-actor'
import { supabase } from '@/lib/supabase'
import type { ApiResponse, EraseLeadResponseData } from '@/lib/leads/crm-types'
import { loadCrmLead } from '@/lib/leads/crm-loader'
import { buildLeadDetail } from '@/lib/leads/lead-detail-view'
import { resolvePartnerFirm } from '@/lib/leads/partner-firm'
import { LEAD_ID_RE } from '@/lib/leads/record-handoff'
import { leadReferenceCode } from '@/lib/leads/sar-export'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
}

const MAX_BODY_BYTES = 2 * 1024

function fail(error: string, status: number) {
  const body: ApiResponse<EraseLeadResponseData> = { success: false, error }
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS })
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const authError = await verifyAdminRequest(req);
  if (authError) return authError;

  if (!(req.headers.get('content-type') || '').toLowerCase().includes('application/json')) {
    return fail('Send the request as JSON.', 415)
  }

  const id = String(params?.id || '').trim()
  if (!LEAD_ID_RE.test(id)) return fail('That is not a valid lead ID.', 400)

  let rawBody: string
  try {
    rawBody = await req.text()
  } catch {
    return fail('The request could not be read.', 400)
  }
  if (Buffer.byteLength(rawBody, 'utf8') > MAX_BODY_BYTES) {
    return fail('That request is too large.', 413)
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(rawBody)
  } catch {
    return fail('The request body is not valid JSON.', 400)
  }

  const confirm =
    typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>).confirm
      : null
  if (confirm !== 'ERASE') {
    return fail('Type ERASE in the confirmation field to permanently erase this lead.', 400)
  }

  const actor = getAdminActor(req)

  try {
    // Load the lead BEFORE erasure to capture the Art. 19 firm notification list.
    const before = await loadCrmLead(supabase, id)
    if (!before) return fail('No lead found with this ID.', 404)

    let partnerFirm: { panelFirmId: string | null; firmName: string | null } | null = null
    let partnerLookupError: string | null = null
    const partnerRef = (before.lead.partner_id || '').trim()
    if (partnerRef) {
      const partner = await resolvePartnerFirm(supabase, partnerRef)
      if (partner.ok) partnerFirm = partner.firm
      else partnerLookupError = partner.message
    }

    const beforeDetail = buildLeadDetail({
      lead: before.lead,
      claims: before.claims,
      events: before.events,
      now: new Date(),
      partnerFirm,
      partnerLookupError,
      panelFirms: [],
    })

    const art19NotificationList = {
      firmsWithDetails: beforeDetail.firmsWithDetails,
      firmsWithSummary: beforeDetail.firmsWithSummary,
      partnerFirm: partnerRef
        ? { reference: partnerRef, firmName: partnerFirm?.firmName ?? null }
        : null,
    }

    // Execute atomic GDPR Art. 17 erasure in Postgres.
    const rpcRes = await supabase.rpc('erase_lead_gdpr', {
      p_lead_id: id,
      p_actor: actor,
    })

    if (rpcRes.error) {
      console.error('[Cockpit Erase API] erase_lead_gdpr failed for lead', id, rpcRes.error.message)
      return fail(`Could not erase the lead: ${rpcRes.error.message}`, 500)
    }

    const rpcData = (rpcRes.data ?? {}) as Record<string, unknown>
    const erasedAt =
      typeof rpcData.erased_at === 'string' && rpcData.erased_at
        ? rpcData.erased_at
        : new Date().toISOString()
    const alreadyErased = rpcData.already_erased === true

    // Reload erased lead for updated cockpit state.
    const after = await loadCrmLead(supabase, id)
    if (!after) return fail('Lead erased, but could not reload the record.', 500)

    const panel = await supabase
      .from('solicitor_panel')
      .select('id, firm_name')
      .eq('status', 'active')
      .order('firm_name')
      .limit(200)

    const afterDetail = buildLeadDetail({
      lead: after.lead,
      claims: after.claims,
      events: after.events,
      now: new Date(),
      partnerFirm: null,
      partnerLookupError: null,
      panelFirms: (panel.data ?? []).map((r) => ({ id: String(r.id), firmName: String(r.firm_name ?? '') })),
      duplicates: [],
    })

    const body: ApiResponse<EraseLeadResponseData> = {
      success: true,
      data: {
        leadId: id,
        reference: leadReferenceCode(id),
        erasedAt,
        alreadyErased,
        art19NotificationList,
        detail: afterDetail,
      },
    }
    return NextResponse.json(body, { headers: NO_STORE_HEADERS })
  } catch (err) {
    console.error('[Cockpit Erase API] Error for lead', id, err instanceof Error ? err.message : 'unknown error')
    return fail(err instanceof Error && err.message ? err.message : 'Could not erase this lead.', 500)
  }
}
