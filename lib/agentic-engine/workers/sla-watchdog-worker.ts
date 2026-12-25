/**
 * Worker 6: SLA Watchdog & Territorial Hold Cascade Worker
 * Inspects active territorial lead holds, expires holds that have run past their
 * working-hours window (see lib/leads/claim-hold.ts), and passes the lead to a panel
 * firm that has not held it before. Once every active firm has had it, the lead is released.
 */

import { supabase } from '@/lib/supabase';
import { INTRODUCTIONS_OPEN } from '@/lib/introductions';
import { CLAIM_HOLD_LABEL, claimHoldExpiresAt } from '@/lib/leads/claim-hold';
import { consentAllowsMultipleFirms } from '@/lib/leads/consent-version';
import { matchAndLockTerritoryTool } from '../tools/territorial-tools';
import { emitHandshake } from '@/lib/cockpit/handshakes';
import {
  SlaWatchdogReport,
  SlaReroutedClaim,
} from '../types';

export class SlaWatchdogWorker {
  public static async execute(): Promise<SlaWatchdogReport> {
    const runId = `watchdog_${Date.now()}`;
    const timestamp = new Date().toISOString();
    const reroutedClaims: SlaReroutedClaim[] = [];

    let claimsChecked = 0;
    let activeLockedClaims = 0;
    let claimedMatters = 0;
    let expiredClaims = 0;

    try {
      // 1. Fetch claims currently locked or claimed
      const { data: claims, error: claimsError } = await supabase
        .from('lead_claims')
        .select('*, solicitor_panel(id, firm_name, email, exclusive_outward_codes)')
        .in('status', ['locked', 'claimed']);

      if (!claimsError && claims) {
        claimsChecked = claims.length;

        for (const claim of claims) {
          if (claim.status === 'claimed') {
            claimedMatters++;
            continue;
          }

          if (claim.status === 'locked') {
            const isExpired = claim.expires_at ? new Date(claim.expires_at).getTime() <= Date.now() : false;

            if (!isExpired) {
              activeLockedClaims++;
            } else {
              // Mark expired only if still locked, so a claim that landed meanwhile is never overwritten
              const { data: expiredRows, error: expireError } = await supabase
                .from('lead_claims')
                .update({ status: 'expired' })
                .eq('id', claim.id)
                .eq('status', 'locked')
                .select('id');

              if (expireError) {
                console.error('SLA watchdog: failed to expire hold, skipping cascade:', claim.id, expireError);
                continue;
              }
              if (!expiredRows || expiredRows.length === 0) {
                // Claimed or changed since we read it: nothing to cascade.
                continue;
              }
              expiredClaims++;

              // Emit crm.claim_outcome -> Leads so the cross-segment outbox records the hold expiry.
              if (claim.lead_id && claim.panel_firm_id) {
                try {
                  await emitHandshake({
                    kind: 'crm.claim_outcome',
                    idempotencyKey: `crm.claim_outcome:${claim.lead_id}:${claim.panel_firm_id}:hold_expired:${timestamp}`,
                    payload: {
                      leadId: claim.lead_id,
                      firmId: claim.panel_firm_id,
                      outcome: 'hold_expired',
                      recordedAt: timestamp,
                    },
                  });
                } catch (err) {
                  console.error('SLA watchdog: crm.claim_outcome emit failed:', err instanceof Error ? err.message : err);
                }
              }

              const previousFirmId = claim.panel_firm_id;
              const previousFirmName = claim.solicitor_panel?.firm_name || 'Primary Panel Firm';

              // Cascade to an active firm that has not held this lead before
              let newFirmId: string | undefined = undefined;
              let newFirmName: string | undefined = undefined;
              let action: SlaReroutedClaim['action'] = 'UNLOCKED_TO_POOL';

              const [
                { data: priorHolds, error: priorError },
                { data: activeFirms, error: firmsError },
                { data: leadRow, error: leadError },
              ] = await Promise.all([
                supabase.from('lead_claims').select('panel_firm_id').eq('dossier_id', claim.dossier_id),
                supabase.from('solicitor_panel').select('id, firm_name, email').eq('status', 'active'),
                claim.lead_id
                  ? supabase
                      .from('leads')
                      .select('no_match_email_sent_at, closed_at, partner_id, benchmark_data')
                      .eq('id', claim.lead_id)
                      .maybeSingle()
                  : Promise.resolve({ data: null, error: null }),
              ]);

              if (priorError || firmsError || leadError) {
                console.error('SLA watchdog: cascade lookup failed, lead left released:', claim.dossier_id, priorError || firmsError || leadError);
              } else if (!INTRODUCTIONS_OPEN) {
                // Introductions are switched off: an expired hold is released and never offered to another firm.
              } else if (leadRow?.no_match_email_sent_at || leadRow?.closed_at) {
                // Lead is closed (e.g. day-5 email sent, consent withdrawn, or erased): never offer again.
              } else if (String(leadRow?.partner_id || '').trim()) {
                // Partner-referred lead: exclusive to the referring partner firm (Privacy Policy §4). Never cascade.
              } else if (
                !consentAllowsMultipleFirms((leadRow?.benchmark_data as Record<string, unknown> | null)?.consent_version)
              ) {
                // Consent covers ONE firm only (lib/leads/consent-version.ts): never pass the lead to another
                // firm. It is released for a manual follow-up with the employee instead.
                // Ask the employee for fresh consent before introducing them to a second firm by hand.
                console.warn('SLA watchdog: one-firm consent, lead released for manual follow-up:', claim.dossier_id);
              } else {
                const alreadyHeld = new Set(
                  (priorHolds ?? []).map((row) => row.panel_firm_id as string | null).filter(Boolean)
                );
                if (previousFirmId) alreadyHeld.add(previousFirmId);
                const alt = (activeFirms ?? []).find((firm) => !alreadyHeld.has(firm.id));

                if (alt) {
                  const newClaimToken = typeof crypto !== 'undefined' && crypto.randomUUID
                    ? crypto.randomUUID()
                    : `claim_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

                  const { error: insertError } = await supabase.from('lead_claims').insert({
                    dossier_id: claim.dossier_id,
                    lead_id: claim.lead_id,
                    panel_firm_id: alt.id,
                    status: 'locked',
                    claim_token: newClaimToken,
                    locked_at: new Date().toISOString(),
                    expires_at: claimHoldExpiresAt(new Date()).toISOString(),
                    notes: `Passed on from ${previousFirmName} after the ${CLAIM_HOLD_LABEL} hold ended`,
                  });

                  if (insertError) {
                    console.error('SLA watchdog: failed to create the next hold:', claim.dossier_id, insertError);
                  } else {
                    newFirmId = alt.id;
                    newFirmName = alt.firm_name;
                    action = 'REROUTED_TO_PANEL';
                  }
                }
              }

              reroutedClaims.push({
                claimId: claim.id,
                dossierId: claim.dossier_id,
                previousFirmId: previousFirmId || 'unassigned',
                previousFirmName,
                newFirmId,
                newFirmName,
                action,
                expiredAt: claim.expires_at || timestamp,
                reroutedAt: new Date().toISOString(),
              });
            }
          }
        }
      }
    } catch (err) {
      console.warn('SLA watchdog database inspection non-fatal error:', err);
    }

    const totalResolved = claimedMatters + expiredClaims;
    const slaBreachRatePercent = totalResolved > 0
      ? Math.round((expiredClaims / totalResolved) * 100)
      : 0;

    const summary = expiredClaims > 0
      ? `SLA Watchdog processed ${claimsChecked} claims: ${expiredClaims} locks expired and rerouted (${slaBreachRatePercent}% breach rate).`
      : `SLA Watchdog processed ${claimsChecked} claims: no holds past their ${CLAIM_HOLD_LABEL} window.`;

    return {
      runId,
      timestamp,
      claimsChecked,
      activeLockedClaims,
      claimedMatters,
      expiredClaims,
      reroutedClaims,
      slaBreachRatePercent,
      summary,
    };
  }
}

export const slaWatchdogWorker = {
  name: 'SLA Watchdog Worker',
  description: 'Monitors active territorial holds and passes a lead to a firm that has not held it once the working-hours hold ends.',
  permittedTools: [matchAndLockTerritoryTool],
  execute: SlaWatchdogWorker.execute,
};
