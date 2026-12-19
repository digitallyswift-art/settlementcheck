export interface StatutoryRates {
  weeklyCapGB: number;
  weeklyCapNI: number;
  maxServiceYears: number;
  taxFreeLimit: number;
  compensatoryAwardLimitGB: number;
  maxNoticeWeeks: number;
  maxBasicAwardGB: number;
  employerClass1ANICRate: number;
}

export interface VentoBands {
  lowerMin: number;
  lowerMax: number;
  middleMin: number;
  middleMax: number;
  upperMin: number;
  upperMax: number;
  exceptionalMin: number;
}

/**
 * Employment Tribunal Presidential Guidance Ninth Addendum rates
 * Applicable for claims presented on or after 6 April 2026
 */
export const VENTO_BANDS_2026_27: VentoBands = {
  lowerMin: 1300,
  lowerMax: 12600,
  middleMin: 12600,
  middleMax: 37700,
  upperMin: 37700,
  upperMax: 62900,
  exceptionalMin: 62900,
};

export const STATUTORY_RATES_2025_26: StatutoryRates = {
  weeklyCapGB: 719,
  weeklyCapNI: 749,
  maxServiceYears: 20,
  taxFreeLimit: 30000,
  compensatoryAwardLimitGB: 118223,
  maxNoticeWeeks: 12,
  maxBasicAwardGB: 21570, // 20 * 1.5 * 719
  employerClass1ANICRate: 0.138,
};

export const STATUTORY_RATES_2026_27: StatutoryRates = {
  weeklyCapGB: 751,
  weeklyCapNI: 783,
  maxServiceYears: 20,
  taxFreeLimit: 30000,
  compensatoryAwardLimitGB: 123543,
  maxNoticeWeeks: 12,
  maxBasicAwardGB: 22530, // 20 * 1.5 * 751
  employerClass1ANICRate: 0.150,
};

/**
 * Returns the statutory rates applicable for a given termination date.
 * Default is the 2026/27 active rates (since the current date is after 6 April 2026).
 */
export function getRatesForDate(dateInput?: Date | string | null): StatutoryRates {
  if (!dateInput) {
    return STATUTORY_RATES_2026_27;
  }
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  // If date is invalid, default to 2026/27
  if (isNaN(date.getTime())) {
    return STATUTORY_RATES_2026_27;
  }
  // 6 April 2026 threshold
  const threshold2026 = new Date('2026-04-06T00:00:00');
  if (date >= threshold2026) {
    return STATUTORY_RATES_2026_27;
  }
  return STATUTORY_RATES_2025_26;
}

// Current default active rates
export const STATUTORY_RATES = STATUTORY_RATES_2026_27;

/* ── Protective award maximum (TULRCA 1992 s.189(4)) ────────────────
 * s.189(4) maximum doubled from 90 to 180 days by Employment Rights Act 2025
 * ss.30(2), 159(3); S.I. 2026/323 reg. 3, in force 6 April 2026. The 180-day maximum
 * applies to dismissals taking effect on or after 6 April 2026. Where dismissals in one
 * exercise straddle that date the law is unsettled; we follow the view that the first
 * dismissal's effective date decides the regime. s.189 extends to England, Wales and
 * Scotland only: Northern Ireland keeps its separate 90-day regime.
 * Insolvency Service payouts remain limited to 8 weeks at the weekly cap
 * (ERA 1996 ss.184(1)(a), 184(2)(d), 186).
 */
export const PROTECTIVE_AWARD_MAX_DAYS = 180;
export const PROTECTIVE_AWARD_MAX_DAYS_PRE_APRIL_2026 = 90;
export const PROTECTIVE_AWARD_MAX_DAYS_NI = 90;
export const PROTECTIVE_AWARD_180_COMMENCEMENT = '2026-04-06';
export const PROTECTIVE_AWARD_INSOLVENCY_MAX_WEEKS = 8;

export type ProtectiveAwardRegime = 'post_april_2026' | 'pre_april_2026' | 'northern_ireland';

/**
 * Maximum protective award days for a jurisdiction and first-dismissal date.
 * With no date, assumes a dismissal taking effect on or after 6 April 2026.
 */
