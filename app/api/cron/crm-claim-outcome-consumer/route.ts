/**
 * Consumer cron — drains pending `crm.claim_outcome` handshakes addressed to
 * the Leads segment, writes one lead_events row per outcome, and updates the
 * lead's outcome / outcome_at / closed_* fields where the mapping calls for
 * it. Handshake row then transitions to `done`.
 *
 * Direction: CRM → Leads. The CRM worker set (crm-dispatch-worker,
 * sla-watchdog-worker, portal routes) is the producer when a firm accepts,
 * declines, lets a hold expire, completes or releases a matter.
 *
 * Idempotency: emitHandshake dedupes on idempotency_key. claimHandshakes
 * atomically transitions each row to `accepted`. We mark `done` only after
 * the lead_events write succeeds; any error leaves the row at `accepted` so
 * the next tick can re-try (visible in /cockpit/system/handshakes/).
 *
 * PII hard rule: the inbound payload carries lead id and firm id only, no
 * name or email, so this cron does not log identifiers (payload is already
 * safe by contract; §9 applies on the producer side too).
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { constantTimeEqual } from '@/lib/security/otp-tokens';
import { cleanEnv } from '@/lib/security/admin-auth';
import {
  claimHandshakes,
  markHandshakeDone,
  markHandshakeRejected,
  type HandshakeRow,
} from '@/lib/cockpit/handshakes';
import { validateHandshakePayload, type CrmClaimOutcomePayload } from '@/lib/cockpit/handshakes/contracts';
import { insertLeadEvent } from '@/lib/leads/lead-events';
import type { LeadEventType } from '@/lib/leads/crm-types';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MAX_BATCH = 50;

export async function GET(req: NextRequest) {
  return handle(req);
}
export async function POST(req: NextRequest) {
  return handle(req);
}

interface OutcomeMapping {
  eventType: LeadEventType;
  closesLead: boolean;
  closedReason?: string;
  outcome?: 'instructed' | 'completed' | 'lost';
}

/**
 * Map a CRM outcome to the Leads-side event + lead-row update. Kept inline so
 * the behavior is auditable in one file; extend only alongside LEAD_EVENT_TYPES.
 */
function mapOutcome(outcome: CrmClaimOutcomePayload['outcome']): OutcomeMapping | null {
  switch (outcome) {
    case 'accepted':
      return { eventType: 'firm_accepted', closesLead: false };
    case 'declined':
      // Decline is not terminal: the lead can still be re-offered to another firm.
      return { eventType: 'firm_declined', closesLead: false };
    case 'hold_expired':
      // Hold expiry is already written by the SLA watchdog on lead_claims; the
      // event here is the audit-trail peer, no firm-decline reason attached.
      return { eventType: 'firm_declined', closesLead: false };
    case 'completed':
      return {
        eventType: 'firm_completed',
        closesLead: false, // completion ≠ closure; closed_at remains null
        outcome: 'completed',
      };
    case 'released':
      return { eventType: 'firm_declined', closesLead: false };
    default:
      return null;
  }
}

async function processOne(row: HandshakeRow): Promise<{ ok: true } | { ok: false; reason: string }> {
  // Re-validate the payload at the boundary. If the row was written before a
  // contract change, we reject it rather than silently coerce.
  const validation = validateHandshakePayload('crm.claim_outcome', row.payload);
  if (!validation.ok) {
    return { ok: false, reason: `invalid_payload: ${validation.error}` };
  }
  const payload = validation.value;

  const mapping = mapOutcome(payload.outcome);
  if (!mapping) {
    return { ok: false, reason: `unknown_outcome: ${payload.outcome}` };
  }

  // Confirm the lead exists before writing an event; a stray lead id is a
  // schema drift signal, not something to silently accept.
  const { data: lead, error: leadErr } = await supabase
    .from('leads')
    .select('id')
    .eq('id', payload.leadId)
    .maybeSingle();
  if (leadErr) return { ok: false, reason: `lead_lookup_failed: ${leadErr.message}` };
  if (!lead) return { ok: false, reason: 'lead_not_found' };

  // 1. Append the lead_events row (audit-trail, add-only).
  const eventRes = await insertLeadEvent(supabase, {
    lead_id: payload.leadId,
    type: mapping.eventType,
    actor: 'system',
    panel_firm_id: payload.firmId,
    details: {
      source: 'crm.claim_outcome',
      outcome: payload.outcome,
      recordedAt: payload.recordedAt,
      handshakeId: row.id,
    },
  });
  if (!eventRes.ok) return { ok: false, reason: `event_insert_failed: ${eventRes.message}` };

  // 2. Update leads row where the mapping asks for it. No-op for accepted,
  //    declined, hold_expired, released — those are timeline-only.
  if (mapping.outcome) {
    const { error: updErr } = await supabase
      .from('leads')
      .update({ outcome: mapping.outcome, outcome_at: payload.recordedAt })
      .eq('id', payload.leadId);
    if (updErr) {
      return { ok: false, reason: `lead_update_failed: ${updErr.message}` };
    }
  }

  return { ok: true };
}

async function handle(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    const cronSecret = cleanEnv(process.env.CRON_SECRET);
    if (!cronSecret || !authHeader || !constantTimeEqual(authHeader, `Bearer ${cronSecret}`)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Valid cron authorization required.' },
        { status: 401 }
      );
    }

    const { claimed, clipped } = await claimHandshakes({
      toSegment: 'leads',
      kinds: ['crm.claim_outcome'],
      maxBatch: MAX_BATCH,
    });

    const report = {
      claimed: claimed.length,
      clipped,
      done: 0,
      rejected: 0,
      failures: [] as Array<{ id: string; reason: string }>,
    };

    for (const row of claimed) {
      const result = await processOne(row);
      if (result.ok) {
        await markHandshakeDone({ id: row.id });
        report.done += 1;
      } else {
        await markHandshakeRejected({ id: row.id, reason: result.reason });
        report.rejected += 1;
        report.failures.push({ id: row.id, reason: result.reason });
        console.warn('[crm.claim_outcome consumer] rejected:', row.id, result.reason);
      }
    }

    const status = report.failures.length > 0 && report.done === 0 ? 500 : 200;
    return NextResponse.json({ success: report.done + report.rejected === claimed.length, report }, { status });
  } catch (err: any) {
    console.error('crm.claim_outcome consumer failed:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'unknown' },
      { status: 500 }
    );
  }
}
