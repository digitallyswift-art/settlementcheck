/**
 * Graph 2 Loop 3 — Deterministic Commercial Cohort Classifier & Attribution Helpers
 *
 * Pure TypeScript (zero LLM calls, zero side effects) so Loop 3's commercial
 * classification and verified-lead attribution are 100% reproducible and testable.
 *
 * Implements a 3-tier evidence classifier to prevent small-sample poisoning:
 * - CONFIRMED_WINNER:         >= 1 verified lead, OR >= 3 unique calculator starts,
 *                             OR strong Day 28+ search traction (>= 250 impr & >= 10 clicks)
 * - CONFIRMED_UNDERPERFORMER: Day 60+ with meaningful traffic (>= 200 impr & >= 10 clicks)
 *                             but 0 calculator starts and 0 leads (when telemetry is live),
 *                             OR Day 28+ with 0 impressions (indexing failure)
 * - INCUBATING:               Insufficient sample size — do NOT pollute AI memory yet
 */

export type CohortCommercialTier =
  | 'CONFIRMED_WINNER'
  | 'CONFIRMED_UNDERPERFORMER'
  | 'INCUBATING';

export interface LeadAttributionRow {
  email?: string | null;
  email_verified?: boolean | null;
  source_url?: string | null;
  benchmark_data?: Record<string, unknown> | null;
  created_at?: string | null;
}

export interface CohortClassificationInput {
  ageDays: number;
  impressions: number;
  clicks: number;
  /** `null` means GA4 telemetry was unavailable (never treat null as 0). */
  calcStarts: number | null;
  /** `null` means Supabase leads telemetry was unavailable. */
  verifiedLeads: number | null;
}

export interface CohortClassificationResult {
  tier: CohortCommercialTier;
  shouldDistillMemory: boolean;
  reason: string;
}

const TEST_EMAIL_PATTERNS = [
  /canary/i,
  /\+test@/i,
  /^test[@._-]/i,
  /@example\.(com|co\.uk|org)$/i,
  /@settlementcheck\.co\.uk$/i,
];

/**
 * Normalises a raw URL or path to a canonical `/guides/<slug>/` route if it points
 * to a specific guide page; returns `null` for non-guide paths or `/guides/` index.
 */
export function normaliseGuidePath(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let pathname = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      pathname = new URL(trimmed).pathname;
    } catch {
      return null;
    }
  } else {
    pathname = trimmed.split('?')[0].split('#')[0];
  }

  if (!pathname.startsWith('/')) {
    pathname = `/${pathname}`;
  }
  if (!pathname.endsWith('/')) {
    pathname = `${pathname}/`;
  }
  pathname = pathname.toLowerCase();

  // Must be a specific guide slug: `/guides/<slug>/`
  const match = pathname.match(/^\/guides\/([a-z0-9-]+)\/$/);
  return match ? `/guides/${match[1]}/` : null;
}

/**
 * Returns true only for genuine, OTP-verified commercial employee leads
 * (excludes unverified leads and canary/test submissions).
 */
export function isVerifiedCommercialLead(lead: LeadAttributionRow): boolean {
  if (lead.email_verified !== true) return false;

  const benchmark = lead.benchmark_data;
  if (benchmark && typeof benchmark === 'object') {
    if (benchmark.isTest === true || benchmark.is_test === true || benchmark.canary === true) {
      return false;
    }
  }

  const email = (lead.email || '').trim().toLowerCase();
  if (!email) return false;
  if (TEST_EMAIL_PATTERNS.some((re) => re.test(email))) {
    return false;
  }

  return true;
}

/**
 * Resolves the first-touch guide path attributed to a lead, prioritising:
 * 1. `benchmark_data.firstGuidePath`
 * 2. `benchmark_data.firstLandingPath`
 * 3. `source_url`
 */
export function extractAttributedGuidePath(lead: LeadAttributionRow): string | null {
  const benchmark = lead.benchmark_data;
  if (benchmark && typeof benchmark === 'object') {
    const firstGuide = normaliseGuidePath(
      typeof benchmark.firstGuidePath === 'string' ? benchmark.firstGuidePath : null
    );
    if (firstGuide) return firstGuide;

    const firstLanding = normaliseGuidePath(
      typeof benchmark.firstLandingPath === 'string' ? benchmark.firstLandingPath : null
    );
    if (firstLanding) return firstLanding;
  }

  return normaliseGuidePath(lead.source_url);
}

/**
 * Aggregates verified commercial leads by `/guides/<slug>/` path.
 */
export function aggregateVerifiedLeadsByGuide(rows: LeadAttributionRow[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (!isVerifiedCommercialLead(row)) continue;
    const guidePath = extractAttributedGuidePath(row);
    if (!guidePath) continue;
    counts.set(guidePath, (counts.get(guidePath) || 0) + 1);
  }
  return counts;
}

/**
 * 3-tier commercial classifier for Graph 2 launch cohorts (Day 28 & Day 60).
 */
export function classifyLaunchCohortOutcome(
  input: CohortClassificationInput
): CohortClassificationResult {
  const { ageDays, impressions, clicks, calcStarts, verifiedLeads } = input;
  const leadsCount = verifiedLeads ?? 0;
  const calcCount = calcStarts ?? 0;

  if (leadsCount >= 1) {
    return {
      tier: 'CONFIRMED_WINNER',
      shouldDistillMemory: true,
      reason: `Commercial winner: ${leadsCount} verified solicitor lead(s) attributed (calcStarts=${calcStarts ?? 'N/A'}, impr=${impressions}, clicks=${clicks}).`,
    };
  }

  if (calcCount >= 3) {
    return {
      tier: 'CONFIRMED_WINNER',
      shouldDistillMemory: true,
      reason: `Commercial winner: ${calcCount} calculator starts attributed (impr=${impressions}, clicks=${clicks}).`,
    };
  }

  if (ageDays >= 28 && impressions >= 250 && clicks >= 10) {
    return {
      tier: 'CONFIRMED_WINNER',
      shouldDistillMemory: true,
      reason: `Strong search traction at Day ${ageDays}: ${impressions} impressions, ${clicks} clicks (calcStarts=${calcStarts ?? 'N/A'}, leads=${verifiedLeads ?? 'N/A'}).`,
    };
  }

  if (ageDays >= 28 && impressions === 0) {
    return {
      tier: 'CONFIRMED_UNDERPERFORMER',
      shouldDistillMemory: true,
      reason: `Indexing/demand failure at Day ${ageDays}: 0 GSC impressions.`,
    };
  }

  // Only declare a commercial underperformer at Day 60+ when we actually have live commercial telemetry
  if (
    ageDays >= 60 &&
    impressions >= 200 &&
    clicks >= 10 &&
    calcStarts !== null &&
    calcStarts === 0 &&
    verifiedLeads !== null &&
    verifiedLeads === 0
  ) {
    return {
      tier: 'CONFIRMED_UNDERPERFORMER',
      shouldDistillMemory: true,
      reason: `Commercial underperformer at Day ${ageDays}: ${impressions} impressions & ${clicks} clicks but 0 calculator starts and 0 verified leads.`,
    };
  }

  return {
    tier: 'INCUBATING',
    shouldDistillMemory: false,
    reason: `Insufficient sample size at Day ${ageDays} (impr=${impressions}, clicks=${clicks}, calcStarts=${calcStarts ?? 'N/A'}, leads=${verifiedLeads ?? 'N/A'}); deferring memory distillation until Day 60.`,
  };
}