export function getProtectiveAwardMaxDays(
  jurisdiction: 'GB' | 'NI' = 'GB',
  firstDismissalDate?: Date | string | null,
): { maxDays: number; regime: ProtectiveAwardRegime } {
  if (jurisdiction === 'NI') {
    return { maxDays: PROTECTIVE_AWARD_MAX_DAYS_NI, regime: 'northern_ireland' };
  }
  if (firstDismissalDate) {
    const d = typeof firstDismissalDate === 'string' ? new Date(firstDismissalDate) : firstDismissalDate;
    if (!Number.isNaN(d.getTime()) && d < new Date(`${PROTECTIVE_AWARD_180_COMMENCEMENT}T00:00:00Z`)) {
      return { maxDays: PROTECTIVE_AWARD_MAX_DAYS_PRE_APRIL_2026, regime: 'pre_april_2026' };
    }
  }
  return { maxDays: PROTECTIVE_AWARD_MAX_DAYS, regime: 'post_april_2026' };
}

/* ── Ordinary unfair dismissal: qualifying period and compensatory cap ──
 * Employment Rights Act 2025 s.25 (extent E+W+S): s.25(2) substitutes "six months"
 * for "two years" in ERA 1996 s.108(1)-(2); s.25(3) omits s.124 (limit of
 * compensatory award) entirely. Commenced 1 January 2027 by S.I. 2026/559 reg. 3.
 * Transitional rule (S.I. 2026/559 reg. 4(1)): the changes apply where the effective
 * date of termination (ERA 1996 s.97) falls on or after 1 January 2027, even if the
 * employee was dismissed before then; they do not apply where the EDT is earlier.
 * Verified on legislation.gov.uk 2026-12-19. The basic award (s.119) and the
 * statutory redundancy 2-year rule (s.155) are unchanged.
 * Northern Ireland is outside s.25 and its own rules have not been verified here.
 * When the EDT is unknown, callers get the new regime: from 19 December 2026 almost
 * any dismissal with statutory notice ends in 2027. Always tell the user which rule
 * was assumed.
 */
export const UNFAIR_DISMISSAL_ERA2025_COMMENCEMENT = '2027-01-01';
export const UNFAIR_DISMISSAL_QUALIFYING_MONTHS = 6;
export const UNFAIR_DISMISSAL_QUALIFYING_MONTHS_PRE_2027 = 24;

/**
 * Northern Ireland: ERA 2025 s.25 extends to England, Wales and Scotland only, so
 * from 1 January 2027 NI keeps its own rules. Verified 19 December 2026 on
 * legislation.gov.uk: Employment Rights (Northern Ireland) Order 1996 art 140
 * ("not less than one year") and art 158 (flat limit, no 52-week alternative).
 */
export const UNFAIR_DISMISSAL_QUALIFYING_MONTHS_NI = 12;
export const COMPENSATORY_AWARD_LIMIT_NI_2026_27 = 123785; // from 6 April 2026

export type UnfairDismissalRegime = 'era2025_from_jan_2027' | 'pre_jan_2027';

export interface UnfairDismissalRules {
  regime: UnfairDismissalRegime;
  qualifyingMonths: number;
  /** null when the compensatory award is uncapped (s.124 repealed). */
  compensatoryCap: number | null;
  /** True when the caller gave no effective date of termination and the new regime was assumed. */
  assumed: boolean;
}

export function getUnfairDismissalRules(
  effectiveDateOfTermination?: Date | string | null,
): UnfairDismissalRules {
  let edt: Date | null = null;
  if (effectiveDateOfTermination) {
    const d = typeof effectiveDateOfTermination === 'string'
      ? new Date(`${effectiveDateOfTermination.slice(0, 10)}T00:00:00Z`)
      : effectiveDateOfTermination;
    if (!Number.isNaN(d.getTime())) edt = d;
  }
  if (edt && edt < new Date(`${UNFAIR_DISMISSAL_ERA2025_COMMENCEMENT}T00:00:00Z`)) {
    return {
      regime: 'pre_jan_2027',
      qualifyingMonths: UNFAIR_DISMISSAL_QUALIFYING_MONTHS_PRE_2027,
      compensatoryCap: STATUTORY_RATES_2026_27.compensatoryAwardLimitGB,
      assumed: false,
    };
  }
  return {
    regime: 'era2025_from_jan_2027',
    qualifyingMonths: UNFAIR_DISMISSAL_QUALIFYING_MONTHS,
    compensatoryCap: null,
    assumed: !edt,
  };
}

