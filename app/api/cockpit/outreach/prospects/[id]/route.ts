import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/security/admin-auth';
import { supabase } from '@/lib/supabase';
import type { LeadsSupplyGapPayload } from '@/lib/cockpit/handshakes/contracts';

export const dynamic = 'force-dynamic';

export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  const authError = await verifyAdminRequest(_request);
  if (authError) return authError;
  const prospectId = params.id;

  const { data: prospect, error: prospectError } = await supabase
    .from('outreach_prospects')
    .select(
      'id, firm_name, sra_number, stage, postcode_areas, practice_areas, fit_score, fit_score_breakdown, contact_email, updated_at'
    )
    .eq('id', prospectId)
    .maybeSingle();
  if (prospectError) {
    console.error('[cockpit/outreach/prospects/[id]] query error', prospectError);
    return NextResponse.json({ error: 'query failed' }, { status: 500 });
  }
  if (!prospect) {
    return NextResponse.json({ error: 'not found' }, { status: 404 });
  }

  const { data: gapRows } = await supabase
    .from('segment_handshakes')
    .select('payload, status, created_at')
    .eq('kind', 'leads.supply_gap')
    .in('status', ['pending', 'accepted', 'done'])
    .order('created_at', { ascending: false })
    .limit(50);
  const demand_signals = (gapRows ?? [])
    .map((r) => r.payload as unknown as LeadsSupplyGapPayload)
    .filter((p) => prospect.postcode_areas.includes(p.postcodeArea))
    .slice(0, 20);

  const { data: draftRows } = await supabase
    .from('outreach_messages')
    .select(
      'id, subject, body, send_status, feature_flag_state, compliance_report, created_at'
    )
    .eq('prospect_id', prospectId)
    .eq('direction', 'outbound')
    .order('created_at', { ascending: false })
    .limit(1);
  const draft = (draftRows ?? [])[0] ?? null;

  return NextResponse.json({
    ...prospect,
    demand_signals,
    draft,
  });
}
