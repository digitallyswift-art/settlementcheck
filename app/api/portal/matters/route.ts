import { INTRODUCTIONS_OPEN } from '@/lib/introductions'
import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { verifyPortalFirmRequest } from '@/lib/security/portal-auth'
import {
  buildPortalMatterView,
  type PortalMatterView,
  type RawPortalClaim,
  type RawPortalLead,
} from '@/lib/leads/portal-matter-view'

export const dynamic = 'force-dynamic'

// claim_token is deliberately omitted from every portal list query.
const PORTAL_CLAIM_SELECT =
  'id, dossier_id, lead_id, panel_firm_id, status, locked_at, expires_at, claimed_at, notes, created_at'

const PORTAL_LEAD_SELECT =
  'id, created_at, first_name, email, phone, postcode, postcode_region, salary, age, months_service, years_service, ' +
  'offer_amount, reason, discrimination, discrimination_flag, benchmark_data, source_url, closed_at, closed_reason, ' +
  'no_match_email_sent_at, outcome, outcome_at'

export async function GET(req: NextRequest) {
  try {
    const firm = await verifyPortalFirmRequest(req)
    if (!firm) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Active partner firm session required.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    // Strict tenant isolation: only return claims assigned to this firm's verified panel_firm_id.
    const { data: claimRows, error: claimsErr } = await supabase
      .from('lead_claims')
      .select(PORTAL_CLAIM_SELECT)
      .eq('panel_firm_id', firm.firmId)
      .order('created_at', { ascending: false })
      .limit(200)

    if (claimsErr) {
      console.error('Portal matters: lead_claims query failed:', claimsErr.message)
      return NextResponse.json(
        { success: false, error: 'Failed to load assigned matters.' },
        { status: 500, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const claims = (claimRows ?? []) as RawPortalClaim[]
    const leadIds = Array.from(
      new Set(claims.map((c) => c.lead_id).filter((id): id is string => typeof id === 'string' && id.length > 0))
    )

    if (leadIds.length === 0) {
      return NextResponse.json(
        { success: true, matters: [] as PortalMatterView[], firmId: firm.firmId },
        { status: 200, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const [leadsRes, eventsRes] = await Promise.all([
      supabase.from('leads').select(PORTAL_LEAD_SELECT).in('id', leadIds),
      supabase
        .from('lead_events')
        .select('lead_id, type, details, created_at')
        .in('lead_id', leadIds)
        .eq('panel_firm_id', firm.firmId)
        .order('created_at', { ascending: true }),
    ])

    if (leadsRes.error) {
      console.error('Portal matters: leads query failed:', leadsRes.error.message)
      return NextResponse.json(
        { success: false, error: 'Failed to load matter details.' },
        { status: 500, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    if (eventsRes.error) {
      console.error('Portal matters: lead_events query failed:', eventsRes.error.message)
      return NextResponse.json(
        { success: false, error: 'Failed to load matter history.' },
        { status: 500, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const leadById = new Map<string, RawPortalLead>()
    for (const row of (leadsRes.data ?? []) as unknown as RawPortalLead[]) {
      leadById.set(row.id, row)
    }

    const eventsByLead = new Map<string, Array<{ type: string; details?: Record<string, unknown> }>>()
    for (const ev of (eventsRes.data ?? []) as Array<{
      lead_id: string
      type: string
      details?: Record<string, unknown>
    }>) {
      const list = eventsByLead.get(ev.lead_id) ?? []
      list.push(ev)
      eventsByLead.set(ev.lead_id, list)
    }

    const now = new Date()
    const matters: PortalMatterView[] = []

    for (const claim of claims) {
      if (!claim.lead_id) continue
      if (!INTRODUCTIONS_OPEN && (claim.status === 'locked' || claim.status === 'offered')) continue
      const lead = leadById.get(claim.lead_id)
      if (!lead) continue
      const built = buildPortalMatterView(claim, lead, eventsByLead.get(lead.id) ?? [], now)
      if (built.ok) {
        matters.push(built.matter)
      } else {
        console.warn('Portal matters: omitted matter due to privacy/lifecycle guard:', claim.dossier_id, built.reason)
      }
    }

    return NextResponse.json(
      {
        success: true,
        matters,
        firmId: firm.firmId,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (err) {
    console.error('Portal matters endpoint error:', err)
    return NextResponse.json(
      { success: false, error: 'Failed to load assigned matters.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    )
  }
}
