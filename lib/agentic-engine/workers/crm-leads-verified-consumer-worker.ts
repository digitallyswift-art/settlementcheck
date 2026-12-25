/**
 * CRM consumer: leads.verified -> confirm a firm has the enquiry, or flag it for a person.
 *
 * Read-only on leads and lead_claims. The territorial matcher already ran when the
 * enquiry arrived, and running it again here would duplicate holds and offers.
 *
 * Because nothing is sent to anyone, a run is safe to repeat: a database error puts
 * the message back in the queue, and messages left mid-run are picked up again.
 */

import {
  claimHandshakes,
  markHandshakeDone,
  markHandshakeRejected,
  releaseHandshake,
  requeueStaleHandshakes,
} from '@/lib/cockpit/handshakes';
import { supabase } from '@/lib/supabase';
import { decideLeadsVerified, type VerifiedLeadState } from '@/lib/crm/leads-verified-decision';

const STALE_AFTER_MS = 15 * 60 * 1000;

export interface LeadsVerifiedConsumerReport {
  claimed: number;
  done: number;
  rejected: number;
  clipped: boolean;
  errors: string[];
}

export class CrmLeadsVerifiedConsumer {
  public static async run(maxBatch = 20): Promise<LeadsVerifiedConsumerReport> {
    const errors: string[] = [];
    let done = 0;
    let rejected = 0;

    await requeueStaleHandshakes({ kind: 'leads.verified', olderThanMs: STALE_AFTER_MS });

    const { claimed, clipped } = await claimHandshakes({
      toSegment: 'crm',
      kinds: ['leads.verified'],
      maxBatch,
    });

    for (const row of claimed) {
      try {
        const leadId = (row.payload as { leadId?: string }).leadId;
        if (!leadId) {
          await markHandshakeRejected({ id: row.id, reason: 'Message has no enquiry id' });
          rejected++;
          continue;
        }

        const { data: lead, error: leadErr } = await supabase
          .from('leads')
          .select('postcode, closed_at, benchmark_data')
          .eq('id', leadId)
          .maybeSingle();
        if (leadErr) throw new Error(`lead lookup failed: ${leadErr.message}`);

        const { data: claims, error: claimErr } = await supabase
          .from('lead_claims')
          .select('id')
          .eq('lead_id', leadId)
          .limit(1);
        if (claimErr) throw new Error(`claim lookup failed: ${claimErr.message}`);

        const decision = decideLeadsVerified(lead as VerifiedLeadState | null, claims?.length ?? 0);
        if (decision.action === 'done') {
          await markHandshakeDone({ id: row.id });
          done++;
        } else {
          await markHandshakeRejected({ id: row.id, reason: decision.reason });
          rejected++;
        }
      } catch (err) {
        errors.push(`${row.id}: ${err instanceof Error ? err.message : String(err)}`);
        try {
          await releaseHandshake(row.id);
        } catch (releaseErr) {
          // The stale requeue on a later run picks it up.
          errors.push(`${row.id}: ${releaseErr instanceof Error ? releaseErr.message : String(releaseErr)}`);
        }
      }
    }

    return { claimed: claimed.length, done, rejected, clipped, errors };
  }
}
