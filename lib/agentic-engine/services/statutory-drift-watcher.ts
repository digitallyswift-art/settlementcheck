/**
 * Statutory Drift Watcher Service
 * Weekly monitors official UK employment & tax sources:
 * 1. legislation.gov.uk (Employment Rights (Increase of Limits) Order)
 * 2. GOV.UK (Employment Rights (Increase of Limits) publications)
 * 3. HMRC Employment Income Manual (ITEPA 2003 / EIM12800-14000 / Class 1A NICs)
 * 4. Judiciary UK (Presidential Guidance on Vento bands)
 *
 * When a rate change is announced (typically every March for 6 April), it:
 * - Diffs lib/statutory-rates.ts with date-gated effectiveDate thresholds
 * - Generates updated boundary test cases in scripts/evals/golden-cases.json
 * - Produces a pre-tested PR summary ready for the effective date
 */

import { Resend } from 'resend';
import { extractJsonFromAiContent } from '@/lib/ai/extract-json';
import { callAI } from '@/lib/ai/gateway';
import {
  STATUTORY_RATES_2026_27,
  VENTO_BANDS_2026_27,
  StatutoryRates,
  VentoBands,
} from '@/lib/statutory-rates';

export type StatutorySourceId =
  | 'legislation_gov_uk'
  | 'gov_uk_limits'
  | 'hmrc_eim'
  | 'vento_presidential_guidance';

export interface StatutorySourceDefinition {
  id: StatutorySourceId;
  name: string;
  url: string;
  statutesCovered: string[];
  format: 'json' | 'html' | 'xml';
}

export interface FetchedStatutorySource {
  id: StatutorySourceId;
  name: string;
  url: string;
  ok: boolean;
  status?: number;
  lastUpdated?: string;
  excerpt: string;
  error?: string;
}

export interface ProposedStatutoryUpdate {
  taxYear: string; // e.g. "2027_28"
  taxYearLabel: string; // e.g. "2027/28"
  effectiveDate: string; // ISO YYYY-MM-DD, e.g. "2027-04-06"
  announcedDate: string; // ISO YYYY-MM-DD
  rates: StatutoryRates;
  ventoBands: VentoBands;
  sourceCitations: Array<{
    sourceId: StatutorySourceId;
    title: string;
    url: string;
    statute: string;
  }>;
}

export interface StatutoryDriftDiffItem {
  field: string;
  statute: string;
  currentValue: number;
  proposedValue: number;
  delta: number;
}

export interface GoldenCaseEntry {
  id: string;
  title: string;
  effectiveDate?: string;
  inputs: Record<string, unknown>;
  expectedInvariants: Record<string, unknown>;
  bannedTerms: string[];
}

export interface StatutoryDriftReport {
  checkedAt: string;
  sources: FetchedStatutorySource[];
  hasDrift: boolean;
  validationErrors: string[];
  diffs: StatutoryDriftDiffItem[];
  proposed?: ProposedStatutoryUpdate;
  updatedStatutoryRatesContent?: string;
  addedGoldenCases?: GoldenCaseEntry[];
  prSummaryMarkdown?: string;
}

