/**
 * CRM consumer: leads.verified -> run deterministic territorial match -> hold lead_claims.
 *
 * This is NOT a new graph. It is a thin handshake-outbox consumer that reads
 * the pending `leads.verified` queue, invokes the existing deterministic
 * matcher at lib/agentic-engine/tools/territorial-tools.ts, and marks each
 * handshake done (or rejected on a persistent failure).
 *
 * Idempotency: the matcher itself inserts a lead_claims row keyed to
 * (lead_id, panel_firm_id). Re-running on a duplicate handshake is a no-op.
 */

import {
  claimHandshakes,
  markHandshakeDone,
  markHandshakeRejected,
} from '@/lib/cockpit/handshakes';
import { supabase } from '@/lib/supabase';
import { UNKNOWN_POSTCODE_AREA } from '@/lib/postcodes';
import { matchAndLockTerritoryTool } from '../tools/territorial-tools';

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

    const { claimed, clipped } = await claimHandshakes({
      toSegment: 'crm',
      kinds: ['leads.verified'],
      maxBatch,
    });

    for (const row of claimed) {
      const payload = row.payload as { leadId?: string; postcodeArea?: string; caseType?: string };
      if (!payload?.leadId || !payload?.postcodeArea) {
        await markHandshakeRejected({
          id: row.id,
          reason: 'leads.verified payload missing leadId or postcodeArea',
        });
        rejected++;
        continue;
      }

      try {
        const { data: leadRow, error: leadErr } = await supabase
          .from('leads')
          .select('id, postcode, partner_id')
          .eq('id', payload.leadId)
          .maybeSingle();
        if (leadErr) throw new Error(`lead lookup failed: ${leadErr.message}`);
        if (!leadRow) {
          await markHandshakeRejected({ id: row.id, reason: `lead ${payload.leadId} not found` });
          rejected++;
          continue;
        }

        if (!leadRow.postcode && payload.postcodeArea === UNKNOWN_POSTCODE_AREA) {
          await markHandshakeRejected({
            id: row.id,
            reason: 'postcode missing: review this enquiry and introduce it by hand',
          });
          rejected++;
          continue;
        }

        const routing = (await matchAndLockTerritoryTool.execute({
          postcode: leadRow.postcode ?? payload.postcodeArea,
          partnerId: leadRow.partner_id ?? undefined,
          dossierId: payload.leadId,
          leadId: payload.leadId,
        })) as Record<string, unknown> | null;

        if (!routing || routing.matchedFirmId == null) {
          // Nationwide offers are also acceptable: the matcher inserts 'offered' rows itself.
          // Only reject if the matcher clearly failed.
          const matchedFirmId = routing?.matchedFirmId as string | undefined;
          const isTerritoryLocked = routing?.isTerritoryLocked as boolean | undefined;
          if (!matchedFirmId && !isTerritoryLocked) {
            await markHandshakeRejected({
              id: row.id,
              reason: 'territorial matcher returned no firm and no hold',
            });
            rejected++;
            continue;
          }
        }

        await markHandshakeDone({ id: row.id });
        done++;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        errors.push(`${row.id}: ${message}`);
        try {
          await markHandshakeRejected({ id: row.id, reason: message.slice(0, 500) });
          rejected++;
        } catch (markErr) {
          errors.push(
            `${row.id}: markHandshakeRejected failed: ${markErr instanceof Error ? markErr.message : String(markErr)}`,
          );
        }
      }
    }

    return {
      claimed: claimed.length,
      done,
      rejected,
      clipped,
      errors,
    };
  }
}
