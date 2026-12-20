import { NextRequest, NextResponse } from 'next/server'
import { verifyAdminRequest } from '@/lib/security/admin-auth'
import { getAdminActor } from '@/lib/security/admin-actor'
import { supabase } from '@/lib/supabase'
import {
  ACCEPTED_STATUS_LIST,
  type ApiResponse,
} from '@/lib/leads/crm-types'
import { loadCrmLead } from '@/lib/leads/crm-loader'
import { insertLeadEvent } from '@/lib/leads/lead-events'
import { claimFirmLabel } from '@/lib/leads/lead-stage'
import { resolvePartnerFirm } from '@/lib/leads/partner-firm'
import { LEAD_ID_RE } from '@/lib/leads/record-handoff'
import {
  buildSarExportBundle,
  type SarEmailCaptureRow,
  type SarExportBundle,
  type SarOtpCodeRow,
  type SarWaitlistRow,
} from '@/lib/leads/sar-export'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
}

function fail(error: string, status: number) {
  const body: ApiResponse<SarExportBundle> = { success: false, error }
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS })
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const authError = await verifyAdminRequest(req);
  if (authError) return authError;

  const id = String(params?.id || '').trim()
  if (!LEAD_ID_RE.test(id)) return fail('That is not a valid lead ID.', 400)

  const actor = getAdminActor(req)
  const now = new Date()

  try {
    const loaded = await loadCrmLead(supabase, id)
    if (!loaded) return fail('No lead found with this ID.', 404)

    const { lead, claims, events } = loaded
    if (lead.closed_reason === 'erased') {
      return fail('This lead has already been erased. No personal data remains to export.', 409)
    }

    const emailLower = (lead.email || '').trim().toLowerCase()

    // Related email_captures (optional, by lowercase email)
    let emailCaptures: SarEmailCaptureRow[] = []
    if (emailLower) {
      const capRes = await supabase
        .from('email_captures')
        .select(
          'id, created_at, email, salary, years_service, months_service, age, offer_amount, reason, discrimination, contractual_notice, verdict, minimum, typical_low, typical_high, estimated_net, jurisdiction'
        )
        .ilike('email', emailLower)
        .order('created_at', { ascending: true })
        .limit(100)
      if (!capRes.error && Array.isArray(capRes.data)) {
        emailCaptures = (capRes.data as unknown as SarEmailCaptureRow[]).filter(
          (r) => (r.email || '').trim().toLowerCase() === emailLower
        )
      }
    }

    // Related otp_codes (explicitly omitting `code`)
    let otpCodes: SarOtpCodeRow[] = []
    if (emailLower) {
      const otpRes = await supabase
        .from('otp_codes')
        .select('id, email, form_type, expires_at, attempts, used, created_at')
        .ilike('email', emailLower)
        .order('created_at', { ascending: true })
        .limit(100)
      if (!otpRes.error && Array.isArray(otpRes.data)) {
        otpCodes = (otpRes.data as unknown as SarOtpCodeRow[]).filter(
          (r) => (r.email || '').trim().toLowerCase() === emailLower
        )
      }
    }

    // Related employee_waitlist (gracefully tolerated if table absent)
    let employeeWaitlist: SarWaitlistRow[] = []
    if (emailLower) {
      const waitRes = await supabase
        .from('employee_waitlist')
        .select('id, email, verified_at, created_at')
        .ilike('email', emailLower)
        .order('created_at', { ascending: true })
        .limit(100)
      if (!waitRes.error && Array.isArray(waitRes.data)) {
        employeeWaitlist = (waitRes.data as unknown as SarWaitlistRow[]).filter(
          (r) => (r.email || '').trim().toLowerCase() === emailLower
        )
      }
    }

    // Resolve recipient lists (Art. 15(1)(c))
    const accepted = claims.filter((c) => (ACCEPTED_STATUS_LIST as readonly string[]).includes(c.status))
    const firmsWithDetails = Array.from(new Set(accepted.map(claimFirmLabel)))
    const detailsSet = new Set(firmsWithDetails.map((f) => f.toLowerCase()))

    const summarySet = new Set<string>()
    for (const c of claims) {
      const label = claimFirmLabel(c)
      if (label && label !== 'Firm not recorded' && !detailsSet.has(label.toLowerCase())) {
        summarySet.add(label)
      }
    }
    for (const e of events) {
      if (e.firm_name && e.firm_name.trim() && !detailsSet.has(e.firm_name.trim().toLowerCase())) {
        summarySet.add(e.firm_name.trim())
      }
    }
    const firmsWithSummary = Array.from(summarySet)

    let partnerFirm: { reference: string; firmName: string | null } | null = null
    if (lead.partner_id && lead.partner_id.trim()) {
      const resolved = await resolvePartnerFirm(supabase, lead.partner_id)
      partnerFirm = {
        reference: lead.partner_id.trim(),
        firmName: resolved.ok ? resolved.firm.firmName : null,
      }
    }

    const bundle = buildSarExportBundle({
      lead,
      claims,
      events,
      emailCaptures,
      otpCodes,
      employeeWaitlist,
      firmsWithDetails,
      firmsWithSummary,
      partnerFirm,
      exportedAt: now,
    })

    // Log sar_exported event with zero PII
    const logRes = await insertLeadEvent(supabase, {
      lead_id: id,
      type: 'sar_exported',
      actor,
      details: {
        format: 'json',
        record_counts: {
          claims: bundle.claims.length,
          events: bundle.events.length,
          email_captures: bundle.emailCaptures.length,
          otp_codes: bundle.otpCodes.length,
          employee_waitlist: bundle.employeeWaitlist.length,
        },
      },
    })
    if (!logRes.ok) {
      console.error('[Cockpit SAR Export API] Failed to log sar_exported event for lead', id, logRes.message)
      return fail(`Could not record the SAR export audit entry: ${logRes.message}`, 500)
    }

    const body: ApiResponse<SarExportBundle> = { success: true, data: bundle }
    return NextResponse.json(body, { headers: NO_STORE_HEADERS })
  } catch (err) {
    console.error('[Cockpit SAR Export API] Export failed for lead', id, err instanceof Error ? err.message : 'unknown error')
    return fail(err instanceof Error && err.message ? err.message : 'Could not export SAR bundle.', 500)
  }
}