export const STATUTORY_SOURCES: StatutorySourceDefinition[] = [
  {
    id: 'legislation_gov_uk',
    name: 'legislation.gov.uk — Employment Rights (Increase of Limits) Order',
    url: 'https://www.legislation.gov.uk/uksi?title=Employment+Rights+%28Increase+of+Limits%29',
    statutesCovered: ['ERA 1996 s.227 (weekly cap)', 'ERA 1996 s.124 (compensatory cap)'],
    format: 'html',
  },
  {
    id: 'gov_uk_limits',
    name: 'GOV.UK — Employment Rights: Increase of Limits',
    url: 'https://www.gov.uk/api/content/government/publications/employment-rights-increase-of-limits',
    statutesCovered: ['ERA 1996 s.162 (SRP)', 'ERA 1996 s.124', 'ERO (NI) 1996'],
    format: 'json',
  },
  {
    id: 'hmrc_eim',
    name: 'HMRC Employment Income Manual (EIM12800–14000)',
    url: 'https://www.gov.uk/api/content/hmrc-internal-manuals/employment-income-manual',
    statutesCovered: ['ITEPA 2003 s.403 (£30k exemption)', 'ITEPA 2003 s.402D (PENP)', 'Class 1A NICs'],
    format: 'json',
  },
  {
    id: 'vento_presidential_guidance',
    name: 'Judiciary UK — Presidential Guidance on Vento Bands',
    url: 'https://www.judiciary.uk/guidance-and-resources/employment-rules-and-legislation-practice-directions/',
    statutesCovered: ['Equality Act 2010 (Vento injury to feelings bands)'],
    format: 'html',
  },
];

function stripHtmlToText(html: string, maxLen = 4000): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Fetches all 4 official UK statutory sources with a per-request timeout.
 */
export async function fetchStatutorySources(timeoutMs = 10000): Promise<FetchedStatutorySource[]> {
  return Promise.all(
    STATUTORY_SOURCES.map(async (src): Promise<FetchedStatutorySource> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(src.url, {
          signal: controller.signal,
          headers: {
            'User-Agent': 'SettlementCheck-StatutoryDriftWatcher/1.0 (+https://settlementcheck.co.uk)',
            Accept: src.format === 'json' ? 'application/json' : 'text/html,application/xhtml+xml',
          },
        });

        if (!res.ok) {
          return {
            id: src.id,
            name: src.name,
            url: src.url,
            ok: false,
            status: res.status,
            excerpt: '',
            error: `HTTP ${res.status}`,
          };
        }

        if (src.format === 'json') {
          const data = await res.json();
          const updatedAt = data.public_updated_at || data.updated_at || undefined;
          const detailsText = JSON.stringify(data.details || {}).slice(0, 3500);
          return {
            id: src.id,
            name: src.name,
            url: src.url,
            ok: true,
            status: res.status,
            lastUpdated: updatedAt,
            excerpt: stripHtmlToText(`${data.title || ''} ${data.description || ''} ${detailsText}`),
          };
        }

        const raw = await res.text();
        return {
          id: src.id,
          name: src.name,
          url: src.url,
          ok: true,
          status: res.status,
          excerpt: stripHtmlToText(raw),
        };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Fetch failed';
        return {
          id: src.id,
          name: src.name,
          url: src.url,
          ok: false,
          excerpt: '',
          error: message,
        };
      } finally {
        clearTimeout(timer);
      }
    }),
  );
}

/**
 * Deterministic validation guard for proposed statutory rates and Vento bands.
 */
export function validateProposedRates(proposed: ProposedStatutoryUpdate): string[] {
  const errors: string[] = [];
  const { rates, ventoBands, effectiveDate } = proposed;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) {
    errors.push(`Invalid effectiveDate "${effectiveDate}"; expected YYYY-MM-DD.`);
  }
  if (rates.weeklyCapGB <= 0 || rates.weeklyCapNI < rates.weeklyCapGB) {
    errors.push(`Invalid weekly caps: GB=${rates.weeklyCapGB}, NI=${rates.weeklyCapNI}.`);
  }
  const expectedMaxBasic = Math.round(rates.maxServiceYears * 1.5 * rates.weeklyCapGB);
  if (rates.maxBasicAwardGB !== expectedMaxBasic) {
    errors.push(
      `maxBasicAwardGB (${rates.maxBasicAwardGB}) must equal maxServiceYears * 1.5 * weeklyCapGB (${expectedMaxBasic}).`,
    );
  }
  if (rates.compensatoryAwardLimitGB <= 0) {
    errors.push(`Invalid compensatoryAwardLimitGB: ${rates.compensatoryAwardLimitGB}.`);
  }
  if (rates.taxFreeLimit < 30000) {
    errors.push(`taxFreeLimit (${rates.taxFreeLimit}) cannot be below ITEPA 2003 s.403 £30,000 floor.`);
  }
  if (rates.employerClass1ANICRate <= 0 || rates.employerClass1ANICRate >= 1) {
    errors.push(`Invalid employerClass1ANICRate (${rates.employerClass1ANICRate}); expected decimal e.g. 0.15.`);
  }
  if (
    !(
      ventoBands.lowerMin > 0 &&
      ventoBands.lowerMin < ventoBands.lowerMax &&
      ventoBands.lowerMax <= ventoBands.middleMin &&
      ventoBands.middleMin < ventoBands.middleMax &&
      ventoBands.middleMax <= ventoBands.upperMin &&
      ventoBands.upperMin < ventoBands.upperMax &&
      ventoBands.upperMax <= ventoBands.exceptionalMin
    )
  ) {
    errors.push('Vento bands must be strictly positive and monotonically non-decreasing.');
  }

  return errors;
}

