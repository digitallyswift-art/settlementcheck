export type Discrimination = 'no' | 'yes' | 'not_sure';
export type Verdict = 'BELOW_MINIMUM' | 'BELOW_TYPICAL' | 'WITHIN_RANGE' | 'ABOVE_TYPICAL';

export interface VerdictResult {
  verdict: Verdict;
  minimum: number;
  typicalLow: number;
  typicalHigh: number;
  typicalHighUncapped: boolean; // true when discrimination = 'yes' - ceiling not shown
  discriminationAsterisk: boolean; // true when discrimination = 'not_sure' - show range with note
  redundancy: number;           // statutory redundancy pay (ERA 1996 ss.162-163)
  basicAward: number;           // basic award for unfair dismissal (ERA 1996 ss.118-119)
  notice: number;               // kept for ResultsClient compat - same as pilon
  pilon: number;                // payment in lieu of notice (ITEPA 2003 s.402D - taxable as earnings under the PENP rules)
  noticeWeeksUsed: number;
  noticeIsContractual: boolean;
  discriminationFlag: boolean;  // true for 'yes' or 'not_sure'
  // Tax (ITEPA 2003 s.403)
  taxFreeAmount: number;        // SRP portion below £30,000 threshold
  taxableTermination: number;   // SRP portion above £30,000 threshold
  taxRate: number;              // effective marginal rate on settlement package
  estimatedTax: number;         // progressive tiered tax on (taxableTermination + pilon)
  estimatedNet: number;         // effective offer minus estimated tax
  isScottishNote: boolean;      // flag to show Scottish income tax band note in UI
  // Notice inclusion handling (SC-B-020)
  offerIncludesNotice: boolean; // true if offer includes notice pay, false if notice is paid on top
  effectiveOffer: number;      // total offer package evaluated
  // Collective redundancy (TULRCA 1992 s.189)
  collectiveRedundancy: boolean;
  protectiveAwardMax: number;   // max 180 days (GB, dismissals from 6 April 2026; NI 90) × weekly pay - shown separately, never in total
  // Jurisdiction
  weeklyCapUsed: number;        // ERA 1996 s.227 (GB £751) / ERO(NI) 1996 (NI £783)
  jurisdiction: 'GB' | 'NI';
  // Statutory limits and Vento bands for platform features
  /** Lower of salary or the s.124 limit; undefined when uncapped (ERA 2025 s.25, EDT from 1 January 2027). */
  compensatoryCap?: number;
  ventoBands?: {
    lowerMin: number;
    lowerMax: number;
    middleMin: number;
    middleMax: number;
    upperMin: number;
    upperMax: number;
    exceptionalMin: number;
  };
}

import { STATUTORY_RATES, getRatesForDate, VENTO_BANDS_2026_27, getProtectiveAwardMaxDays, getUnfairDismissalRules } from './statutory-rates';
import {
  calculateTotalIncomeTax,
  getTaxRate,
  calcPensionSacrifice,
  type PensionSacrificeResult,
} from './calculations/tax-calculator';
import {
  calcProtectiveAward,
  type ProtectiveAwardParams,
  type ProtectiveAwardResult,
  calcNhsExit,
  type NhsExitParams,
  type NhsExitResult,
  calcPipExit,
  type PipExitParams,
  type PipExitResult,
} from './calculations/specialized-calculators';

export {
  calculateTotalIncomeTax,
  getTaxRate,
  calcPensionSacrifice,
  type PensionSacrificeResult,
  calcProtectiveAward,
  type ProtectiveAwardParams,
  type ProtectiveAwardResult,
  calcNhsExit,
  type NhsExitParams,
  type NhsExitResult,
  calcPipExit,
  type PipExitParams,
  type PipExitResult,
};

// ERA 1996 s.227 — weekly pay cap, England/Scotland/Wales.
export const WEEKLY_CAP_GB = STATUTORY_RATES.weeklyCapGB;

// ERO(NI) 1996 — weekly pay cap, Northern Ireland.
export const WEEKLY_CAP_NI = STATUTORY_RATES.weeklyCapNI;

// ERA 1996 s.162 — maximum qualifying service years for SRP
const MAX_SERVICE_YEARS = STATUTORY_RATES.maxServiceYears;

// ITEPA 2003 s.403 — tax-free threshold for genuine termination payments
const TAX_FREE_FLOOR = STATUTORY_RATES.taxFreeLimit;

