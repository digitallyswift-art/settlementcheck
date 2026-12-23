import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { verifyAdminRequest } from '@/lib/security/admin-auth';
import { getAdminActor } from '@/lib/security/admin-actor';
import { supabase } from '@/lib/supabase';
import {
  MANUAL_DOSSIER_PREFIX,
  MANUAL_SUMMARY_NOTE_PREFIX,
  type ApiResponse,
  type LeadActionRequest,
  type LeadActionResponseData,
  type LeadEventType,
} from '@/lib/crm/crm-types';
import {
  REFUSALS,
  checkClose,
  checkCreditIssued,
  checkDetailsExported,
  checkFeeRecorded,
  checkFirmAccepted,
  checkFirmCompleted,
  checkFirmContacted,
  checkFirmDeclined,
  checkFirmInstructed,
  checkNote,
  checkReopen,
  checkSetNextAction,
  checkSummarySent,
  parseLeadActionRequest,
  type GuardContext,
  type GuardResult,
} from '@/lib/leads/action-guards';
import { claimHoldExpiresAt, formatHoldEnd } from '@/lib/leads/claim-hold';
import { loadCrmLead } from '@/lib/crm/crm-loader';
import { insertLeadEvent } from '@/lib/leads/lead-events';
import { buildLeadDetail } from '@/lib/leads/lead-detail-view';
import { claimFirmLabel } from '@/lib/leads/lead-stage';
import { resolvePartnerFirm } from '@/lib/crm/partner-firm';
import { LEAD_ID_RE, prepareHandoff, writeHandoff } from '@/lib/leads/record-handoff';
import { emitHandshake } from '@/lib/cockpit/handshakes';
import type { CrmClaimOutcomePayload } from '@/lib/cockpit/handshakes/contracts';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
};

const MAX_BODY_BYTES = 10 * 1024;