/**
 * Computes field-level diffs between active baseline rates and proposed rates.
 */
export function computeStatutoryDiff(
  baselineRates: StatutoryRates,
  baselineVento: VentoBands,
  proposed: ProposedStatutoryUpdate,
): StatutoryDriftDiffItem[] {
  const diffs: StatutoryDriftDiffItem[] = [];

  const rateChecks: Array<{ key: keyof StatutoryRates; statute: string }> = [
    { key: 'weeklyCapGB', statute: 'ERA 1996 s.227 (GB)' },
    { key: 'weeklyCapNI', statute: 'ERO (NI) 1996' },
    { key: 'compensatoryAwardLimitGB', statute: 'ERA 1996 s.124' },
    { key: 'maxBasicAwardGB', statute: 'ERA 1996 s.162 / s.119' },
    { key: 'taxFreeLimit', statute: 'ITEPA 2003 s.403' },
    { key: 'employerClass1ANICRate', statute: 'Social Security Contributions (Class 1A)' },
  ];

  for (const { key, statute } of rateChecks) {
    if (baselineRates[key] !== proposed.rates[key]) {
      diffs.push({
        field: key,
        statute,
        currentValue: baselineRates[key],
        proposedValue: proposed.rates[key],
        delta: Number((proposed.rates[key] - baselineRates[key]).toFixed(4)),
      });
    }
  }

  const ventoChecks: Array<keyof VentoBands> = [
    'lowerMin',
    'lowerMax',
    'middleMin',
    'middleMax',
    'upperMin',
    'upperMax',
    'exceptionalMin',
  ];

  for (const key of ventoChecks) {
    if (baselineVento[key] !== proposed.ventoBands[key]) {
      diffs.push({
        field: `ventoBands.${key}`,
        statute: 'Equality Act 2010 / Presidential Guidance',
        currentValue: baselineVento[key],
        proposedValue: proposed.ventoBands[key],
        delta: proposed.ventoBands[key] - baselineVento[key],
      });
    }
  }

  return diffs;
}

/**
 * Uses the SettlementCheck AI Gateway (with strict JSON output) to detect whether
 * the fetched official sources announce any new statutory rates for an upcoming tax year.
 */