// ERA 1996 s.227 — backward-compat alias used by internal helpers
const WEEKLY_PAY_CAP = WEEKLY_CAP_GB;


/* ── Helper functions ──────────────────────────────────────────── */

// ERA 1996 ss.162-163 — statutory redundancy pay.
// Counts completed years only (no rounding up). Multiplier per year
// based on the employee's age for the whole of that year, counting back from leaving date.
export function calcRedundancy(
  salary: number,
  totalMonths: number,
  age: number,
  weeklyPayCap: number = WEEKLY_PAY_CAP,
): number {
  if (salary <= 0 || totalMonths < 24) return 0; // ERA 1996 s.155: statutory redundancy requires 2 complete years continuous service
  return ageWeightedWeeksPay(salary, totalMonths, age, weeklyPayCap);
}

// Shared s.162 / s.119 formula: completed years (max 20), each weighted by age in that year.
function ageWeightedWeeksPay(salary: number, totalMonths: number, age: number, weeklyPayCap: number): number {
  const weeklyPay = Math.min(salary / 52, weeklyPayCap);
  const completedYears = Math.min(Math.floor(totalMonths / 12), MAX_SERVICE_YEARS);
  let total = 0;
  for (let i = 0; i < completedYears; i++) {
    // Age at the START of this year of employment. s.162(2) and s.119(2) give the higher rate
    // only for a year in which the employee was not below that age, so for the whole year.
    const ageAtStart = age - i - 1;
    const multiplier = ageAtStart >= 41 ? 1.5 : ageAtStart >= 22 ? 1.0 : 0.5;
    total += weeklyPay * multiplier;
  }
  return Math.round(total);
}

// ERA 1996 ss.118-119 — basic award for unfair dismissal (identical formula to SRP).
// Only payable if an unfair dismissal claim succeeds. Uses the jurisdiction's weekly pay cap.
// Gated by the ordinary unfair dismissal qualifying period (ERA 1996 s.108): six months where the
// effective date of termination is on or after 1 January 2027 (ERA 2025 s.25), two years before.
// Not gated by the s.155 redundancy rule: 12 to 23 months' service earns one year's basic award.
export function calcBasicAward(
  salary: number,
  totalMonths: number,
  age: number,
  weeklyPayCap: number = WEEKLY_PAY_CAP,
  qualifyingMonths: number = getUnfairDismissalRules().qualifyingMonths,
): number {
  if (salary <= 0 || totalMonths < qualifyingMonths) return 0;
  return ageWeightedWeeksPay(salary, totalMonths, age, weeklyPayCap);
}

// Working Time Regulations 1998 reg. 14 — payment for holiday accrued but not taken on termination.
// Daily rate = annual salary / 52 weeks / working days per week. Kept separate from the
// settlement figures because holiday pay is often paid outside the settlement sum.
export function calcAccruedHolidayPay(
  salary: number,
  untakenDays: number,
  workingDaysPerWeek: number = 5,
): { pay: number; dailyRate: number } {
  if (!(salary > 0) || !(untakenDays > 0) || !(workingDaysPerWeek > 0)) {
    return { pay: 0, dailyRate: salary > 0 && workingDaysPerWeek > 0 ? Math.round((salary / 52 / workingDaysPerWeek) * 100) / 100 : 0 };
  }
  const dailyRate = salary / 52 / workingDaysPerWeek;
  return { pay: Math.round(dailyRate * untakenDays), dailyRate: Math.round(dailyRate * 100) / 100 };
}

// ERA 1996 s.86 — statutory minimum notice.
// < 1 month: 0 weeks. 1 month to 2 years: 1 week. 2+ years: 1 week per year, capped at 12.
export function statutoryNoticeWeeks(totalMonths: number): number {
  if (totalMonths < 1) return 0;
  if (totalMonths < 24) return 1;
  return Math.min(Math.floor(totalMonths / 12), 12);
}

