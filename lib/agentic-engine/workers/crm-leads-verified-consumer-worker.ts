/**
 * CRM consumer: leads.verified -> confirm a firm has the enquiry, or flag it for a person.
 *
 * Read-only on leads and lead_claims. The territorial matcher already ran when the
 * enquiry arrived, and running it again here would duplicate holds and offers.
 *
 * Flagged enquiries are emailed to the operations inbox, one email per run. Nothing
 * goes to firms or employees, so a run is safe to repeat: a database or email error
 * puts the message back in the queue, and messages left mid-run are picked up again.
 * At worst an alert is sent twice. It is never marked as flagged without being sent.
 */

import {
  claimHandshakes,
  markHandshakeDone,
  markHandshakeRejected,
  releaseHandshake,
  requeueStaleHandshakes,
} from '@/lib/cockpit/handshakes';
import { supabase } from '@/lib/supabase';
import {
  buildFlaggedEnquiryAlert,
  decideLeadsVerified,
  type FlaggedEnquiry,
  type VerifiedLeadState,
} from '@/lib/crm/leads-verified-decision';
import { toPostcodeArea } from '@/lib/postcodes';
import { resend } from '@/lib/resend';

const STALE_AFTER_MS = 15 * 60 * 1000;
const OPS_ALERT_EMAIL =
  process.env.OPS_ALERT_EMAIL || process.env.NOTIFICATION_EMAIL || 'ops@settlementcheck.co.uk';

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
    const flagged: Array<FlaggedEnquiry & { rowId: string }> = [];

    const release = async (rowId: string) => {
      try {
        await releaseHandshake(rowId);
      } catch (releaseErr) {
        // The stale requeue on a later run picks it up.
        errors.push(`${rowId}: ${releaseErr instanceof Error ? releaseErr.message : String(releaseErr)}`);
      }
    };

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
          const area = toPostcodeArea((lead as VerifiedLeadState | null)?.postcode);
          flagged.push({ rowId: row.id, leadId, postcodeArea: area, reason: decision.reason });
        }
      } catch (err) {
        errors.push(`${row.id}: ${err instanceof Error ? err.message : String(err)}`);
        await release(row.id);
      }
    }

    if (flagged.length > 0) {
      let sendError: string | null = null;
      try {
        // Resend reports most failures in the result instead of throwing.
        const { error } = await resend.emails.send({
          from: 'SettlementCheck Alerts <alerts@settlementcheck.co.uk>',
          to: OPS_ALERT_EMAIL,
          ...buildFlaggedEnquiryAlert(flagged),
        });
        if (error) sendError = error.message;
      } catch (err) {
        sendError = err instanceof Error ? err.message : String(err);
      }

      if (sendError) {
        errors.push(`alert email failed: ${sendError}`);
        for (const item of flagged) await release(item.rowId);
      } else {
        for (const item of flagged) {
          try {
            await markHandshakeRejected({ id: item.rowId, reason: item.reason });
            rejected++;
          } catch (err) {
            errors.push(`${item.rowId}: ${err instanceof Error ? err.message : String(err)}`);
          }
        }
      }
    }

    return { claimed: claimed.length, done, rejected, clipped, errors };
  }
}