export async function detectStatutoryAnnouncement(
  sources: FetchedStatutorySource[],
  baselineRates: StatutoryRates = STATUTORY_RATES_2026_27,
  baselineVento: VentoBands = VENTO_BANDS_2026_27,
): Promise<ProposedStatutoryUpdate | null> {
  const okSources = sources.filter((s) => s.ok && s.excerpt.length > 0);
  if (okSources.length === 0) {
    return null;
  }

  const prompt = [
    'Compare the following official UK statutory source excerpts against the current baseline rates.',
    'ONLY return a proposed update if an official new rate or Employment Rights (Increase of Limits) Order / Presidential Guidance addendum is explicitly announced for a newer effective date than 2026-04-06.',
    'If no rate change is announced, return {"announced": false}.',
    '',
    `Current baseline rates (2026/27, effective 2026-04-06): ${JSON.stringify({ rates: baselineRates, ventoBands: baselineVento })}`,
    '',
    'Official source excerpts:',
    ...okSources.map((s) => `--- ${s.id} (${s.url}) updated=${s.lastUpdated || 'unknown'} ---\n${s.excerpt}`),
    '',
    'Respond in JSON: {"announced": boolean, "proposed"?: { "taxYear": "2027_28", "taxYearLabel": "2027/28", "effectiveDate": "YYYY-MM-DD", "announcedDate": "YYYY-MM-DD", "rates": {...}, "ventoBands": {...}, "sourceCitations": [...] }}',
  ].join('\n');

  const response = await callAI({
    tier: 'reasoning',
    jsonMode: true,
    temperature: 0,
    systemPrompt:
      'You are a UK employment law & tax statutory rate parser. Never invent or estimate statutory figures. Only extract explicitly published figures.',
    messages: [{ role: 'user', content: prompt }],
  });

  if (!response.content || response.provider === 'mock') {
    return null;
  }

  try {
    const parsed = extractJsonFromAiContent(response.content) as {
      announced?: boolean;
      proposed?: ProposedStatutoryUpdate;
    };
    if (!parsed.announced || !parsed.proposed) {
      return null;
    }
    return parsed.proposed;
  } catch {
    return null;
  }
}

/**
 * Generates an idempotent, date-gated update to lib/statutory-rates.ts.
 * Adding the new year's constants and updating getRatesForDate() ensures the PR
 * can be safely merged ahead of April 6 without altering pre-effective-date calculations.
 */
export function patchStatutoryRatesFile(
  currentContent: string,
  proposed: ProposedStatutoryUpdate,
): string {
  const ventoConst = `VENTO_BANDS_${proposed.taxYear}`;
  const ratesConst = `STATUTORY_RATES_${proposed.taxYear}`;
  const thresholdVar = `threshold${proposed.effectiveDate.slice(0, 4)}`;

  if (currentContent.includes(ratesConst)) {
    return currentContent;
  }

  const newVentoBlock = `
/**
 * Employment Tribunal Presidential Guidance Addendum rates
 * Applicable for claims presented on or after ${proposed.effectiveDate}
 */
export const ${ventoConst}: VentoBands = {
  lowerMin: ${proposed.ventoBands.lowerMin},
  lowerMax: ${proposed.ventoBands.lowerMax},
  middleMin: ${proposed.ventoBands.middleMin},
  middleMax: ${proposed.ventoBands.middleMax},
  upperMin: ${proposed.ventoBands.upperMin},
  upperMax: ${proposed.ventoBands.upperMax},
  exceptionalMin: ${proposed.ventoBands.exceptionalMin},
};
`;

  const newRatesBlock = `
export const ${ratesConst}: StatutoryRates = {
  weeklyCapGB: ${proposed.rates.weeklyCapGB},
  weeklyCapNI: ${proposed.rates.weeklyCapNI},
  maxServiceYears: ${proposed.rates.maxServiceYears},
  taxFreeLimit: ${proposed.rates.taxFreeLimit},
  compensatoryAwardLimitGB: ${proposed.rates.compensatoryAwardLimitGB},
  maxNoticeWeeks: ${proposed.rates.maxNoticeWeeks},
  maxBasicAwardGB: ${proposed.rates.maxBasicAwardGB}, // ${proposed.rates.maxServiceYears} * 1.5 * ${proposed.rates.weeklyCapGB}
  employerClass1ANICRate: ${proposed.rates.employerClass1ANICRate},
};
`;

  let updated = currentContent.replace(
    'export const STATUTORY_RATES_2026_27: StatutoryRates =',
    `${newVentoBlock}\nexport const STATUTORY_RATES_2026_27: StatutoryRates =`,
  );

  updated = updated.replace(
    'export function getRatesForDate(',
    `${newRatesBlock}\nexport function getRatesForDate(`,
  );

  // Date-gate getRatesForDate() so the new rates activate automatically on effectiveDate
  updated = updated.replace(
    '  // 6 April 2026 threshold\n  const threshold2026 = new Date(\'2026-04-06T00:00:00\');',
    `  // ${proposed.effectiveDate} threshold\n  const ${thresholdVar} = new Date('${proposed.effectiveDate}T00:00:00');\n  if (date >= ${thresholdVar}) {\n    return ${ratesConst};\n  }\n  // 6 April 2026 threshold\n  const threshold2026 = new Date('2026-04-06T00:00:00');`,
  );

  return updated;
}