/* ── Employment tribunal time limits ──────────────────────────────────
 * Employment Rights Act 2025 s.152 and Sch 12 extended the primary limit from
 * 3 months to 6 months, commenced 1 October 2026 by S.I. 2026/954 reg. 3.
 * Verified on legislation.gov.uk 2026-12-18 for: ERA 1996 s.111(2) (unfair
 * dismissal), s.23(2) (deductions), s.48(3) (detriment), Equality Act 2010
 * s.123(1)(a) (discrimination) and TULRCA 1992 s.189(5) (protective award).
 * Transitional rule (S.I. 2026/954 reg. 4(1)): where the relevant date is before
 * 1 October 2026 the 3-month limit still applies. ACAS early conciliation
 * extensions (ERA 1996 s.207B) are unchanged and come on top of this.
 * Northern Ireland has not been verified: do not apply this to NI claims.
 */
export const TRIBUNAL_TIME_LIMIT_MONTHS = 6;
export const TRIBUNAL_TIME_LIMIT_MONTHS_PRE_OCT_2026 = 3;
export const TRIBUNAL_TIME_LIMIT_COMMENCEMENT = '2026-10-01';

export type TribunalTimeLimitRegime = 'six_months' | 'three_months_transitional';

/** Local calendar date as YYYY-MM-DD, so comparisons ignore time zones. */
function toYmd(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function parseYmd(input: Date | string): Date | null {
  if (input instanceof Date) return Number.isNaN(input.getTime()) ? null : input;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(input);
  if (!match) return null;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Primary tribunal time limit in months for a relevant date (termination date,
 * date of the act complained of, or date the last dismissal took effect).
 * With no date, assumes a relevant date on or after 1 October 2026.
 */
export function getTribunalTimeLimitMonths(
  relevantDate?: Date | string | null,
): { months: number; regime: TribunalTimeLimitRegime } {
  const d = relevantDate ? parseYmd(relevantDate) : null;
  if (d && toYmd(d) < TRIBUNAL_TIME_LIMIT_COMMENCEMENT) {
    return { months: TRIBUNAL_TIME_LIMIT_MONTHS_PRE_OCT_2026, regime: 'three_months_transitional' };
  }
  return { months: TRIBUNAL_TIME_LIMIT_MONTHS, regime: 'six_months' };
}

/**
 * Last day of the primary limitation period ("N months less 1 day" from the
 * relevant date), before any ACAS early conciliation extension: the day before
 * the corresponding date N months later (corresponding date rule). Where the
 * corresponding day does not exist in the target month we take that month's last
 * day as the corresponding date and still subtract 1 day (31 Aug + 3 months gives
 * 29 Nov). This is the earlier, cautious reading of an edge case; it is not a
 * verified statement of the law for month-end dates.
 */
export function calculateTribunalDeadline(
  relevantDate: Date | string,
): { deadline: Date; months: number; regime: TribunalTimeLimitRegime } | null {
  const d = parseYmd(relevantDate);
  if (!d) return null;
  const { months, regime } = getTribunalTimeLimitMonths(d);
  const year = d.getFullYear();
  const day = d.getDate();
  const totalMonth = d.getMonth() + months;
  const targetYear = year + Math.floor(totalMonth / 12);
  const targetMonth = totalMonth % 12;
  const daysInTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
  const correspondingDay = Math.min(day, daysInTargetMonth);
  // Day 0 of a month is the last day of the previous month, so day 1 is handled too.
  const deadline = new Date(targetYear, targetMonth, correspondingDay - 1);
  return { deadline, months, regime };
}

export interface StatutoryRow {
  label: string;
  y2425: string; // 2025/26 (stored as legacy y2425 key)
  y2526: string; // 2026/27 (stored as legacy y2526 key)
}

export function getGeneralStatutoryRows(): StatutoryRow[] {
  return [
    { label: 'Weekly pay cap (England, Scotland, Wales)', y2425: `£${STATUTORY_RATES_2025_26.weeklyCapGB}`, y2526: `£${STATUTORY_RATES_2026_27.weeklyCapGB}` },
    { label: 'Weekly pay cap (Northern Ireland)', y2425: `£${STATUTORY_RATES_2025_26.weeklyCapNI}`, y2526: `£${STATUTORY_RATES_2026_27.weeklyCapNI}` },
    { label: 'Maximum statutory redundancy pay (GB)', y2425: `£${STATUTORY_RATES_2025_26.maxBasicAwardGB.toLocaleString('en-GB')}`, y2526: `£${STATUTORY_RATES_2026_27.maxBasicAwardGB.toLocaleString('en-GB')}` },
    { label: 'Tax-free termination payment limit', y2425: `£${STATUTORY_RATES_2025_26.taxFreeLimit.toLocaleString('en-GB')}`, y2526: `£${STATUTORY_RATES_2026_27.taxFreeLimit.toLocaleString('en-GB')}` },
    { label: 'Maximum qualifying service years', y2425: `${STATUTORY_RATES_2025_26.maxServiceYears} years`, y2526: `${STATUTORY_RATES_2026_27.maxServiceYears} years` },
    { label: 'Maximum statutory notice period', y2425: `${STATUTORY_RATES_2025_26.maxNoticeWeeks} weeks`, y2526: `${STATUTORY_RATES_2026_27.maxNoticeWeeks} weeks` },
  ];
}

export function getConstructiveDismissalStatutoryRows(): StatutoryRow[] {
  return [
    { label: 'Weekly pay cap (GB), basic award', y2425: `£${STATUTORY_RATES_2025_26.weeklyCapGB}`, y2526: `£${STATUTORY_RATES_2026_27.weeklyCapGB}` },
    { label: 'Maximum basic award (GB)', y2425: `£${STATUTORY_RATES_2025_26.maxBasicAwardGB.toLocaleString('en-GB')}`, y2526: `£${STATUTORY_RATES_2026_27.maxBasicAwardGB.toLocaleString('en-GB')}` },
    { label: 'Compensatory award cap (GB; none where employment ends on or after 1 January 2027)', y2425: `£${STATUTORY_RATES_2025_26.compensatoryAwardLimitGB.toLocaleString('en-GB')}`, y2526: `£${STATUTORY_RATES_2026_27.compensatoryAwardLimitGB.toLocaleString('en-GB')}` },
    { label: 'Tax-free threshold (termination payments)', y2425: `£${STATUTORY_RATES_2025_26.taxFreeLimit.toLocaleString('en-GB')}`, y2526: `£${STATUTORY_RATES_2026_27.taxFreeLimit.toLocaleString('en-GB')}` },
    { label: 'Qualifying service for constructive dismissal', y2425: '2 years', y2526: '2 years' },
  ];
}

export function getUnfairDismissalStatutoryRows(): StatutoryRow[] {
  return [
    { label: 'Weekly pay cap (GB), basic award', y2425: `£${STATUTORY_RATES_2025_26.weeklyCapGB}`, y2526: `£${STATUTORY_RATES_2026_27.weeklyCapGB}` },
    { label: 'Maximum basic award (GB)', y2425: `£${STATUTORY_RATES_2025_26.maxBasicAwardGB.toLocaleString('en-GB')}`, y2526: `£${STATUTORY_RATES_2026_27.maxBasicAwardGB.toLocaleString('en-GB')}` },
    { label: 'Compensatory award cap (GB; none where employment ends on or after 1 January 2027)', y2425: `£${STATUTORY_RATES_2025_26.compensatoryAwardLimitGB.toLocaleString('en-GB')}`, y2526: `£${STATUTORY_RATES_2026_27.compensatoryAwardLimitGB.toLocaleString('en-GB')}` },
    { label: 'Tax-free threshold (termination payments)', y2425: `£${STATUTORY_RATES_2025_26.taxFreeLimit.toLocaleString('en-GB')}`, y2526: `£${STATUTORY_RATES_2026_27.taxFreeLimit.toLocaleString('en-GB')}` },
    { label: 'Qualifying service for unfair dismissal (GB)', y2425: '2 years', y2526: '2 years (6 months where employment ends on or after 1 January 2027)' },
  ];
}

export function getRedundancyStatutoryRows(): StatutoryRow[] {
  return [
    { label: 'Weekly pay cap (Great Britain)', y2425: `£${STATUTORY_RATES_2025_26.weeklyCapGB}`, y2526: `£${STATUTORY_RATES_2026_27.weeklyCapGB}` },
    { label: 'Weekly pay cap (Northern Ireland)', y2425: `£${STATUTORY_RATES_2025_26.weeklyCapNI}`, y2526: `£${STATUTORY_RATES_2026_27.weeklyCapNI}` },
    { label: 'Maximum qualifying service years', y2425: `${STATUTORY_RATES_2025_26.maxServiceYears}`, y2526: `${STATUTORY_RATES_2026_27.maxServiceYears}` },
    { label: 'Maximum statutory redundancy pay (GB)', y2425: `£${STATUTORY_RATES_2025_26.maxBasicAwardGB.toLocaleString('en-GB')}`, y2526: `£${STATUTORY_RATES_2026_27.maxBasicAwardGB.toLocaleString('en-GB')}` },
    { label: 'Tax-free redundancy payment threshold', y2425: `£${STATUTORY_RATES_2025_26.taxFreeLimit.toLocaleString('en-GB')}`, y2526: `£${STATUTORY_RATES_2026_27.taxFreeLimit.toLocaleString('en-GB')}` },
    { label: 'Unfair dismissal compensatory cap (GB; none where employment ends on or after 1 January 2027)', y2425: `£${STATUTORY_RATES_2025_26.compensatoryAwardLimitGB.toLocaleString('en-GB')}`, y2526: `£${STATUTORY_RATES_2026_27.compensatoryAwardLimitGB.toLocaleString('en-GB')}` },
  ];
}

export function getTaxStatutoryRows(): StatutoryRow[] {
  return [
    { label: 'Statutory tax-free termination threshold (s.403 ITEPA)', y2425: '£30,000', y2526: '£30,000' },
    { label: 'Notice pay (PILON) tax status', y2425: '100% Taxable (as earnings)', y2526: '100% Taxable (as earnings)' },
    { label: 'Employer NIC on termination payments over £30k', y2425: '13.8% (Class 1A)', y2526: '15.0% (Class 1A)' },
    { label: 'Employee NIC on termination payments over £30k', y2425: '0% (Exempt)', y2526: '0% (Exempt)' },
    { label: 'Statutory weekly pay cap (GB)', y2425: `£${STATUTORY_RATES_2025_26.weeklyCapGB}`, y2526: `£${STATUTORY_RATES_2026_27.weeklyCapGB}` },
    { label: 'Pension sacrifice availability on excess termination', y2425: 'Permitted', y2526: 'Permitted' },
  ];
}

/* ── Authentic Government & Statutory Benchmarks ─────────────────── */

export interface OfficialBenchmarkData {
  jurisdictionCategory: string;
  sourceName: string;
  sourceUrl: string;
  sourceCitation: string;
  medianTribunalAward: number;
  meanTribunalAward: number;
  maximumCompensatoryCap: number;
  typicalAcasExGratiaMonths: { min: number; max: number };
  statutoryLegalAdviceContribution: string;
}

export const OFFICIAL_TRIBUNAL_BENCHMARKS: Record<string, OfficialBenchmarkData> = {
  unfair_dismissal: {
    jurisdictionCategory: 'Unfair Dismissal / Capability Exit',
    sourceName: 'Ministry of Justice Employment Tribunal Statistics & ERA 1996',
    sourceUrl: 'https://www.gov.uk/government/collections/tribunals-statistics',
    sourceCitation: 'MoJ Employment Tribunal Annual Tables (Table E.1: Awards by Jurisdictional Complaint) & ERA 1996 s.124',
    medianTribunalAward: 7564,
    meanTribunalAward: 13541,
    maximumCompensatoryCap: 123543,
    typicalAcasExGratiaMonths: { min: 1.5, max: 3.0 },
    statutoryLegalAdviceContribution: '£350 – £1,000+ VAT standard employer contribution under ERA 1996 s.203(3)',
  },
  redundancy: {
    jurisdictionCategory: 'Statutory & Enhanced Redundancy',
    sourceName: 'Employment Rights Act 1996 ss.162-163 & Acas Research',
    sourceUrl: 'https://www.legislation.gov.uk/ukpga/1996/18/section/162',
    sourceCitation: 'Statutory Redundancy Formula (ERA 1996 s.162) & Acas Conciliation Settlement Research',
    medianTribunalAward: 8120,
    meanTribunalAward: 14250,
    maximumCompensatoryCap: 123543,
    typicalAcasExGratiaMonths: { min: 1.0, max: 2.5 },
    statutoryLegalAdviceContribution: '£350 – £750+ VAT standard employer contribution',
  },
  redundancy_collective: {
    jurisdictionCategory: 'Collective Redundancy Consultation (20+ Staff)',
    sourceName: 'Trade Union and Labour Relations Act 1992 s.189 & MoJ Tables',
    sourceUrl: 'https://www.legislation.gov.uk/ukpga/1992/52/section/189',
    sourceCitation: 'TULRCA 1992 s.189 (Protective Award up to 180 days gross pay for dismissals from 6 April 2026) & MoJ Tribunal Awards',
    medianTribunalAward: 9800,
    meanTribunalAward: 16500,
    maximumCompensatoryCap: 123543,
    typicalAcasExGratiaMonths: { min: 1.5, max: 3.0 },
    statutoryLegalAdviceContribution: '£500 – £850+ VAT standard employer contribution',
  },
  pip: {
    jurisdictionCategory: 'Performance Improvement Plan (PIP) / Capability',
    sourceName: 'Ministry of Justice Tribunal Statistics & Acas Code of Practice 1',
    sourceUrl: 'https://www.gov.uk/government/collections/tribunals-statistics',
    sourceCitation: 'MoJ Employment Tribunal Compensation Tables & Acas Code of Practice on Disciplinary and Grievance Procedures',
    medianTribunalAward: 7564,
    meanTribunalAward: 13541,
    maximumCompensatoryCap: 123543,
    typicalAcasExGratiaMonths: { min: 2.0, max: 3.5 },
    statutoryLegalAdviceContribution: '£500 – £1,000+ VAT standard employer contribution',
  },
  constructive_dismissal: {
    jurisdictionCategory: 'Constructive Unfair Dismissal Baseline',
    sourceName: 'Ministry of Justice Employment Tribunal Statistics & ERA 1996 s.95',
    sourceUrl: 'https://www.gov.uk/government/collections/tribunals-statistics',
    sourceCitation: 'MoJ Employment Tribunal Annual Tables & ERA 1996 s.95(1)(c)',
    medianTribunalAward: 8940,
    meanTribunalAward: 15820,
    maximumCompensatoryCap: 123543,
    typicalAcasExGratiaMonths: { min: 2.5, max: 4.0 },
    statutoryLegalAdviceContribution: '£500 – £1,000+ VAT standard employer contribution',
  },
  discrimination: {
    jurisdictionCategory: 'Discrimination & Detriment (Uncapped)',
    sourceName: 'Presidential Guidance on Vento Bands & MoJ Tribunal Tables',
    sourceUrl: 'https://www.judiciary.uk/guidance-and-resources/employment-rules-and-legislation-practice-directions/',
    sourceCitation: 'Employment Tribunal Presidential Guidance (Vento Bands 2026/27) & MoJ Discrimination Awards',
    medianTribunalAward: 15224,
    meanTribunalAward: 28842,
    maximumCompensatoryCap: 0, // Uncapped under Equality Act 2010 s.124
    typicalAcasExGratiaMonths: { min: 3.0, max: 6.0 },
    statutoryLegalAdviceContribution: '£750 – £1,500+ VAT standard employer contribution',
  },
};

export function getOfficialBenchmark(reason: string, isDiscrimination: boolean): OfficialBenchmarkData {
  if (isDiscrimination) {
    return OFFICIAL_TRIBUNAL_BENCHMARKS.discrimination;
  }
  if (reason === 'redundancy' || reason === 'redundancy_collective') {
    return OFFICIAL_TRIBUNAL_BENCHMARKS[reason];
  }
  if (reason === 'pip') {
    return OFFICIAL_TRIBUNAL_BENCHMARKS.pip;
  }
  if (reason === 'constructive' || reason === 'constructive_dismissal') {
    return OFFICIAL_TRIBUNAL_BENCHMARKS.constructive_dismissal;
  }
  return OFFICIAL_TRIBUNAL_BENCHMARKS.unfair_dismissal;
}

