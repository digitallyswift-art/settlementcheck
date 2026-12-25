import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { verifyPortalFirmRequest } from '@/lib/security/portal-auth'
import { insertLeadEvent } from '@/lib/leads/lead-events'
import {
  PORTAL_REFUSALS,
  evaluatePortalStageTransition,
  parsePortalStageRequest,
} from '@/lib/leads/portal-guards'
import {
  buildPortalMatterView,
  type RawPortalClaim,
  type RawPortalLead,
} from '@/lib/leads/portal-matter-view'

export const dynamic = 'force-dynamic'

const PORTAL_CLAIM_SELECT =
  'id, dossier_id, lead_id, panel_firm_id, status, locked_at, expires_at, claimed_at, notes, created_at'

const PORTAL_LEAD_SELECT =
  'id, created_at, first_name, email, phone, postcode, postcode_region, salary, age, months_service, years_service, ' +
  'offer_amount, reason, discrimination, discrimination_flag, benchmark_data, source_url, closed_at, closed_reason, ' +
  'no_match_email_sent_at, outcome, outcome_at'

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const contentType = req.headers.get('content-type') || ''
    if (!contentType.toLowerCase().includes('application/json')) {
      return NextResponse.json(
        { success: false, error: 'Content-Type must be application/json.' },
        { status: 415, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const firm = await verifyPortalFirmRequest(req)
    if (!firm) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Active partner firm session required.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const dossierId = typeof params.id === 'string' ? params.id.trim() : ''
    if (!dossierId || dossierId.length > 200) {
      return NextResponse.json(
        { success: false, error: PORTAL_REFUSALS.NOT_FOUND },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const rawBody = await req.json().catch(() => null)
    const parsed = parsePortalStageRequest(rawBody)
    if (!parsed.ok) {
      return NextResponse.json(
        { success: false, error: parsed.message },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    // Strict tenant isolation: lookup strictly scoped by panel_firm_id = firm.firmId.
    const { data: claimRow, error: claimErr } = await supabase
      .from('lead_claims')
      .select(PORTAL_CLAIM_SELECT)
      .eq('dossier_id', dossierId)
      .eq('panel_firm_id', firm.firmId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (claimErr) {
      console.error('Portal stage: claim lookup failed:', claimErr.message)
      return NextResponse.json(
        { success: false, error: 'Failed to load matter record.' },
        { status: 500, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    if (!claimRow || !claimRow.lead_id) {
      return NextResponse.json(
        { success: false, error: PORTAL_REFUSALS.NOT_FOUND },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const claim = claimRow as RawPortalClaim

    const { data: leadRow, error: leadErr } = await supabase
      .from('leads')
      .select(PORTAL_LEAD_SELECT)
      .eq('id', claim.lead_id)
      .maybeSingle()

    if (leadErr) {
      console.error('Portal stage: lead lookup failed:', leadErr.message)
      return NextResponse.json(
        { success: false, error: 'Failed to load lead record.' },
        { status: 500, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    if (!leadRow) {
      return NextResponse.json(
        { success: false, error: PORTAL_REFUSALS.NOT_FOUND },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const lead = leadRow as unknown as RawPortalLead

    const guard = evaluatePortalStageTransition(parsed.request, {
      claimStatus: claim.status,
      leadClosedAt: lead.closed_at,
      leadNoMatchEmailSentAt: lead.no_match_email_sent_at,
      leadOutcome: lead.outcome ?? null,
    })

    if (!guard.ok) {
      return NextResponse.json(
        { success: false, error: guard.message },
        { status: guard.status, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const { plan } = guard
    const now = new Date()
    const nowIso = now.toISOString()

    // 1. Update lead_claims if status changes
    let updatedClaim: RawPortalClaim = claim
    if (plan.nextClaimStatus && plan.nextClaimStatus !== claim.status) {
      const { data: claimUpdated, error: claimUpdateErr } = await supabase
        .from('lead_claims')
        .update({ status: plan.nextClaimStatus })
        .eq('id', claim.id)
        .eq('panel_firm_id', firm.firmId)
        .eq('status', claim.status)
        .select(PORTAL_CLAIM_SELECT)
        .maybeSingle()

      if (claimUpdateErr) {
        console.error('Portal stage: lead_claims update failed:', claimUpdateErr.message)
        return NextResponse.json(
          { success: false, error: 'Failed to update matter status.' },
          { status: 500, headers: { 'Cache-Control': 'no-store' } }
        )
      }
      if (!claimUpdated) {
        return NextResponse.json(
          { success: false, error: 'This matter changed while you were updating it. Reload and try again.' },
          { status: 409, headers: { 'Cache-Control': 'no-store' } }
        )
      }
      updatedClaim = claimUpdated as RawPortalClaim
    }

    // 2. Update leads.outcome / outcome_at when instructed, completed, or cleared on release
    let updatedLead: RawPortalLead = lead
    if (plan.nextOutcome) {
      const { data: leadUpdated, error: leadUpdateErr } = await supabase
        .from('leads')
        .update({ outcome: plan.nextOutcome, outcome_at: nowIso })
        .eq('id', lead.id)
        .is('closed_at', null)
        .select(PORTAL_LEAD_SELECT)
        .maybeSingle()

      if (leadUpdateErr) {
        console.error('Portal stage: leads outcome update failed:', leadUpdateErr.message)
        return NextResponse.json(
          { success: false, error: 'Failed to record matter outcome.' },
          { status: 500, headers: { 'Cache-Control': 'no-store' } }
        )
      }
      if (leadUpdated) updatedLead = leadUpdated as unknown as RawPortalLead
    } else if (plan.clearOutcome) {
      const { data: leadCleared, error: leadClearErr } = await supabase
        .from('leads')
        .update({ outcome: null, outcome_at: null })
        .eq('id', lead.id)
        .eq('outcome', 'instructed')
        .select(PORTAL_LEAD_SELECT)
        .maybeSingle()

      if (leadClearErr) {
        console.error('Portal stage: leads outcome clear failed:', leadClearErr.message)
      } else if (leadCleared) {
        updatedLead = leadCleared as unknown as RawPortalLead
      }
    }

    // 3. Append add-only audit event to lead_events
    const eventRes = await insertLeadEvent(supabase, {
      lead_id: lead.id,
      type: plan.eventType,
      actor: `firm:${firm.firmId}`,
      panel_firm_id: firm.firmId,
      firm_name: firm.firmName,
      details: {
        ...plan.eventDetails,
        claim_id: claim.id,
        dossier_id: dossierId,
        via: 'portal',
      },
    })

    if (!eventRes.ok) {
      console.error('Portal stage: lead_events insert failed:', eventRes.message)
      return NextResponse.json(
        { success: false, error: 'Stage saved, but failed to record timeline event.', partial: true },
        { status: 500, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    // 4. Reload firm events to return accurate derived view
    const { data: firmEvents } = await supabase
      .from('lead_events')
      .select('type, details')
      .eq('lead_id', lead.id)
      .eq('panel_firm_id', firm.firmId)
      .order('created_at', { ascending: true })

    const rebuilt = buildPortalMatterView(
      updatedClaim,
      updatedLead,
      (firmEvents ?? []) as Array<{ type: string; details?: Record<string, unknown> }>,
      now
    )

    return NextResponse.json(
      {
        success: true,
        matter: rebuilt.ok ? rebuilt.matter : null,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (err) {
    console.error('Portal stage endpoint error:', err)
    return NextResponse.json(
      { success: false, error: 'Failed to update matter stage.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    )
  }
}