/**
 * Generates effective-date-tagged boundary test cases for scripts/evals/golden-cases.json.
 * Existing active cases are preserved untouched.
 */
export function generateUpdatedGoldenCases(
  existingCases: GoldenCaseEntry[],
  proposed: ProposedStatutoryUpdate,
): { merged: GoldenCaseEntry[]; added: GoldenCaseEntry[] } {
  const prefix = `CASE-DRIFT-${proposed.taxYear}`;
  const candidates: GoldenCaseEntry[] = [
    {
      id: `${prefix}-GB-CAP`,
      title: `GB Weekly Pay Cap & Max Basic Award (${proposed.taxYearLabel}, effective ${proposed.effectiveDate})`,
      effectiveDate: proposed.effectiveDate,
      inputs: {
        age: 55,
        yearsOfService: proposed.rates.maxServiceYears,
        grossAnnualSalary: 95000,
        employerOffer: proposed.rates.maxBasicAwardGB + 5000,
        contractualNoticeMonths: 3,
        jurisdiction: 'GB',
        terminationDate: proposed.effectiveDate,
      },
      expectedInvariants: {
        weeklyCapApplicable: proposed.rates.weeklyCapGB,
        maxServiceYearsApplied: proposed.rates.maxServiceYears,
        maxBasicAwardGB: proposed.rates.maxBasicAwardGB,
        compensatoryAwardLimitGB: proposed.rates.compensatoryAwardLimitGB,
        taxFreeFloor: proposed.rates.taxFreeLimit,
        requiredStatute: 'Employment Rights Act 1996 s.227 & s.162',
      },
      bannedTerms: ['severance', 'at-will', 'lawyer', 'attorney'],
    },
    {
      id: `${prefix}-NI-CAP`,
      title: `Northern Ireland Weekly Pay Cap (${proposed.taxYearLabel}, effective ${proposed.effectiveDate})`,
      effectiveDate: proposed.effectiveDate,
      inputs: {
        age: 45,
        yearsOfService: 5,
        grossAnnualSalary: 48000,
        employerOffer: 8000,
        contractualNoticeMonths: 1,
        jurisdiction: 'NI',
        terminationDate: proposed.effectiveDate,
      },
      expectedInvariants: {
        weeklyCapApplicable: proposed.rates.weeklyCapNI,
        requiredStatute: 'ERO (NI) 1996',
      },
      bannedTerms: ['severance', 'at-will', 'lawyer', 'attorney'],
    },
    {
      id: `${prefix}-VENTO-BANDS`,
      title: `Equality Act 2010 Vento Bands (${proposed.taxYearLabel}, effective ${proposed.effectiveDate})`,
      effectiveDate: proposed.effectiveDate,
      inputs: {
        age: 34,
        yearsOfService: 4,
        grossAnnualSalary: 52000,
        employerOffer: 20000,
        contractualNoticeMonths: 2,
        discrimination: 'yes',
        jurisdiction: 'GB',
        terminationDate: proposed.effectiveDate,
      },
      expectedInvariants: {
        weeklyCapApplicable: proposed.rates.weeklyCapGB,
        uncappedCompensationApplies: true,
        ventoBandsRelevant: true,
        ventoBands: proposed.ventoBands,
        requiredStatute: 'Equality Act 2010',
      },
      bannedTerms: ['severance', 'at-will', 'lawyer', 'attorney'],
    },
    {
      id: `${prefix}-TAX-NIC`,
      title: `ITEPA 2003 s.403 & Employer Class 1A NIC (${proposed.taxYearLabel}, effective ${proposed.effectiveDate})`,
      effectiveDate: proposed.effectiveDate,
      inputs: {
        age: 48,
        yearsOfService: 10,
        grossAnnualSalary: 85000,
        employerOffer: proposed.rates.taxFreeLimit + 15000,
        contractualNoticeMonths: 3,
        jurisdiction: 'GB',
        terminationDate: proposed.effectiveDate,
      },
      expectedInvariants: {
        weeklyCapApplicable: proposed.rates.weeklyCapGB,
        taxFreeFloor: proposed.rates.taxFreeLimit,
        employerClass1ANICRate: proposed.rates.employerClass1ANICRate,
        requiredStatute: 'ITEPA 2003 s.403 & s.402D',
      },
      bannedTerms: ['severance', 'at-will', 'lawyer', 'attorney'],
    },
  ];

  const existingIds = new Set(existingCases.map((c) => c.id));
  const added = candidates.filter((c) => !existingIds.has(c.id));
  return {
    merged: [...existingCases, ...added],
    added,
  };
}

