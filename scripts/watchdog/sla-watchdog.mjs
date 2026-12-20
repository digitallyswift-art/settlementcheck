#!/usr/bin/env node
/**
 * SettlementCheck Territorial SLA Watchdog (manual / local runner)
 * Expires holds that have run past their working-hours window and passes the lead
 * to an active panel firm that has not held it before. Hold length comes from
 * lib/leads/claim-hold.ts, the same source the production worker uses.
 *
 * Usage:
 *   npm run watchdog:sla
 *   npx tsx scripts/watchdog/sla-watchdog.mjs --daemon --interval=60
 */

import { createClient } from '@supabase/supabase-js';
import { CLAIM_HOLD_LABEL, claimHoldExpiresAt } from '../../lib/leads/claim-hold.ts';

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY environment variables are required.');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const isDaemon = process.argv.includes('--daemon');
const intervalArg = process.argv.find(a => a.startsWith('--interval='));
const intervalSeconds = intervalArg ? parseInt(intervalArg.split('=')[1], 10) : 60;

async function checkSlaWatchdog() {
  const timestamp = new Date().toISOString();
  console.log(`\n[${timestamp}] ⏱️  SLA Watchdog Inspection Running...`);

  let claims = [];
  try {
    const { data, error } = await supabase
      .from('lead_claims')
      .select('*, solicitor_panel(id, firm_name, email)')
      .in('status', ['locked', 'claimed']);

    if (error) {
      console.warn(`[WARN] Database query warning (may be offline / local mock): ${error.message}`);
    } else {
      claims = data || [];
    }
  } catch (err) {
    console.warn(`[WARN] Supabase connection error: ${err.message}`);
  }

  const now = Date.now();
  let lockedCount = 0;
  let claimedCount = 0;
  let expiredCount = 0;
  const actions = [];

  for (const claim of claims) {
    if (claim.status === 'claimed') {
      claimedCount++;
      continue;
    }

    if (claim.status === 'locked') {
      // A hold with no end time is treated as expired, matching the claim route (fail closed).
      const expiresAtMs = claim.expires_at ? new Date(claim.expires_at).getTime() : now;
      const remainingSec = Math.floor((expiresAtMs - now) / 1000);

      if (remainingSec > 0) {
        lockedCount++;
        const hoursLeft = Math.floor(remainingSec / 3600);
        const minutesLeft = Math.floor((remainingSec % 3600) / 60);
        console.log(`  🔒 Active hold: Dossier [${claim.dossier_id}] held by "${claim.solicitor_panel?.firm_name || 'Panel Firm'}" (${hoursLeft}h ${minutesLeft}m remaining)`);
      } else {
        console.log(`  ⚠️ HOLD ENDED: Dossier [${claim.dossier_id}] passed its ${CLAIM_HOLD_LABEL} hold.`);

        try {
          // 1. Mark expired only if still locked (never overwrite a claim that landed meanwhile)
          const { data: expiredRows, error: expireError } = await supabase
            .from('lead_claims')
            .update({ status: 'expired' })
            .eq('id', claim.id)
            .eq('status', 'locked')
            .select('id');

          if (expireError) {
            console.error(`  [ERROR] Could not expire hold ${claim.id}: ${expireError.message}`);
            continue;
          }
          if (!expiredRows || expiredRows.length === 0) {
            console.log(`  ↪ Hold ${claim.id} changed since it was read (likely claimed). Skipping.`);
            continue;
          }
          expiredCount++;

          // 2. Find an active firm that has not held this lead before
          const [
            { data: priorHolds, error: priorError },
            { data: activeFirms, error: firmsError },
            { data: leadRow, error: leadError },
          ] = await Promise.all([
            supabase.from('lead_claims').select('panel_firm_id').eq('dossier_id', claim.dossier_id),
            supabase.from('solicitor_panel').select('id, firm_name, email').eq('status', 'active'),
            claim.lead_id
              ? supabase.from('leads').select('no_match_email_sent_at').eq('id', claim.lead_id).maybeSingle()
              : Promise.resolve({ data: null, error: null }),
          ]);
          if (priorError || firmsError || leadError) {
            throw new Error((priorError || firmsError || leadError).message);
          }
          if (leadRow?.no_match_email_sent_at) {
            actions.push(`Released dossier [${claim.dossier_id}]: day-5 email already sent, not passed on`);
            console.log(`  🔓 Day-5 email already sent for this lead. Not passed to another firm.`);
            continue;
          }
          const alreadyHeld = new Set((priorHolds || []).map(r => r.panel_firm_id).filter(Boolean));
          if (claim.panel_firm_id) alreadyHeld.add(claim.panel_firm_id);
          const nextFirm = (activeFirms || []).find(f => !alreadyHeld.has(f.id));

          if (nextFirm) {
            const newClaimToken = `claim_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

            const { error: insertError } = await supabase.from('lead_claims').insert({
              dossier_id: claim.dossier_id,
              lead_id: claim.lead_id,
              panel_firm_id: nextFirm.id,
              status: 'locked',
              claim_token: newClaimToken,
              locked_at: new Date().toISOString(),
              expires_at: claimHoldExpiresAt(new Date()).toISOString(),
              notes: `Passed on from firm [${claim.panel_firm_id}] after the ${CLAIM_HOLD_LABEL} hold ended`,
            });
            if (insertError) throw new Error(insertError.message);

            actions.push(`Passed dossier [${claim.dossier_id}] to "${nextFirm.firm_name}"`);
            console.log(`  ⚡ Passed on to "${nextFirm.firm_name}" (new ${CLAIM_HOLD_LABEL} hold started).`);
          } else {
            actions.push(`Released dossier [${claim.dossier_id}] to unreserved general panel queue`);
            console.log(`  🔓 [QUEUE UNLOCKED] Matter released to general panel pool.`);
          }
        } catch (cascadeErr) {
          console.error(`  [ERROR] Cascade reroute failed:`, cascadeErr.message);
        }
      }
    }
  }

  console.log(`--- SLA Watchdog Summary ---`);
  console.log(`• Total Claims Monitored: ${claims.length}`);
  console.log(`• Active Enforced Locks:  ${lockedCount}`);
  console.log(`• Claimed & Retained:     ${claimedCount}`);
  console.log(`• Expired & Cascaded:     ${expiredCount}`);
  console.log(`• Status:                 ${expiredCount > 0 ? 'FAILOVER ACTIONS EXECUTED' : 'ALL LOCKS HEALTHY'}\n`);
}

async function main() {
  console.log('======================================================');
  console.log(`⏱️  SettlementCheck Territorial SLA Watchdog (${CLAIM_HOLD_LABEL} hold)`);
  console.log('======================================================');

  if (isDaemon) {
    console.log(`[DAEMON MODE] Polling every ${intervalSeconds} seconds. Press Ctrl+C to terminate.`);
    await checkSlaWatchdog();
    setInterval(checkSlaWatchdog, intervalSeconds * 1000);
  } else {
    await checkSlaWatchdog();
    console.log('✅ Single-pass inspection finished.');
  }
}

main().catch(err => {
  console.error('Watchdog process encountered fatal error:', err);
  process.exit(1);
});
