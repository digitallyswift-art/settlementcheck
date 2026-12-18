/**
 * Sync Outcomes Ledger & Compute Learned Strategy Weights
 *
 * Daily closed-loop step (run by `.github/workflows/seo-watchdog-cron.yml`):
 *   1. Pull trailing 28-day GSC rows (display refresh only, live API only).
 *   2. `SeoOutcomesLedger.auditOutcomes()` writes clean post-change 7/14/28-day checkpoints.
 *   3. `SeoStrategyLearner.refreshFromLedger()` retrains strategy weights from eligible live outcomes.
 *
 * Exits non-zero only on unexpected errors. Missing GSC credentials are reported loudly but do
 * not fail the job (weights are still recomputed from existing checkpoints).
 */

import { GoogleSearchConsoleClient } from '../../lib/agentic-engine/services/gsc-client';
import { SeoOutcomesLedger } from '../../lib/agentic-engine/services/seo-outcomes-ledger';
import { SeoStrategyLearner } from '../../lib/agentic-engine/services/seo-strategy-learner';

async function main() {
  console.log('--- Outcomes Ledger Audit ---');
  const before = await SeoOutcomesLedger.getLedger();
  console.log(`Loaded ${before.length} ledger record(s).`);

  let trailingRows: Awaited<ReturnType<typeof GoogleSearchConsoleClient.pullLatestSearchData>>['rows'] | undefined;
  let rowsAreLive = false;
  try {
    const gsc = await GoogleSearchConsoleClient.pullLatestSearchData();
    trailingRows = gsc.rows;
    rowsAreLive = gsc.source === 'GSC_LIVE_API';
    if (!rowsAreLive) {
      console.warn(`[WARNING] GSC source is ${gsc.source}; trailing metrics will not be refreshed and archive data is never scored.`);
    }
  } catch (err: any) {
    console.error('[WARNING] GSC pull failed:', err?.message || err);
  }

  const audit = await SeoOutcomesLedger.auditOutcomes(trailingRows, { rowsAreLive });
  console.log(
    `Audited ${audit.auditedCount} live entr(ies): ${audit.checkpointsWritten} new clean checkpoint(s), ` +
      `${audit.uplifts} uplift, ${audit.steady} steady, ${audit.regressions} regression.`
  );
  if (audit.gscUnavailable) {
    console.error('[WARNING] Live GSC unavailable for some post-change windows; those checkpoints were deferred.');
  }
  console.log('Ledger Summary (seed fixtures excluded):', audit.summary);

  console.log('\n--- Learned Strategy Weights ---');
  const profile = await SeoStrategyLearner.refreshFromLedger(audit.ledger);
  console.log(`Learnable outcomes: ${profile.learnableOutcomes ?? 0} / ${profile.totalOutcomesAnalysed}`);
  console.log('Excluded from learning:', profile.excludedFromLearning);
  console.log('Strategy Weights:', profile.strategyWeights);
  console.log('Directives:', profile.orchestratorDirectives.guidance);
  console.log('\nSynchronisation complete.');
}

main().catch(err => {
  console.error('Error during ledger synchronisation:', err);
  process.exit(1);
});