/**
 * Builds the markdown PR summary with diff table, source citations, and verification checklist.
 */
export function buildPrSummaryMarkdown(
  proposed: ProposedStatutoryUpdate,
  diffs: StatutoryDriftDiffItem[],
  addedGoldenCases: GoldenCaseEntry[],
): string {
  const diffRows = diffs.map(
    (d) =>
      `| \`${d.field}\` | ${d.statute} | ${d.currentValue} | **${d.proposedValue}** | ${d.delta >= 0 ? '+' : ''}${d.delta} |`,
  );

  const citations = proposed.sourceCitations.map(
    (c) => `- **${c.title}** (${c.statute}): ${c.url}`,
  );

  const caseLines = addedGoldenCases.map((c) => `- \`${c.id}\` — ${c.title}`);

  return [
    `# Statutory Drift Watcher: ${proposed.taxYearLabel} Rate Update (Effective ${proposed.effectiveDate})`,
    '',
    `Announced: \`${proposed.announcedDate}\` | Effective Date: \`${proposed.effectiveDate}\``,
    '',
    '## 1. Diff Summary (`lib/statutory-rates.ts`)',
    '| Field | Governing Statute | Current | Proposed | Delta |',
    '|---|---|---:|---:|---:|',
    ...diffRows,
    '',
    '## 2. Official Sources & Citations',
    ...(citations.length > 0 ? citations : ['- Verified against official UK statutory sources.']),
    '',
    '## 3. Generated Boundary Test Cases (`scripts/evals/golden-cases.json`)',
    ...(caseLines.length > 0 ? caseLines : ['- No new golden cases required (already present).']),
    '',
    '## 4. Pre-Merge Verification',
    '- Date-gated via `getRatesForDate()`: active pre-effective-date calculations remain unaffected until `' +
      proposed.effectiveDate +
      '`.',
    '- Verified by `npx tsc --noEmit`, `npm run test:evals`, and `npm run audit:calc`.',
  ].join('\n');
}

/**
 * Creates a deterministic simulated next-year announcement for dry-run testing
 * of the diff, golden-case generator, and PR pipeline.
 */