function fail(error: string, status: number, partial?: boolean) {
  const body: ApiResponse<LeadActionResponseData> = partial ? { success: false, error, partial: true } : { success: false, error };
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

function guardFail(g: Extract<GuardResult, { ok: false }>) {
  return fail(g.message, g.status);
}

interface FirmChoice {
  firmName: string;
  panelFirmId: string | null;
}

type PanelResolution = { ok: true; firm: FirmChoice } | { ok: false; status: 400 | 500; message: string };

/** Uses the chosen panel firm, or links an exact (case-insensitive) name match only when exactly one firm matches. */
async function resolvePanelFirm(firmName: string, panelFirmId: string | null): Promise<PanelResolution> {
  if (panelFirmId) {
    const res = await supabase.from('solicitor_panel').select('id, firm_name').eq('id', panelFirmId).limit(1);
    if (res.error) return { ok: false, status: 500, message: `Could not look up the panel: ${res.error.message}` };
    const row = res.data && res.data.length > 0 ? res.data[0] : null;
    if (!row) return { ok: false, status: 400, message: REFUSALS.PANEL_FIRM_INVALID };
    return { ok: true, firm: { firmName: String(row.firm_name || firmName), panelFirmId: String(row.id) } };
  }
  // Escape SQL LIKE wildcards plus PostgREST's '*' wildcard, then verify exact case-insensitive match in JS.
  const escaped = firmName.replace(/[%_\\*]/g, (ch) => (ch === '*' ? '' : `\\${ch}`));
  if (!escaped) return { ok: true, firm: { firmName, panelFirmId: null } };
  const res = await supabase
    .from('solicitor_panel')
    .select('id, firm_name')
    .ilike('firm_name', escaped)
    .limit(10);
  if (res.error) return { ok: false, status: 500, message: `Could not look up the panel: ${res.error.message}` };
  const exact = (res.data ?? []).filter(
    (r) => typeof r.firm_name === 'string' && r.firm_name.trim().toLowerCase() === firmName.toLowerCase()
  );
  if (exact.length === 1) {
    return { ok: true, firm: { firmName: String(exact[0].firm_name || firmName), panelFirmId: String(exact[0].id) } };
  }
  return { ok: true, firm: { firmName, panelFirmId: null } };
}

async function loadPartner(partnerId: string | null) {
  if (!partnerId || !partnerId.trim()) return { firm: null, error: null as string | null };
  const partner = await resolvePartnerFirm(supabase, partnerId);
  if (partner.ok) return { firm: partner.firm, error: null as string | null };
  return { firm: null, error: partner.message };
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const authError = await verifyAdminRequest(req);
  if (authError) return authError;

  if (!(req.headers.get('content-type') || '').toLowerCase().includes('application/json')) {
    return fail('Send the request as JSON.', 415);
  }

  const id = String(params?.id || '');
  if (!LEAD_ID_RE.test(id)) return fail('That is not a valid lead ID.', 400);

  let rawBody: string;
  try {
    rawBody = await req.text();
  } catch {
    return fail(REFUSALS.BAD_BODY, 400);
  }
  if (Buffer.byteLength(rawBody, 'utf8') > MAX_BODY_BYTES) return fail('That request is too large.', 413);
  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return fail(REFUSALS.BAD_BODY, 400);
  }
  const parsed = parseLeadActionRequest(json);
  if (!parsed.ok) return fail(parsed.message, 400);
  const request: LeadActionRequest = parsed.request;

  const actor = getAdminActor(req);
  const now = new Date();

  try {
    const loaded = await loadCrmLead(supabase, id);
    if (!loaded) return fail('No lead found with this ID.', 404);
    const { lead, claims, events } = loaded;

    const partner = await loadPartner(lead.partner_id);
    if (partner.error) {
      // The guards treat an unresolved partner as unknown and refuse firm recording, so say why.
      console.error('[Cockpit Leads API] Partner lookup failed for lead', id, partner.error);
      if (request.action === 'summary_sent' || request.action === 'firm_accepted') {
        return fail(partner.error, 500);
      }
    }
    const ctx: GuardContext = { lead, claims, events, now, partnerFirm: partner.firm };

    // Order is always: the lead_claims or leads write first (it keeps the day-5 email correct), then the event.
    // A double click on summary_sent could insert two holds, because the same-firm open-hold check is not
    // atomic, so the screen disables the button while a request is pending.
    let eventRow: {
      type: LeadEventType;
      panel_firm_id?: string | null;
      firm_name?: string | null;
      details: Record<string, unknown>;
    };
    let message: string;
    let savedText: string;
    let postEventError: { text: string } | null = null;

    switch (request.action) {
      case 'summary_sent': {
        const resolved = await resolvePanelFirm(request.firmName, request.panelFirmId ?? null);
        if (!resolved.ok) return fail(resolved.message, resolved.status);
        const firm = resolved.firm;
        const g = checkSummarySent(ctx, firm);
        if (!g.ok) return guardFail(g);

        const expiresAt = claimHoldExpiresAt(now);
        const ins = await supabase
          .from('lead_claims')
          .insert({
            dossier_id: `${MANUAL_DOSSIER_PREFIX}${id}`,
            lead_id: id,
            panel_firm_id: firm.panelFirmId,
            status: 'locked',
            claim_token: randomUUID(),
            locked_at: now.toISOString(),
            expires_at: expiresAt.toISOString(),
            notes: `${MANUAL_SUMMARY_NOTE_PREFIX}${firm.firmName.slice(0, 200)}`,
          })
          .select('id')
          .single();
        if (ins.error) {
          console.error('[Cockpit Leads API] summary_sent write failed for lead', id, ins.error.message);
          return fail(`Could not record the summary: ${ins.error.message}`, 500);
        }
        eventRow = {
          type: 'summary_sent',
          panel_firm_id: firm.panelFirmId,
          firm_name: firm.firmName,
          details: {
            claim_id: String(ins.data?.id ?? ''),
            expires_at: expiresAt.toISOString(),
            ...(request.sraNumber ? { sra_number: request.sraNumber } : {}),
          },
        };
        message = `Summary sent to ${firm.firmName} recorded. The hold ends ${formatHoldEnd(expiresAt)}.`;
        savedText = `The hold for ${firm.firmName} was saved`;
        break;
      }

      case 'firm_declined': {
        const g = checkFirmDeclined(ctx, request.claimId, request.reason);
        if (!g.ok) return guardFail(g);
        const claim = claims.find((c) => c.id === request.claimId)!;
        const upd = await supabase
          .from('lead_claims')
          .update({ status: 'released' })
          .eq('id', request.claimId)
          .eq('lead_id', id)
          .in('status', ['locked', 'offered'])
          .select('id');
        if (upd.error) {
          console.error('[Cockpit Leads API] firm_declined write failed for lead', id, upd.error.message);
          return fail(`Could not record the decline: ${upd.error.message}`, 500);
        }
        if (!upd.data || upd.data.length === 0) return fail(REFUSALS.STATE_CHANGED, 409);
        const firmName = claimFirmLabel(claim);
        eventRow = {
          type: 'firm_declined',
          panel_firm_id: claim.panel_firm_id,
          firm_name: firmName,
          details: { claim_id: request.claimId, reason: request.reason },
        };
        message = `${firmName} recorded as declined.`;
        savedText = `The decline from ${firmName} was saved`;
        break;
      }

      case 'firm_accepted': {
        const resolved = await resolvePanelFirm(request.firmName, null);
        if (!resolved.ok) return fail(resolved.message, resolved.status);
        const g = checkFirmAccepted(ctx, resolved.firm);
        if (!g.ok) return guardFail(g);

        const prep = await prepareHandoff(supabase, { leadId: id, firmName: request.firmName }, { now });
        if (!prep.ok) {
          if (prep.kind === 'error') console.error('[Cockpit Leads API] firm_accepted check failed for lead', id, prep.message);
          return fail(prep.message, prep.kind === 'refused' ? 409 : prep.kind === 'not_found' ? 404 : 500);
        }
        const write = await writeHandoff(supabase, prep.plan);
        if (!write.ok && write.stage === 'insert') {
          if (write.code === '23505') return fail(REFUSALS.STATE_CHANGED, 409);
          console.error('[Cockpit Leads API] firm_accepted write failed for lead', id, write.message);
          return fail(`Could not record the hand-off: ${write.message}`, 500);
        }
        const claimId = write.ok ? write.claimId : write.claimId;
        eventRow = {
          type: 'firm_accepted',
          panel_firm_id: prep.plan.panelFirmId,
          firm_name: prep.plan.firmName,
          details: {
            claim_id: claimId,
            ...(write.ok ? { released_count: write.releasedCount } : {}),
            ...(request.sraNumber ? { sra_number: request.sraNumber } : {}),
          },
        };
        if (!write.ok) {
          console.error('[Cockpit Leads API] firm_accepted release failed for lead', id, write.message);
          postEventError = {
            text: `Hand-off recorded, but open holds were not closed: ${write.message}. Try again or close them in Supabase.`,
          };
        }
        message = `${prep.plan.firmName} recorded as accepted.`;
        savedText = `The acceptance by ${prep.plan.firmName} was saved`;
        break;
      }

      case 'firm_contacted': {
        const g = checkFirmContacted(ctx, request.claimId);
        if (!g.ok) return guardFail(g);
        const claim = claims.find((c) => c.id === request.claimId)!;
        const upd = await supabase
          .from('lead_claims')
          .update({ status: 'contacted' })
          .eq('id', request.claimId)
          .eq('lead_id', id)
          .in('status', ['claimed', 'dispatched_pms'])
          .select('id');
        if (upd.error) {
          console.error('[Cockpit Leads API] firm_contacted write failed for lead', id, upd.error.message);
          return fail(`Could not record the contact: ${upd.error.message}`, 500);
        }
        if (!upd.data || upd.data.length === 0) return fail(REFUSALS.STATE_CHANGED, 409);
        const firmName = claimFirmLabel(claim);
        eventRow = {
          type: 'firm_contacted',
          panel_firm_id: claim.panel_firm_id,
          firm_name: firmName,
          details: { claim_id: request.claimId },
        };
        message = `Contact confirmed for ${firmName}.`;
        savedText = `The contact for ${firmName} was saved`;
        break;
      }

      case 'firm_instructed': {
        const g = checkFirmInstructed(ctx, request.claimId);
        if (!g.ok) return guardFail(g);
        const claim = claims.find((c) => c.id === request.claimId)!;
        if (claim.status === 'claimed' || claim.status === 'dispatched_pms') {
          const claimUpd = await supabase
            .from('lead_claims')
            .update({ status: 'contacted' })
            .eq('id', request.claimId)
            .eq('lead_id', id)
            .in('status', ['claimed', 'dispatched_pms']);
          if (claimUpd.error) {
            console.error('[Cockpit Leads API] firm_instructed claim update failed for lead', id, claimUpd.error.message);
            return fail(`Could not update firm status: ${claimUpd.error.message}`, 500);
          }
        }
        const upd = await supabase
          .from('leads')
          .update({ outcome: 'instructed', outcome_at: now.toISOString() })
          .eq('id', id)
          .is('closed_at', null)
          .select('id');
        if (upd.error) {
          console.error('[Cockpit Leads API] firm_instructed write failed for lead', id, upd.error.message);
          return fail(`Could not record instructed outcome: ${upd.error.message}`, 500);
        }
        if (!upd.data || upd.data.length === 0) return fail(REFUSALS.STATE_CHANGED, 409);
        const firmName = claimFirmLabel(claim);
        eventRow = {
          type: 'firm_instructed',
          panel_firm_id: claim.panel_firm_id,
          firm_name: firmName,
          details: { claim_id: request.claimId },
        };
        message = `Recorded as instructed (${firmName}).`;
        savedText = `The instructed outcome for ${firmName} was saved`;
        break;
      }

      case 'firm_completed': {
        const g = checkFirmCompleted(ctx, request.claimId);
        if (!g.ok) return guardFail(g);
        const claim = claims.find((c) => c.id === request.claimId)!;
        if (claim.status === 'claimed' || claim.status === 'dispatched_pms') {
          const claimUpd = await supabase
            .from('lead_claims')
            .update({ status: 'contacted' })
            .eq('id', request.claimId)
            .eq('lead_id', id)
            .in('status', ['claimed', 'dispatched_pms']);
          if (claimUpd.error) {
            console.error('[Cockpit Leads API] firm_completed claim update failed for lead', id, claimUpd.error.message);
            return fail(`Could not update firm status: ${claimUpd.error.message}`, 500);
          }
        }
        const upd = await supabase
          .from('leads')
          .update({ outcome: 'completed', outcome_at: now.toISOString() })
          .eq('id', id)
          .is('closed_at', null)
          .select('id');
        if (upd.error) {
          console.error('[Cockpit Leads API] firm_completed write failed for lead', id, upd.error.message);
          return fail(`Could not record completed outcome: ${upd.error.message}`, 500);
        }
        if (!upd.data || upd.data.length === 0) return fail(REFUSALS.STATE_CHANGED, 409);
        const firmName = claimFirmLabel(claim);
        eventRow = {
          type: 'firm_completed',
          panel_firm_id: claim.panel_firm_id,
          firm_name: firmName,
          details: {
            claim_id: request.claimId,
            ...(request.feeGbp !== null && request.feeGbp !== undefined ? { fee_gbp: request.feeGbp } : {}),
          },
        };
        message = `Recorded as completed (${firmName}).`;
        savedText = `The completed outcome for ${firmName} was saved`;
        break;
      }

      case 'close': {
        const g = checkClose(ctx, request.reason, request.note);
        if (!g.ok) return guardFail(g);

        // Release any open holds or offers before closing so no firm can accept or cascade a closed lead.
        const rel = await supabase
          .from('lead_claims')
          .update({ status: 'released' })
          .eq('lead_id', id)
          .in('status', ['locked', 'offered'])
          .select('id');
        if (rel.error) {
          console.error('[Cockpit Leads API] close hold release failed for lead', id, rel.error.message);
          return fail(`Could not release open firm holds before closing: ${rel.error.message}`, 500);
        }
        const releasedCount = rel.data?.length ?? 0;

        let updQuery = supabase
          .from('leads')
          .update({ closed_reason: request.reason, closed_at: now.toISOString() })
          .eq('id', id);
        if (lead.closed_at) {
          // Transitioning an already-closed lead (e.g. to 'erased' or 'consent_withdrawn'): optimistic concurrency check.
          updQuery = updQuery.eq('closed_at', lead.closed_at);
        } else if (request.reason === 'erased' || request.reason === 'consent_withdrawn') {
          // Allow closing a lead that was only closed via no_match_email_sent_at.
          updQuery = updQuery.is('closed_at', null);
        } else {
          updQuery = updQuery.is('closed_at', null).is('no_match_email_sent_at', null);
        }
        const upd = await updQuery.select('id');
        if (upd.error) {
          console.error('[Cockpit Leads API] close write failed for lead', id, upd.error.message);
          return fail(`Could not close the lead: ${upd.error.message}`, 500);
        }
        if (!upd.data || upd.data.length === 0) return fail(REFUSALS.STATE_CHANGED, 409);
        // The erasure procedure reads details->>'reason', so for 'erased' this shape is strictly { reason: 'erased' }.
        const closeDetails: Record<string, unknown> = { reason: request.reason };
        if (request.reason !== 'erased') {
          if (request.note) closeDetails.note = request.note;
          if (releasedCount > 0) closeDetails.released_count = releasedCount;
        }
        eventRow = {
          type: 'lead_closed',
          details: closeDetails,
        };
        message = releasedCount > 0
          ? `Lead closed and ${releasedCount} open hold${releasedCount === 1 ? '' : 's'} released.`
          : 'Lead closed.';
        savedText = 'The lead was closed';
        break;
      }

      case 'reopen': {
        const g = checkReopen(ctx);
        if (!g.ok) return guardFail(g);
        const upd = await supabase
          .from('leads')
          .update({ closed_reason: null, closed_at: null })
          .eq('id', id)
          .not('closed_at', 'is', null)
          .is('no_match_email_sent_at', null)
          .not('closed_reason', 'in', '("erased","consent_withdrawn")')
          .select('id');
        if (upd.error) {
          console.error('[Cockpit Leads API] reopen write failed for lead', id, upd.error.message);
          return fail(`Could not reopen the lead: ${upd.error.message}`, 500);
        }
        if (!upd.data || upd.data.length === 0) return fail(REFUSALS.STATE_CHANGED, 409);
        eventRow = { type: 'lead_reopened', details: { previous_reason: lead.closed_reason } };
        message = 'Lead reopened.';
        savedText = 'The lead was reopened';
        break;
      }

      case 'note': {
        const g = checkNote(ctx);
        if (!g.ok) return guardFail(g);
        eventRow = { type: 'note_added', details: { note: request.note } };
        message = 'Note added.';
        savedText = 'The note was saved';
        break;
      }

      case 'set_next_action': {
        const g = checkSetNextAction(ctx);
        if (!g.ok) return guardFail(g);
        const upd = await supabase
          .from('leads')
          .update({ next_action: request.text || null, next_action_due: request.due })
          .eq('id', id)
          .select('id');
        if (upd.error) {
          console.error('[Cockpit Leads API] set_next_action write failed for lead', id, upd.error.message);
          return fail(`Could not save the next action: ${upd.error.message}`, 500);
        }
        if (!upd.data || upd.data.length === 0) return fail(REFUSALS.STATE_CHANGED, 409);
        eventRow = { type: 'next_action_set', details: { text: request.text, due: request.due } };
        message = request.text ? 'Next action saved.' : 'Next action cleared.';
        savedText = 'The next action was saved';
        break;
      }

      case 'details_exported': {
        const g = checkDetailsExported(ctx);
        if (!g.ok) return guardFail(g);
        // Field names only. The values are never stored.
        eventRow = { type: 'details_exported', details: { fields: request.fields, method: 'copy' } };
        message = 'Copy recorded in the history.';
        savedText = 'The details were copied';
        break;
      }

      case 'fee_recorded': {
        const g = checkFeeRecorded(ctx);
        if (!g.ok) return guardFail(g);
        const upd = await supabase
          .from('leads')
          .update({ introduction_fee_gbp: request.feeGbp })
          .eq('id', id)
          .select('id');
        if (upd.error) {
          console.error('[Cockpit Leads API] fee_recorded write failed for lead', id, upd.error.message);
          return fail(`Could not record the introduction fee: ${upd.error.message}`, 500);
        }
        if (!upd.data || upd.data.length === 0) return fail(REFUSALS.STATE_CHANGED, 409);
        eventRow = {
          type: 'fee_recorded',
          details: {
            fee_gbp: request.feeGbp,
            ...(request.note ? { note: request.note } : {}),
          },
        };
        message = `Operational fee of £${request.feeGbp.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} recorded.`;
        savedText = 'The operational fee was saved';
        break;
      }

      case 'credit_issued': {
        const g = checkCreditIssued(ctx, request.reason);
        if (!g.ok) return guardFail(g);
        const upd = await supabase
          .from('leads')
          .update({
            credit_gbp: request.creditGbp,
            credit_reason: request.reason,
            credited_at: now.toISOString(),
          })
          .eq('id', id)
          .select('id');
        if (upd.error) {
          console.error('[Cockpit Leads API] credit_issued write failed for lead', id, upd.error.message);
          return fail(`Could not record the credit: ${upd.error.message}`, 500);
        }
        if (!upd.data || upd.data.length === 0) return fail(REFUSALS.STATE_CHANGED, 409);
        eventRow = {
          type: 'credit_issued',
          details: {
            credit_gbp: request.creditGbp,
            reason: request.reason,
          },
        };
        message = `Operational credit of £${request.creditGbp.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} recorded.`;
        savedText = 'The operational credit was saved';
        break;
      }

      default:
        return fail(REFUSALS.UNKNOWN_ACTION, 400);
    }

    const ev = await insertLeadEvent(supabase, {
      lead_id: id,
      type: eventRow.type,
      actor,
      panel_firm_id: eventRow.panel_firm_id ?? null,
      firm_name: eventRow.firm_name ?? null,
      details: eventRow.details,
    });
    if (!ev.ok) {
      console.error('[Cockpit Leads API] Event write failed for lead', id, ev.message);
      if (request.action === 'note' || request.action === 'details_exported') {
        return fail(`The history entry was not saved: ${ev.message}. Try again.`, 500);
      }
      return fail(`${savedText}, but the timeline entry was not saved: ${ev.message}. Add a note to record it.`, 500, true);
    }
    if (postEventError) return fail(postEventError.text, 500, true);

    // Emit crm.claim_outcome -> Leads for the outcomes that cross the segment boundary.
    const outcomeMap: Partial<Record<LeadEventType, CrmClaimOutcomePayload['outcome']>> = {
      firm_declined: 'declined',
      firm_accepted: 'accepted',
      firm_completed: 'completed',
    };
    const outcome = outcomeMap[eventRow.type];
    if (outcome && eventRow.panel_firm_id) {
      try {
        const recordedAt = now.toISOString();
        await emitHandshake({
          kind: 'crm.claim_outcome',
          idempotencyKey: `crm.claim_outcome:${id}:${eventRow.panel_firm_id}:${outcome}:${recordedAt}`,
          payload: {
            leadId: id,
            firmId: eventRow.panel_firm_id,
            outcome,
            recordedAt,
          },
        });
      } catch (err) {
        console.error(
          '[Cockpit Leads API] crm.claim_outcome emit failed for lead',
          id,
          err instanceof Error ? err.message : err,
        );
      }
    }

    // Reload so the screen shows what is now stored.
    const reloaded = await loadCrmLead(supabase, id);
    if (!reloaded) return fail('No lead found with this ID.', 404);
    const partnerAfter = await loadPartner(reloaded.lead.partner_id);
    const panel = await supabase
      .from('solicitor_panel')
      .select('id, firm_name')
      .eq('status', 'active')
      .order('firm_name')
      .limit(200);
    if (panel.error) {
      console.error('[Cockpit Leads API] Panel lookup failed after action for lead', id, panel.error.message);
      return fail(`Saved, but the page could not be refreshed: ${panel.error.message}. Reload the page.`, 500, true);
    }
    const detail = buildLeadDetail({
      lead: reloaded.lead,
      claims: reloaded.claims,
      events: reloaded.events,
      now: new Date(),
      partnerFirm: partnerAfter.firm,
      partnerLookupError: partnerAfter.error,
      panelFirms: (panel.data ?? []).map((r) => ({ id: String(r.id), firmName: String(r.firm_name ?? '') })),
    });
    const body: ApiResponse<LeadActionResponseData> = { success: true, data: { detail, message } };
    return NextResponse.json(body, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error('[Cockpit Leads API] Action failed for lead', id, err instanceof Error ? err.message : 'unknown error');
    return fail(err instanceof Error && err.message ? err.message : 'Could not complete that action.', 500);
  }
}
