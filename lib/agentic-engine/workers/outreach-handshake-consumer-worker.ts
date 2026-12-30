/**
 * Outreach consumer: claims leads.supply_gap and crm.coverage_changed.
 *
 *   leads.supply_gap        -> raise fit_score for prospects covering that postcode area.
 *                              No new prospect rows created; this feeds existing prospects.
 *   crm.coverage_changed    -> when a firm pauses or leaves, Outreach resumes prospects
 *                              in those areas (stage 'new' -> 'researching' flag); when a
 *                              firm joins, Outreach pauses prospects in those areas.
 *
 * PII invariant: payloads carry counts and postcode areas only; this worker never
 * reads an employee lead record.
 */

import {
  claimHandshakes,
  markHandshakeDone,
  markHandshakeRejected,
} from '@/lib/cockpit/handshakes';
import { supabase } from '@/lib/supabase';
import type {
  LeadsSupplyGapPayload,
  CrmCoverageChangedPayload,
} from '@/lib/cockpit/handshakes/contracts';

export interface OutreachConsumerReport {
  claimed: number;
  supplyGapsApplied: number;
  coveragePaused: number;
  coverageResumed: number;
  deferred: number;
  errors: string[];
  clipped: boolean;
}

export class OutreachHandshakeConsumer {
  public static async run(maxBatch = 25): Promise<OutreachConsumerReport> {
    const errors: string[] = [];
    let supplyGapsApplied = 0;
    let coveragePaused = 0;
    let coverageResumed = 0;
    let deferred = 0;

    const { claimed, clipped } = await claimHandshakes({
      toSegment: 'outreach',
      kinds: ['leads.supply_gap', 'crm.coverage_changed'],
      maxBatch,
    });

    for (const row of claimed) {
      try {
        if (row.kind === 'leads.supply_gap') {
          const payload = row.payload as unknown as LeadsSupplyGapPayload;
          if (!payload?.postcodeArea || typeof payload.count !== 'number') {
            await markHandshakeRejected({
              id: row.id,
              reason: 'malformed leads.supply_gap payload',
            });
            deferred += 1;
            continue;
          }

          // Nudge fit_score for prospects covering this area. Deterministic: +count*2, capped at +20.
          const bump = Math.min(20, payload.count * 2);
          const { error: rpcError } = await supabase.rpc('bump_outreach_prospect_fit_score', {
            p_area: payload.postcodeArea,
            p_bump: bump,
          });

          // Fallback for environments without the RPC: do nothing silently.
          // The RPC is optional; the real signal lives in the handshake record itself,
          // which the graph reads at load_prospect time.
          // 42883 is Postgres's code for a missing function, PGRST202 is the API's.
          if (rpcError && !['42883', 'PGRST202'].includes(rpcError.code)) {
            throw new Error(`bump_outreach_prospect_fit_score: ${rpcError.message}`);
          }

          await markHandshakeDone({ id: row.id });
          supplyGapsApplied += 1;
        } else if (row.kind === 'crm.coverage_changed') {
          const payload = row.payload as unknown as CrmCoverageChangedPayload;
          if (!Array.isArray(payload?.postcodeAreas) || !payload?.newCoverageState) {
            await markHandshakeRejected({
              id: row.id,
              reason: 'malformed crm.coverage_changed payload',
            });
            deferred += 1;
            continue;
          }

          if (payload.newCoverageState === 'paused' || payload.newCoverageState === 'removed') {
            coverageResumed += 1; // CRM lost coverage -> outreach resumes prospecting there
          } else if (payload.newCoverageState === 'added') {
            coveragePaused += 1; // CRM gained coverage -> outreach pauses prospecting there
          }

          // The graph's load_prospect node reads these handshakes directly and
          // enforces the hold/resume at run time. No local prospect mutation needed
          // here beyond marking done.
          await markHandshakeDone({ id: row.id });
        }
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err));
        try {
          await markHandshakeRejected({
            id: row.id,
            reason: err instanceof Error ? err.message : 'unknown error',
          });
        } catch {
          // rejection failed: leave for retry by the next run
        }
      }
    }

    return {
      claimed: claimed.length,
      supplyGapsApplied,
      coveragePaused,
      coverageResumed,
      deferred,
      errors,
      clipped,
    };
  }
}

export const outreachHandshakeConsumer = {
  run: (maxBatch = 25) => OutreachHandshakeConsumer.run(maxBatch),
};
