/**
 * Statutory Drift Watcher Worker
 * Orchestrates weekly monitoring of UK statutory sources, rate diffing,
 * golden-case generation, and PR summary creation.
 */

import { STATUTORY_RATES_2026_27, VENTO_BANDS_2026_27 } from '@/lib/statutory-rates';
import {
  buildPrSummaryMarkdown,
  buildSimulatedNextYearAnnouncement,
  computeStatutoryDiff,
  detectStatutoryAnnouncement,
  fetchStatutorySources,
  generateUpdatedGoldenCases,
  GoldenCaseEntry,
  patchStatutoryRatesFile,
  ProposedStatutoryUpdate,
  StatutoryDriftReport,
  validateProposedRates,
} from '../services/statutory-drift-watcher';

export interface RunStatutoryDriftOptions {
  currentStatutoryRatesSource?: string;
  currentGoldenCases?: GoldenCaseEntry[];
  simulateNextYear?: boolean;
  skipNetworkFetch?: boolean;
}

export async function runStatutoryDriftCheck(
  options: RunStatutoryDriftOptions = {},
): Promise<StatutoryDriftReport> {
  const checkedAt = new Date().toISOString();
  const sources = options.skipNetworkFetch ? [] : await fetchStatutorySources();

  const proposed: ProposedStatutoryUpdate | null = options.simulateNextYear
    ? buildSimulatedNextYearAnnouncement()
    : await detectStatutoryAnnouncement(sources, STATUTORY_RATES_2026_27, VENTO_BANDS_2026_27);

  if (!proposed) {
    return {
      checkedAt,
      sources,
      hasDrift: false,
      validationErrors: [],
      diffs: [],
    };
  }

  const validationErrors = validateProposedRates(proposed);
  if (validationErrors.length > 0) {
    return {
      checkedAt,
      sources,
      hasDrift: false,
      validationErrors,
      diffs: [],
      proposed,
    };
  }

  const diffs = computeStatutoryDiff(STATUTORY_RATES_2026_27, VENTO_BANDS_2026_27, proposed);
  if (diffs.length === 0) {
    return {
      checkedAt,
      sources,
      hasDrift: false,
      validationErrors: [],
      diffs: [],
      proposed,
    };
  }

  const updatedStatutoryRatesContent = options.currentStatutoryRatesSource
    ? patchStatutoryRatesFile(options.currentStatutoryRatesSource, proposed)
    : undefined;

  const goldenResult = options.currentGoldenCases
    ? generateUpdatedGoldenCases(options.currentGoldenCases, proposed)
    : { merged: [], added: [] };

  const prSummaryMarkdown = buildPrSummaryMarkdown(proposed, diffs, goldenResult.added);

  return {
    checkedAt,
    sources,
    hasDrift: true,
    validationErrors: [],
    diffs,
    proposed,
    updatedStatutoryRatesContent,
    addedGoldenCases: goldenResult.added,
    prSummaryMarkdown,
  };
}