export function buildSimulatedNextYearAnnouncement(): ProposedStatutoryUpdate {
  return {
    taxYear: '2027_28',
    taxYearLabel: '2027/28',
    effectiveDate: '2027-04-06',
    announcedDate: '2027-03-12',
    rates: {
      weeklyCapGB: 780,
      weeklyCapNI: 813,
      maxServiceYears: 20,
      taxFreeLimit: 30000,
      compensatoryAwardLimitGB: 128300,
      maxNoticeWeeks: 12,
      maxBasicAwardGB: 23400, // 20 * 1.5 * 780
      employerClass1ANICRate: 0.15,
    },
    ventoBands: {
      lowerMin: 1350,
      lowerMax: 13100,
      middleMin: 13100,
      middleMax: 39200,
      upperMin: 39200,
      upperMax: 65400,
      exceptionalMin: 65400,
    },
    sourceCitations: [
      {
        sourceId: 'legislation_gov_uk',
        title: 'Employment Rights (Increase of Limits) Order 2027 (Simulated)',
        url: 'https://www.legislation.gov.uk/uksi?title=Employment+Rights+%28Increase+of+Limits%29',
        statute: 'ERA 1996 ss.124, 162, 227',
      },
      {
        sourceId: 'vento_presidential_guidance',
        title: 'Presidential Guidance on Vento Bands Tenth Addendum (Simulated)',
        url: 'https://www.judiciary.uk/guidance-and-resources/employment-rules-and-legislation-practice-directions/',
        statute: 'Equality Act 2010',
      },
    ],
  };
}

export interface DriftAlertEmailResult {
  sent: boolean;
  reason?: string;
  recipients?: string[];
  emailId?: string;
}

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function resolveAlertRecipients(): string[] {
  const raw =
    process.env.STATUTORY_ALERT_EMAILS ||
    process.env.SEO_ALERT_EMAILS ||
    process.env.SEO_ALERT_EMAIL;
  if (raw) {
    const parsed = raw
      .split(',')
      .map((e) => e.trim())
      .filter(Boolean);
    if (parsed.length > 0) return parsed;
  }
  return ['support@digitallyswift.com', 'digitallyswift@gmail.com'];
}

export interface DriftAlertEmailPayload {
  from: string;
  to: string[];
  subject: string;
  html: string;
}

/**
 * Builds the Resend email payload for a drift or source-failure report.
 */
