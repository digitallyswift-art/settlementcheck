import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { getSandboxDossierFixture } from '@/lib/portal-sandbox';
import { INTRODUCTIONS_OPEN, introductionsClosedResponse } from '@/lib/introductions';
import { verifyPortalFirmRequest } from '@/lib/security/portal-auth';
import { insertLeadEvent } from '@/lib/leads/lead-events';
import { emitHandshake } from '@/lib/cockpit/handshakes';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { dossierId, claimToken, solicitorEmail, firmId } = body;

    if (!dossierId || typeof dossierId !== 'string') {
      return NextResponse.json(
        { success: false, error: 'Missing required dossierId' },
        { status: 400 }
      );
    }

    const authHeader = req.headers.get('authorization');
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const headerToken = req.headers.get('x-claim-token')?.trim() || '';
    const token = bearerToken || headerToken || (typeof claimToken === 'string' ? claimToken.trim() : '');

    // 0. Isolated Sandbox Mode: short-circuit before any database read or write
    const sandboxFixture = INTRODUCTIONS_OPEN && token ? getSandboxDossierFixture(dossierId, token) : null;
    if (sandboxFixture) {
      return NextResponse.json({
        success: true,
        isDemo: true,
        dossierId,
        status: 'claimed',
        claimedAt: new Date().toISOString(),
        message: 'Sandbox preview: instruction claimed locally (no live matter modified).',
      });
    }

    if (!INTRODUCTIONS_OPEN) return introductionsClosedResponse();

    // Dual-auth: accept either a cryptographic claim_token OR a verified active panel firm session.
    const portalFirm = !token ? await verifyPortalFirmRequest(req) : null;
    if (!token && !portalFirm) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: A valid claim token or active partner session is required.' },
        { status: 401 }
      );
    }

    // 1. Verify claim from database (fail closed on DB errors)
    const claimQuery = supabase
      .from('lead_claims')
      .select('*, solicitor_panel(firm_name)')
      .eq('dossier_id', dossierId);

    const { data: existingClaim, error: lookupError } = token
      ? await claimQuery.eq('claim_token', token).limit(1).maybeSingle()
      : await claimQuery.eq('panel_firm_id', portalFirm!.firmId).order('created_at', { ascending: false }).limit(1).maybeSingle();

    if (lookupError) {
      console.error('Database lead_claims query failed:', lookupError);
      return NextResponse.json(
        { success: false, error: 'Failed to verify matter claim.' },
        { status: 500 }
      );
    }

    // Reject unauthorized requests where no matching claim exists
    if (!existingClaim) {
      return NextResponse.json(
        {
          success: false,
          error: 'Forbidden: Invalid or expired claim token. This matter cannot be claimed.',
        },
        { status: 403 }
      );
    }

    const now = new Date();
    const nowIso = now.toISOString();

    // Reject non-open claims (already claimed, expired, released, etc.).
    // 'offered' is a nationwide offer; 'locked' is an area hold for one firm (lib/leads/claim-hold.ts).
    if (existingClaim.status !== 'locked' && existingClaim.status !== 'offered') {
      if (existingClaim.status === 'expired') {
        return NextResponse.json(
          {
            success: false,
            error: 'EXPIRED',
            message: 'Your firm\'s hold on this matter has ended, so it can no longer be accepted.',
          },
          { status: 410 }
        );
      }
      return NextResponse.json(
        {
          success: false,
          error: 'CONFLICT',
          message: `This matter is already ${existingClaim.status} and cannot be claimed.`,
        },
        { status: 409 }
      );
    }

    // Check if reservation has expired
    const expiresAtMs = existingClaim.expires_at ? new Date(existingClaim.expires_at).getTime() : NaN;
    if (!Number.isFinite(expiresAtMs) || expiresAtMs <= now.getTime()) {
      const { error: expireError } = await supabase
        .from('lead_claims')
        .update({ status: 'expired' })
        .eq('id', existingClaim.id)
        .in('status', ['locked', 'offered']);

      if (expireError) {
        console.error('Failed to mark expired claim:', expireError);
      }

      return NextResponse.json(
        {
          success: false,
          error: 'EXPIRED',
          message:
            existingClaim.status === 'offered'
              ? 'This offer has closed, so the matter can no longer be accepted.'
              : 'Your firm\'s hold on this matter has ended, so it can no longer be accepted.',
        },
        { status: 410 }
      );
    }

    // Refuse if the lead is closed (e.g. consent withdrawn, erased, or day-5 no-match email sent)
    if (existingClaim.lead_id) {
      const { data: leadRow, error: leadError } = await supabase
        .from('leads')
        .select('no_match_email_sent_at, closed_at')
        .eq('id', existingClaim.lead_id)
        .maybeSingle();

      if (leadError) {
        console.error('Claim: lead status lookup failed:', leadError);
        return NextResponse.json(
          { success: false, error: 'Failed to process matter claim.' },
          { status: 500 }
        );
      }
      if (leadRow?.no_match_email_sent_at || leadRow?.closed_at) {
        return NextResponse.json(
          {
            success: false,
            error: 'EXPIRED',
            message: 'This matter has closed, so it can no longer be accepted.',
          },
          { status: 410 }
        );
      }
    }

    // First claim wins: refuse if another firm already holds this matter
    const { data: competingClaims, error: competingError } = await supabase
      .from('lead_claims')
      .select('id')
      .eq('dossier_id', dossierId)
      .eq('status', 'claimed')
      .neq('id', existingClaim.id)
      .limit(1);

    if (competingError) {
      console.error('Competing claim check failed:', competingError);
      return NextResponse.json(
        { success: false, error: 'Failed to process matter claim.' },
        { status: 500 }
      );
    }

    if (competingClaims && competingClaims.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'CONFLICT',
          message: 'This matter has already been claimed by another firm.',
        },
        { status: 409 }
      );
    }

    // 2. Atomically mark as claimed only if still open and unexpired
    const sanitizedNotes =
      typeof solicitorEmail === 'string' && solicitorEmail.trim()
        ? `Claimed by ${solicitorEmail.trim().slice(0, 200)}`
        : undefined;

    const { data: updatedRows, error: updateError } = await supabase
      .from('lead_claims')
      .update({
        status: 'claimed',
        claimed_at: nowIso,
        notes: sanitizedNotes,
      })
      .eq('id', existingClaim.id)
      .in('status', ['locked', 'offered'])
      .gt('expires_at', nowIso)
      .select('id, status, claimed_at');

    if (updateError) {
      if (updateError.code === '23505') {
        return NextResponse.json(
          {
            success: false,
            error: 'CONFLICT',
            message: 'This matter has already been claimed by another firm.',
          },
          { status: 409 }
        );
      }
      console.error('Claim update DB error:', updateError);
      return NextResponse.json(
        { success: false, error: 'Failed to process matter claim.' },
        { status: 500 }
      );
    }

    if (!updatedRows || updatedRows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'EXPIRED_OR_CLAIMED',
          message: 'This matter reservation has expired or was already claimed.',
        },
        { status: 409 }
      );
    }

    // A nationwide offer was accepted: close the other open offers for this matter
    if (existingClaim.status === 'offered') {
      const { error: releaseError } = await supabase
        .from('lead_claims')
        .update({ status: 'released' })
        .eq('dossier_id', dossierId)
        .eq('status', 'offered')
        .neq('id', existingClaim.id);
      if (releaseError) {
        console.error('Failed to release other nationwide offers:', releaseError);
      }
    }

    if (existingClaim.panel_firm_id) {
      // Increment firm claimed count safely (RPC if present, otherwise read-and-update fallback)
      const { error: rpcError } = await supabase.rpc('increment_panel_claimed_count', {
        firm_id: existingClaim.panel_firm_id,
      });
      if (rpcError) {
        const { data: panelRow, error: panelFetchError } = await supabase
          .from('solicitor_panel')
          .select('leads_claimed_count')
          .eq('id', existingClaim.panel_firm_id)
          .maybeSingle();
        if (!panelFetchError && panelRow) {
          const { error: panelUpdateError } = await supabase
            .from('solicitor_panel')
            .update({ leads_claimed_count: (panelRow.leads_claimed_count ?? 0) + 1 })
            .eq('id', existingClaim.panel_firm_id);
          if (panelUpdateError) {
            console.warn('Panel claimed count fallback update failed:', panelUpdateError);
          }
        }
      }
    }

    // Record firm_accepted in the shared add-only CRM timeline (plan 5.1 step 3)
    if (existingClaim.lead_id) {
      const joinedPanel = existingClaim.solicitor_panel as { firm_name?: string } | null | undefined;
      const resolvedFirmName =
        portalFirm?.firmName ||
        (typeof joinedPanel?.firm_name === 'string' ? joinedPanel.firm_name : null) ||
        null;
      const eventActor = existingClaim.panel_firm_id
        ? `firm:${existingClaim.panel_firm_id}`
        : portalFirm
          ? `firm:${portalFirm.firmId}`
          : 'system';

      const eventRes = await insertLeadEvent(supabase, {
        lead_id: existingClaim.lead_id,
        type: 'firm_accepted',
        actor: eventActor,
        panel_firm_id: existingClaim.panel_firm_id ?? portalFirm?.firmId ?? null,
        firm_name: resolvedFirmName,
        details: {
          claim_id: existingClaim.id,
          dossier_id: dossierId,
          via: portalFirm ? 'portal' : 'claim_token',
        },
      });
      if (!eventRes.ok) {
        console.error('Portal claim: failed to write firm_accepted event:', eventRes.message);
      }
    }

    // Emit crm.claim_outcome -> Leads so the cross-segment outbox records the acceptance.
    if (existingClaim.lead_id && (existingClaim.panel_firm_id || portalFirm?.firmId)) {
      try {
        const firmId = (existingClaim.panel_firm_id ?? portalFirm?.firmId)!;
        await emitHandshake({
          kind: 'crm.claim_outcome',
          idempotencyKey: `crm.claim_outcome:${existingClaim.lead_id}:${firmId}:accepted:${nowIso}`,
          payload: {
            leadId: existingClaim.lead_id,
            firmId,
            outcome: 'accepted',
            recordedAt: nowIso,
          },
        });
      } catch (err) {
        console.error('Portal claim: crm.claim_outcome emit failed:', err instanceof Error ? err.message : err);
      }
    }

    return NextResponse.json({
      success: true,
      dossierId,
      status: 'claimed',
      claimedAt: nowIso,
      message: 'Instruction successfully claimed and locked to your firm.',
    });
  } catch (error: any) {
    console.error('Portal claim endpoint error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to process matter claim' },
      { status: 500 }
    );
  }
}
