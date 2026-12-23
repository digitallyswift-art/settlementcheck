/**
 * CRM consumer: outreach.applied -> backfill solicitor_applications.outreach_prospect_id.
 *
 * When Outreach signals that a prospect clicked the panel application link and
 * completed submission, CRM links the resulting solicitor_applications row to
 * the prospect record. If no matching application exists yet (prospect clicked
 * but has not submitted), the handshake is left pending for a later tick.
 *
 * Match strategy (in order):
 *   1. By outreach_prospect_id already populated (idempotent no-op).
 *   2. By normalised SRA number against the latest pending application.
 *   3. By firm_name case-insensitive exact match on the latest pending application.
 *
 * No fuzzy matching, no LLM. If none of the strategies hit, we re-queue the
 * handshake (markHandshakeRejected would terminate it; instead we leave it
 * pending by NOT claiming it beyond this tick — but since claimHandshakes has
 * already transitioned it to 'accepted', we instead mark it 'rejected' with a
 * reason so operators can retry via the handshakes UI).
 */

import {
  claimHandshakes,
  markHandshakeDone,
  markHandshakeRejected,
} from '@/lib/cockpit/handshakes';
import { supabase } from '@/lib/supabase';

export interface OutreachAppliedConsumerReport {
  claimed: number;
  linked: number;
  alreadyLinked: number;
  deferred: number;
  errors: string[];
  clipped: boolean;
}

function normaliseSra(raw: string): string {
  return raw.replace(/[^0-9]/g, '');
}

export class CrmOutreachAppliedConsumer {
  public static async run(maxBatch = 20): Promise<OutreachAppliedConsumerReport> {
    const errors: string[] = [];
    let linked = 0;
    let alreadyLinked = 0;
    let deferred = 0;

    const { claimed, clipped } = await claimHandshakes({
      toSegment: 'crm',
      kinds: ['outreach.applied'],
      maxBatch,
    });

    for (const row of claimed) {
      const payload = row.payload as {
        prospectId?: string;
        sraNumber?: string;
        firmName?: string;
      };
      if (!payload?.prospectId || (!payload?.sraNumber && !payload?.firmName)) {
        await markHandshakeRejected({
          id: row.id,
          reason: 'outreach.applied payload missing prospectId or (sraNumber and firmName)',
        });
        errors.push(`${row.id}: payload invalid`);
        continue;
      }

      try {
        // Strategy 1: already linked?
        const { data: existing, error: existingErr } = await supabase
          .from('solicitor_applications')
          .select('id, outreach_prospect_id')
          .eq('outreach_prospect_id', payload.prospectId)
          .limit(1)
          .maybeSingle();
        if (existingErr) throw new Error(`lookup by prospect id failed: ${existingErr.message}`);
        if (existing?.id) {
          await markHandshakeDone({ id: row.id });
          alreadyLinked++;
          continue;
        }

        // Strategy 2 & 3: by SRA number, then firm_name.
        let matchId: string | null = null;
        if (payload.sraNumber) {
          const n = normaliseSra(payload.sraNumber);
          if (n) {
            const { data: bySra, error: sraErr } = await supabase
              .from('solicitor_applications')
              .select('id, outreach_prospect_id')
              .is('outreach_prospect_id', null)
              .ilike('sra_number', `%${n}%`)
              .order('created_at', { ascending: false })
              .limit(1);
            if (sraErr) throw new Error(`lookup by sra failed: ${sraErr.message}`);
            if (bySra && bySra.length > 0) matchId = String(bySra[0].id);
          }
        }
        if (!matchId && payload.firmName) {
          const { data: byName, error: nameErr } = await supabase
            .from('solicitor_applications')
            .select('id, outreach_prospect_id')
            .is('outreach_prospect_id', null)
            .ilike('firm_name', payload.firmName.trim())
            .order('created_at', { ascending: false })
            .limit(1);
          if (nameErr) throw new Error(`lookup by firm name failed: ${nameErr.message}`);
          if (byName && byName.length > 0) matchId = String(byName[0].id);
        }

        if (!matchId) {
          await markHandshakeRejected({
            id: row.id,
            reason: 'no matching solicitor_applications row (prospect has not applied yet)',
          });
          deferred++;
          continue;
        }

        const { error: updErr } = await supabase
          .from('solicitor_applications')
          .update({ outreach_prospect_id: payload.prospectId })
          .eq('id', matchId);
        if (updErr) throw new Error(`backfill failed: ${updErr.message}`);

        await markHandshakeDone({ id: row.id });
        linked++;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        errors.push(`${row.id}: ${message}`);
        try {
          await markHandshakeRejected({ id: row.id, reason: message.slice(0, 500) });
        } catch (markErr) {
          errors.push(
            `${row.id}: markHandshakeRejected failed: ${markErr instanceof Error ? markErr.message : String(markErr)}`,
          );
        }
      }
    }

    return {
      claimed: claimed.length,
      linked,
      alreadyLinked,
      deferred,
      errors,
      clipped,
    };
  }
}