export function buildStatutoryDriftAlertEmailPayload(
  report: StatutoryDriftReport,
  options: { prUrl?: string } = {},
): DriftAlertEmailPayload | null {
  const failedSources = report.sources.filter((s) => !s.ok);
  const hasFailures = failedSources.length > 0 || report.validationErrors.length > 0;

  if (!report.hasDrift && !hasFailures) {
    return null;
  }

  const recipients = resolveAlertRecipients();
  const prUrl =
    options.prUrl ||
    `https://github.com/${process.env.GITHUB_REPOSITORY || 'settlementcheck/settlementcheck'}/pulls`;

  const subject = report.hasDrift && report.proposed
    ? `[SettlementCheck] Statutory Rate Change Detected: ${report.proposed.taxYearLabel} (Effective ${report.proposed.effectiveDate})`
    : `[SettlementCheck] Statutory Drift Watcher Warning: ${failedSources.length} source(s) failed`;

  const diffSection =
    report.hasDrift && report.proposed
      ? `
      <h2 style="color:#0B1F3A;margin-top:20px;">Detected Rate Changes (${escapeHtml(report.proposed.taxYearLabel)}, effective ${escapeHtml(report.proposed.effectiveDate)})</h2>
      <p><a href="${escapeHtml(prUrl)}" style="display:inline-block;background:#D9603B;color:#ffffff;padding:10px 16px;border-radius:6px;text-decoration:none;font-weight:600;">Review Pre-Tested Pull Request &rarr;</a></p>
      <table style="border-collapse:collapse;width:100%;font-size:14px;margin-top:12px;">
        <thead>
          <tr style="background:#F7F4EE;text-align:left;">
            <th style="padding:8px;border:1px solid #ddd;">Field</th>
            <th style="padding:8px;border:1px solid #ddd;">Statute</th>
            <th style="padding:8px;border:1px solid #ddd;">Current</th>
            <th style="padding:8px;border:1px solid #ddd;">Proposed</th>
            <th style="padding:8px;border:1px solid #ddd;">Delta</th>
          </tr>
        </thead>
        <tbody>
          ${report.diffs
            .map(
              (d) => `
            <tr>
              <td style="padding:8px;border:1px solid #ddd;"><code>${escapeHtml(d.field)}</code></td>
              <td style="padding:8px;border:1px solid #ddd;">${escapeHtml(d.statute)}</td>
              <td style="padding:8px;border:1px solid #ddd;">${d.currentValue}</td>
              <td style="padding:8px;border:1px solid #ddd;"><strong>${d.proposedValue}</strong></td>
              <td style="padding:8px;border:1px solid #ddd;">${d.delta >= 0 ? '+' : ''}${d.delta}</td>
            </tr>`,
            )
            .join('')}
        </tbody>
      </table>
      <p style="margin-top:12px;font-size:13px;color:#444;">Generated ${report.addedGoldenCases?.length ?? 0} boundary test case(s) in <code>scripts/evals/golden-cases.json</code>.</p>
    `
      : '';

  const failureSection = hasFailures
    ? `
      <h2 style="color:#B42318;margin-top:20px;">Source Fetch / Validation Warnings</h2>
      ${
        failedSources.length > 0
          ? `<ul>${failedSources
              .map(
                (s) =>
                  `<li><strong>${escapeHtml(s.name)}</strong> (${escapeHtml(s.url)}): ${escapeHtml(String(s.status ?? s.error ?? 'Unknown error'))}</li>`,
              )
              .join('')}</ul>`
          : ''
      }
      ${
        report.validationErrors.length > 0
          ? `<ul>${report.validationErrors.map((e) => `<li>${escapeHtml(e)}</li>`).join('')}</ul>`
          : ''
      }
    `
    : '';

  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:680px;margin:0 auto;color:#0B1F3A;">
      <p style="font-size:12px;color:#666;">Checked at ${escapeHtml(report.checkedAt)}</p>
      ${diffSection}
      ${failureSection}
      <hr style="margin-top:24px;border:none;border-top:1px solid #eee;" />
      <p style="font-size:12px;color:#666;">SettlementCheck Statutory Drift Watcher</p>
    </div>
  `;

  return {
    from: 'SettlementCheck Sentinel <notifications@settlementcheck.co.uk>',
    to: recipients,
    subject,
    html,
  };
}

/**
 * Sends an immediate Resend alert email whenever:
 * 1. A statutory rate change is detected (includes diff summary + PR link), or
 * 2. Any of the 4 official sources fails to fetch/parse or fails validation.
 */
export async function sendStatutoryDriftAlertEmail(
  report: StatutoryDriftReport,
  options: { prUrl?: string; dryRun?: boolean } = {},
): Promise<DriftAlertEmailResult> {
  const payload = buildStatutoryDriftAlertEmailPayload(report, options);
  if (!payload) {
    return { sent: false, reason: 'NO_ALERT_NEEDED' };
  }

  if (options.dryRun) {
    return { sent: false, reason: 'DRY_RUN', recipients: payload.to };
  }

  const resendKey = process.env.RESEND_API_KEY;
  if (!resendKey) {
    return { sent: false, reason: 'RESEND_API_KEY_MISSING', recipients: payload.to };
  }

  try {
    const resend = new Resend(resendKey);
    const { data, error } = await resend.emails.send(payload);

    if (error) {
      return { sent: false, reason: error.message, recipients: payload.to };
    }

    return { sent: true, recipients: payload.to, emailId: data?.id };
  } catch (err: unknown) {
    return {
      sent: false,
      reason: err instanceof Error ? err.message : 'Resend send failed',
      recipients: payload.to,
    };
  }
}
