/**
 * Statutory Drift Watcher CLI
 * Monitors legislation.gov.uk, GOV.UK, HMRC EIM, and Judiciary UK Vento guidance.
 *
 * Usage:
 *   npx tsx scripts/sentinel/statutory-drift-watcher.ts [--dry-run] [--apply] [--simulate-next-year]
 */

import fs from 'fs';
import path from 'path';
import { runStatutoryDriftCheck } from '../../lib/agentic-engine/workers/statutory-drift-worker';
import {
  buildStatutoryDriftAlertEmailPayload,
  generateUpdatedGoldenCases,
  GoldenCaseEntry,
  sendStatutoryDriftAlertEmail,
} from '../../lib/agentic-engine/services/statutory-drift-watcher';

const DRY_RUN = process.argv.includes('--dry-run');
const PREVIEW_EMAIL = process.argv.includes('--preview-email');
const APPLY = process.argv.includes('--apply') && !DRY_RUN && !PREVIEW_EMAIL;
const NOTIFY = APPLY || process.argv.includes('--notify');
const SIMULATE_NEXT_YEAR = process.argv.includes('--simulate-next-year');

const RATES_PATH = path.resolve('lib/statutory-rates.ts');
const GOLDEN_CASES_PATH = path.resolve('scripts/evals/golden-cases.json');
const OUTPUT_DIR = path.resolve('data/statutory-drift');
const SNAPSHOT_PATH = path.join(OUTPUT_DIR, 'latest-snapshot.json');
const PR_SUMMARY_PATH = path.join(OUTPUT_DIR, 'latest-pr-summary.md');

