import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/security/admin-auth';
import { supabase } from '@/lib/supabase';
import type { ApiResponse, LeadDetail } from '@/lib/leads/crm-types';
import { loadCrmLead } from '@/lib/leads/crm-loader';
import { resolvePartnerFirm } from '@/lib/leads/partner-firm';
import { buildLeadDetail } from '@/lib/leads/lead-detail-view';
import {
  DUPLICATE_WINDOW_DAYS,
  findDuplicateLeads,
  normalizeEmail,
  normalizeUkPhone,
  type DuplicateCandidate,
} from '@/lib/leads/duplicate-check';
import { LEAD_ID_RE } from '@/lib/leads/record-handoff';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
};

function fail(error: string, status: number) {
  const body: ApiResponse<LeadDetail> = { success: false, error };
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const authError = await verifyAdminRequest(req);
  if (authError) return authError;

  const id = String(params?.id || '');
  if (!LEAD_ID_RE.test(id)) return fail('That is not a valid lead ID.', 400);

  try {
    const loaded = await loadCrmLead(supabase, id);
    if (!loaded) return fail('No lead found with this ID.', 404);

    let partnerFirm: { panelFirmId: string | null; firmName: string | null } | null = null;
    let partnerLookupError: string | null = null;
    if (loaded.lead.partner_id && loaded.lead.partner_id.trim()) {
      const partner = await resolvePartnerFirm(supabase, loaded.lead.partner_id);
      if (partner.ok) partnerFirm = partner.firm;
      else {
        partnerLookupError = partner.message;
        console.error('[Cockpit Leads API] Partner lookup failed for lead', id, partner.message);
      }
    }

    const panel = await supabase
      .from('solicitor_panel')
      .select('id, firm_name')
      .eq('status', 'active')
      .order('firm_name')
      .limit(200);
    if (panel.error) {
      console.error('[Cockpit Leads API] Panel lookup failed:', panel.error.message);
      return fail(`Could not load the panel firms: ${panel.error.message}`, 500);
    }
    const panelFirms = (panel.data ?? []).map((r) => ({
      id: String(r.id),
      firmName: String(r.firm_name ?? ''),
    }));

    // 30-day duplicate check on normalised email or UK phone (non-blocking).
    let duplicates: ReturnType<typeof findDuplicateLeads> = [];
    const leadCreatedMs = Date.parse(loaded.lead.created_at);
    const hasEmailOrPhone = Boolean(normalizeEmail(loaded.lead.email) || normalizeUkPhone(loaded.lead.phone));
    if (
      !Number.isNaN(leadCreatedMs) &&
      hasEmailOrPhone &&
      loaded.lead.closed_reason !== 'erased' &&
      loaded.lead.benchmark_data?.is_test !== true
    ) {
      const windowMs = DUPLICATE_WINDOW_DAYS * 24 * 60 * 60 * 1000;
      const fromIso = new Date(leadCreatedMs - windowMs).toISOString();
      const toIso = new Date(leadCreatedMs + windowMs).toISOString();
      const candRes = await supabase
        .from('leads')
        .select('id, created_at, email, phone, closed_reason, benchmark_data')
        .neq('id', id)
        .gte('created_at', fromIso)
        .lte('created_at', toIso)
        .limit(500);
      if (!candRes.error && Array.isArray(candRes.data)) {
        duplicates = findDuplicateLeads(
          loaded.lead,
          candRes.data as unknown as DuplicateCandidate[],
          DUPLICATE_WINDOW_DAYS
        );
      } else if (candRes.error) {
        console.error('[Cockpit Leads API] Duplicate check failed for lead', id, candRes.error.message);
      }
    }

    const detail = buildLeadDetail({
      lead: loaded.lead,
      claims: loaded.claims,
      events: loaded.events,
      now: new Date(),
      partnerFirm,
      partnerLookupError,
      panelFirms,
      duplicates,
    });
    const body: ApiResponse<LeadDetail> = { success: true, data: detail };
    return NextResponse.json(body, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error('[Cockpit Leads API] Detail failed for lead', id, err instanceof Error ? err.message : 'unknown error');
    return fail(err instanceof Error && err.message ? err.message : 'Could not load this lead.', 500);
  }
}