// ERA 1996 s.86 + s.221 — notice/PILON uses actual weekly pay (no cap) for salaried employees.
// Uses whichever is greater: statutory minimum or contractual notice period.
// PILON is always fully taxable under ITEPA 2003 s.402D (post-April 2018 rules).
export function calcNotice(
  salary: number,
  totalMonths: number,
  contractualNoticeWeeks: number,
): { pay: number; weeksUsed: number; isContractual: boolean } {
  const weeklyPay = Math.max(0, salary) / 52;
  const statWeeks = statutoryNoticeWeeks(totalMonths);
  const cleanContractual = isNaN(contractualNoticeWeeks) || contractualNoticeWeeks < 0 ? 0 : contractualNoticeWeeks;
  const weeksUsed = Math.max(statWeeks, cleanContractual);
  return {
    pay: Math.round(weeklyPay * weeksUsed),
    weeksUsed,
    isContractual: cleanContractual > statWeeks,
  };
}

/* ── Main calculation function ─────────────────────────────────── */

export function getVerdict(
  salary: number,
  totalMonths: number,
  age: number,
  offer: number,
  reason: string,
  discrimination: string,
  contractualNoticeWeeks: number,
  jurisdiction: 'GB' | 'NI' = 'GB',
  offerIncludesNotice: boolean = true,
): VerdictResult {
  const weeklyCapUsed = jurisdiction === 'NI' ? WEEKLY_CAP_NI : WEEKLY_CAP_GB;
  const isCollectiveRedundancy = reason === 'redundancy_collective';

  // Retrieve correct statutory rates for date
  const rates = getRatesForDate();

  // ERA 1996 ss.162-163: statutory redundancy pay
  const redundancy =
    reason === 'redundancy' || reason === 'redundancy_collective'
      ? calcRedundancy(salary, totalMonths, age, weeklyCapUsed)
      : 0;

  // ERA 1996 ss.118-119: basic award (unfair dismissal)
  // Claim-dependent: only payable if an unfair dismissal claim succeeds, so it is NOT part of `minimum`.
  const basicAward = (reason === 'dismissal' || reason === 'constructive' || reason === 'performance') ? calcBasicAward(salary, totalMonths, age, weeklyCapUsed) : 0;

  // ERA 1996 s.86 + ITEPA 2003 s.402D: PILON (always fully taxable)
  const { pay: pilon, weeksUsed: noticeWeeksUsed, isContractual: noticeIsContractual } =
    calcNotice(salary, totalMonths, contractualNoticeWeeks);

  // `minimum` = figures calculated from the answers given: notice pay + statutory redundancy pay.
  // Excludes the basic award (claim-dependent) and accrued holiday (calculated separately).
  const minimum = redundancy + pilon;

  // SC-B-020: Notice pay handling and effective offer
  // If offer includes notice pay, termination payment is offer minus notice pay.
  // If notice pay is paid on top, the full offer is termination payment, and effective package is offer + pilon.
  const effectiveOffer = offerIncludesNotice ? offer : (offer + pilon);
  const terminationPayment = offerIncludesNotice ? Math.max(0, offer - pilon) : offer;

  // ── Tax calculation (ITEPA 2003 s.403 + s.402D) ──────────────
  // Only the termination payment (redundancy + ex-gratia) counts toward the £30,000 threshold.
  const taxableTermination = Math.max(0, terminationPayment - TAX_FREE_FLOOR);
  const taxFreeAmount = terminationPayment - taxableTermination;

  // SC-B-019: Progressive tiered tax calculation
  // Total taxable income including taxable termination and PILON:
  // Section 402D ITEPA 2003 / HMRC EIM13874: Where offer includes notice, taxable notice received is capped at the offer amount
  const actualNoticeReceived = offerIncludesNotice ? Math.min(offer, pilon) : pilon;
  const taxableSettlement = taxableTermination + actualNoticeReceived;
  const baseSalaryTax = calculateTotalIncomeTax(salary);
  const totalTaxWithSettlement = calculateTotalIncomeTax(salary + taxableSettlement);
  // Progressive marginal tax due on the settlement package:
  const estimatedTax = Math.max(0, Math.round(totalTaxWithSettlement - baseSalaryTax));
  const estimatedNet = Math.max(0, Math.round(effectiveOffer - estimatedTax));

  // Effective marginal tax rate for UI display:
  const taxRate = taxableSettlement > 0
    ? Number((estimatedTax / taxableSettlement).toFixed(2))
    : getTaxRate(salary);

  const isScottishNote = false; // set to true in UI layer via jurisdiction/locale detection

  // ── Protective award (TULRCA 1992 s.189(4)) ──────────────────
  // Triggered only for collective redundancy (20+ employees).
  // GB: up to 180 calendar days (approx 25.71 weeks) for dismissals taking effect on or after
  // 6 April 2026 (ERA 2025 s.30; S.I. 2026/323). This calculator has no dismissal-date input,
  // so it assumes the current regime; the UI notes the 90-day maximum for earlier dismissals.
  const protectiveAwardMax = isCollectiveRedundancy
    ? Math.round((salary / 52) * (getProtectiveAwardMaxDays(jurisdiction).maxDays / 7))
    : 0;

  // ── Typical range ─────────────────────────────────────────────
  const monthSalary = salary / 12;
  // Reference range formula (not a record of actual settlements). The basic award is included
  // here so the reference range is unchanged for dismissal cases.
  const typicalLowCalc = minimum + basicAward + monthSalary * 1.5;

  const completedYears = Math.floor(totalMonths / 12);
  let typicalHighCalc = salary * 0.5;
  if (completedYears > 15) typicalHighCalc *= 1.25;
  else if (completedYears > 10) typicalHighCalc *= 1.15;
  typicalHighCalc = Math.min(typicalHighCalc, salary * 2); // cap at 2× salary
  typicalHighCalc = Math.max(typicalHighCalc, typicalLowCalc * 1.5);

  // ── Discrimination handling ───────────────────────────────────
  const discriminationFlag = discrimination === 'yes' || discrimination === 'not_sure';
  const typicalHighUncapped = discrimination === 'yes';
  const discriminationAsterisk = discrimination === 'not_sure';

  // Unfair dismissal compensatory cap: lower of gross salary or the s.124 limit, for EDTs before
  // 1 January 2027 only. The calculator does not ask for the EDT, so the uncapped ERA 2025 regime applies.
  const udRules = getUnfairDismissalRules();
  const compensatoryCap = udRules.compensatoryCap === null
    ? undefined
    : Math.round(Math.min(salary, rates.compensatoryAwardLimitGB));

  // Vento bands for 2026/27 (Presidential Guidance Ninth Addendum, applicable from 6 April 2026)
  const ventoBands = VENTO_BANDS_2026_27;

  // ── Verdict ───────────────────────────────────────────────────
  let verdict: Verdict;
  // BELOW_MINIMUM = the offer is lower than the notice + redundancy figures calculated from the answers.
  // This is a comparison, not a finding that the offer is unlawful (ERA 1996 s.203(3) allows settlement for any sum).
  if (minimum > 0 && effectiveOffer < minimum) {
    verdict = 'BELOW_MINIMUM';
  } else if (effectiveOffer < typicalLowCalc) {
    verdict = 'BELOW_TYPICAL';
  } else if (effectiveOffer <= typicalHighCalc) {
    verdict = 'WITHIN_RANGE';
  } else {
    verdict = 'ABOVE_TYPICAL';
  }

  return {
    verdict,
    minimum: Math.round(minimum),
    typicalLow: Math.round(typicalLowCalc),
    typicalHigh: Math.round(typicalHighCalc),
    typicalHighUncapped,
    discriminationAsterisk,
    redundancy: Math.round(redundancy),
    basicAward: Math.round(basicAward),
    notice: Math.round(pilon), // backward-compat alias
    pilon: Math.round(pilon),
    noticeWeeksUsed,
    noticeIsContractual,
    discriminationFlag,
    taxFreeAmount: Math.round(taxFreeAmount),
    taxableTermination: Math.round(taxableTermination),
    taxRate,
    estimatedTax,
    estimatedNet,
    isScottishNote,
    offerIncludesNotice,
    effectiveOffer: Math.round(effectiveOffer),
    collectiveRedundancy: isCollectiveRedundancy,
    protectiveAwardMax,
    weeklyCapUsed,
    jurisdiction,
    compensatoryCap,
    ventoBands,
  };
}

// How far an offer is below the calculated minimum. Uses effectiveOffer, which adds notice pay when
// it is paid on top of the offer, so every part of the page quotes the same figure.
export function getMinimumShortfall(result: { minimum: number; effectiveOffer: number }): number {
  return Math.max(0, Math.round(result.minimum - result.effectiveOffer));
}

export function formatCurrency(n: number): string {
  if (!isFinite(n)) return '£-';
  return '£' + Math.round(n).toLocaleString('en-GB');
}