async function main() {
  console.log('====================================================');
  console.log(' SettlementCheck Statutory Drift Watcher            ');
  console.log('====================================================');
  console.log(`Mode: ${DRY_RUN ? 'DRY_RUN' : APPLY ? 'APPLY' : 'CHECK_ONLY'} | Simulate: ${SIMULATE_NEXT_YEAR}`);

  const currentRatesSource = fs.readFileSync(RATES_PATH, 'utf8');
  const currentGoldenCases = JSON.parse(fs.readFileSync(GOLDEN_CASES_PATH, 'utf8')) as GoldenCaseEntry[];

  const report = await runStatutoryDriftCheck({
    currentStatutoryRatesSource: currentRatesSource,
    currentGoldenCases,
    simulateNextYear: SIMULATE_NEXT_YEAR,
    skipNetworkFetch: SIMULATE_NEXT_YEAR,
  });

  console.log(`Checked at: ${report.checkedAt}`);
  for (const src of report.sources) {
    console.log(`  - [${src.ok ? 'OK' : 'WARN'}] ${src.name} (${src.status ?? src.error ?? 'unknown'})`);
  }

  if (report.validationErrors.length > 0) {
    console.error('Validation errors in proposed rates:');
    for (const err of report.validationErrors) {
      console.error(`  ✗ ${err}`);
    }
    if (NOTIFY) {
      await sendStatutoryDriftAlertEmail(report, { dryRun: DRY_RUN });
    }
    process.exit(1);
  }

  if (!report.hasDrift || !report.proposed) {
    console.log('No statutory rate drift detected. All active rates match official sources.');
    if (NOTIFY) {
      const alertResult = await sendStatutoryDriftAlertEmail(report, { dryRun: DRY_RUN });
      if (alertResult.sent) {
        console.log(`Source warning email sent (${alertResult.emailId}) to ${alertResult.recipients?.join(', ')}`);
      }
    }
    if (APPLY) {
      fs.mkdirSync(OUTPUT_DIR, { recursive: true });
      fs.writeFileSync(
        SNAPSHOT_PATH,
        JSON.stringify({ checkedAt: report.checkedAt, hasDrift: false, sources: report.sources.map(({ id, ok, status, lastUpdated, error }) => ({ id, ok, status, lastUpdated, error })) }, null, 2),
      );
    }
    return;
  }

  console.log(`\nStatutory drift detected for ${report.proposed.taxYearLabel} (effective ${report.proposed.effectiveDate}):`);
  for (const d of report.diffs) {
    console.log(`  • ${d.field} (${d.statute}): ${d.currentValue} -> ${d.proposedValue}`);
  }
  console.log(`  • New golden boundary cases: ${report.addedGoldenCases?.length ?? 0}`);

  if (APPLY) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });

    if (report.updatedStatutoryRatesContent && report.updatedStatutoryRatesContent !== currentRatesSource) {
      fs.writeFileSync(RATES_PATH, report.updatedStatutoryRatesContent, 'utf8');
      console.log(`Updated ${RATES_PATH}`);
    }

    const { merged, added } = generateUpdatedGoldenCases(currentGoldenCases, report.proposed);
    if (added.length > 0) {
      fs.writeFileSync(GOLDEN_CASES_PATH, JSON.stringify(merged, null, 2) + '\n', 'utf8');
      console.log(`Updated ${GOLDEN_CASES_PATH} (+${added.length} cases)`);
    }

    if (report.prSummaryMarkdown) {
      fs.writeFileSync(PR_SUMMARY_PATH, report.prSummaryMarkdown + '\n', 'utf8');
      console.log(`Wrote PR summary to ${PR_SUMMARY_PATH}`);
    }

    fs.writeFileSync(
      SNAPSHOT_PATH,
      JSON.stringify(
        {
          checkedAt: report.checkedAt,
          hasDrift: true,
          taxYear: report.proposed.taxYear,
          effectiveDate: report.proposed.effectiveDate,
          diffs: report.diffs,
        },
        null,
        2,
      ),
    );

    if (NOTIFY) {
      const alertResult = await sendStatutoryDriftAlertEmail(report, { dryRun: DRY_RUN });
      console.log(
        alertResult.sent
          ? `Alert email sent (${alertResult.emailId}) to ${alertResult.recipients?.join(', ')}`
          : `Alert email skipped: ${alertResult.reason}`,
      );
    }
  } else if (PREVIEW_EMAIL) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    const driftPayload = buildStatutoryDriftAlertEmailPayload(report, {
      prUrl: 'https://github.com/settlementcheck/settlementcheck/pull/999',
    });
    if (driftPayload) {
      const driftPreviewPath = path.join(OUTPUT_DIR, 'staged-email-preview.html');
      fs.writeFileSync(driftPreviewPath, driftPayload.html, 'utf8');
      console.log(`\n[Staged Email Preview 1: Rate Change Detected]`);
      console.log(`From:    ${driftPayload.from}`);
      console.log(`To:      ${driftPayload.to.join(', ')}`);
      console.log(`Subject: ${driftPayload.subject}`);
      console.log(`HTML:    ${driftPreviewPath}`);
    }

    const warningPayload = buildStatutoryDriftAlertEmailPayload({
      checkedAt: report.checkedAt,
      hasDrift: false,
      validationErrors: [],
      diffs: [],
      sources: [
        {
          id: 'legislation_gov_uk',
          name: 'legislation.gov.uk — Employment Rights (Increase of Limits) Order',
          url: 'https://www.legislation.gov.uk/uksi?title=Employment+Rights+%28Increase+of+Limits%29',
          ok: false,
          status: 503,
          excerpt: '',
          error: 'HTTP 503',
        },
        {
          id: 'gov_uk_limits',
          name: 'GOV.UK — Employment Rights: Increase of Limits',
          url: 'https://www.gov.uk/api/content/government/publications/employment-rights-increase-of-limits',
          ok: true,
          status: 200,
          excerpt: '',
        },
      ],
    });
    if (warningPayload) {
      const warningPreviewPath = path.join(OUTPUT_DIR, 'staged-warning-email-preview.html');
      fs.writeFileSync(warningPreviewPath, warningPayload.html, 'utf8');
      console.log(`\n[Staged Email Preview 2: Source Fetch Warning]`);
      console.log(`From:    ${warningPayload.from}`);
      console.log(`To:      ${warningPayload.to.join(', ')}`);
      console.log(`Subject: ${warningPayload.subject}`);
      console.log(`HTML:    ${warningPreviewPath}`);
    }
  } else {
    console.log('\nDry-run / check-only mode: no files modified.');
  }
}

main().catch((err) => {
  console.error('Statutory Drift Watcher failed:', err);
  process.exit(1);
});
