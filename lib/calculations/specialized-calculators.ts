import { STATUTORY_RATES, getProtectiveAwardMaxDays, getUnfairDismissalRules, PROTECTIVE_AWARD_INSOLVENCY_MAX_WEEKS, type ProtectiveAwardRegime } from '../statutory-rates';
import { calculateTotalIncomeTax } from './tax-calculator';

const TAX_FREE_FLOOR = STATUTORY_RATES.taxFreeLimit;
const WEEKLY_CAP_GB = STATUTORY_RATES.weeklyCapGB;
const WEEKLY_CAP_NI = STATUTORY_RATES.weeklyCapNI;

/* ── Protective Award Engine (TULRCA 1992 s.189) ─────────────────── */

export interface ProtectiveAwardParams {
  salary: number; // gross annual salary
  daysAwarded?: number; // up to 180 days (TULRCA 1992 s.189(4), from 6 April 2026); 90 days before then or in NI
  firstDismissalDate?: Date | string | null; // decides the 90- or 180-day regime; omitted = on/after 6 April 2026
  employerStatus?: 'solvent' | 'insolvent';
  jurisdiction?: 'GB' | 'NI';
  employeesProposed?: number; // 20-99 (30 days consultation) or 100+ (45 days)
}

export interface ProtectiveAwardResult {
  daysAwarded: number;
  maxDaysAvailable: number;
  regime: ProtectiveAwardRegime;
  weeksAwarded: number;
  weeklyGrossPay: number;
  solventAward: number;
  insolventAward: number;
  insolventShortfall: number;
  weeklyCapUsed: number;
  maxInsolvencyWeeks: number;
  isCollectiveThresholdMet: boolean;
  statutoryConsultationPeriod: number; // 30 days (20-99) or 45 days (100+)
  taxFreeAmount: number;
  taxableAmount: number;
  estimatedTax: number;
  estimatedNet: number;
}

export function calcProtectiveAward({
  salary,
  daysAwarded,
  firstDismissalDate,
  employerStatus = 'solvent',
  jurisdiction = 'GB',
  employeesProposed = 20,
}: ProtectiveAwardParams): ProtectiveAwardResult {
  const { maxDays: maxDaysAvailable, regime } = getProtectiveAwardMaxDays(jurisdiction, firstDismissalDate);
  const cappedDays = Math.min(Math.max(1, daysAwarded ?? maxDaysAvailable), maxDaysAvailable);
  const weeksAwarded = Number((cappedDays / 7).toFixed(2));
  const weeklyGrossPay = Math.round(salary / 52);
  const weeklyCapUsed = jurisdiction === 'NI' ? WEEKLY_CAP_NI : WEEKLY_CAP_GB;

  // Solvent employer: uncapped actual gross pay for days awarded
  const solventAward = Math.round((salary / 52) * (cappedDays / 7));

  // Insolvent employer: paid by Insolvency Service, capped at 8 weeks and statutory weekly cap
  const maxInsolvencyWeeks = PROTECTIVE_AWARD_INSOLVENCY_MAX_WEEKS; // ERA 1996 ss.184(1)(a), 184(2)(d)
  const insolventWeeksUsed = Math.min(maxInsolvencyWeeks, cappedDays / 7);
  const insolventWeeklyPay = Math.min(weeklyGrossPay, weeklyCapUsed);
  const insolventAward = Math.round(insolventWeeklyPay * insolventWeeksUsed);
  const insolventShortfall = Math.max(0, solventAward - insolventAward);

  const isCollectiveThresholdMet = employeesProposed >= 20;
  const statutoryConsultationPeriod = employeesProposed >= 100 ? 45 : employeesProposed >= 20 ? 30 : 0;

  // Selected award based on employer status
  const effectiveGrossAward = employerStatus === 'insolvent' ? insolventAward : solventAward;

  // Tax treatment under HMRC EIM02550 and ITEPA 2003 s.62:
  // Protective awards under TULRCA 1992 s.189 are taxable as remuneration/earnings.
  // They are not termination compensation under s.401, so the s.403 £30,000 exemption does not apply.
  // Subject to standard PAYE income tax and Class 1 National Insurance.
  const taxFreeAmount = 0;
  const taxableAmount = effectiveGrossAward;
  const baseSalaryTax = calculateTotalIncomeTax(salary);
  const totalTaxWithAward = calculateTotalIncomeTax(salary + taxableAmount);
  const estimatedTax = Math.max(0, Math.round(totalTaxWithAward - baseSalaryTax));
  const estimatedNet = effectiveGrossAward - estimatedTax;

  return {
    daysAwarded: cappedDays,
    maxDaysAvailable,
    regime,
    weeksAwarded,
    weeklyGrossPay,
    solventAward,
    insolventAward,
    insolventShortfall,
    weeklyCapUsed,
    maxInsolvencyWeeks,
    isCollectiveThresholdMet,
    statutoryConsultationPeriod,
    taxFreeAmount,
    taxableAmount,
    estimatedTax,
    estimatedNet,
  };
}

/* ── NHS Agenda for Change & MARS Engine (AfC s.16 / s.17) ────────── */

export interface NhsExitParams {
  salary: number; // gross annual salary
  yearsOfService: number; // reckonable NHS continuous service
  exitType?: 'afc_redundancy' | 'mars' | 'statutory_only';
  customExGratia?: number; // any additional special severance payment
}

export interface NhsExitResult {
  monthlyGrossPay: number;
  monthsAwarded: number;
  grossAward: number;
  statutoryRedundancyEquivalent: number;
  afcEnhancement: number; // difference between AfC and statutory floor
  treasuryApprovalRequired: boolean; // true if any ex-gratia or package >= £100k
  requiresMinisterialApproval: boolean; // true if package >= £100k or salary >= £150k
  taxFreeAmount: number;
  taxableAmount: number;
  estimatedTax: number;
  estimatedNet: number;
}

export function calcNhsExit({
  salary,
  yearsOfService,
  exitType = 'afc_redundancy',
  customExGratia = 0,
}: NhsExitParams): NhsExitResult {
  const monthlyGrossPay = Math.round(salary / 12);
  const years = Math.max(0, Math.floor(yearsOfService));

  let monthsAwarded = 0;
  let basePayout = 0;

  if (exitType === 'afc_redundancy') {
    // AfC Section 16: minimum 2 years service, 1 month per year, max 24 months
    monthsAwarded = years >= 2 ? Math.min(years, 24) : 0;
    basePayout = Math.round(monthlyGrossPay * monthsAwarded);
  } else if (exitType === 'mars') {
    // AfC Section 17 MARS: 1 month per year, typically max 21 months
    monthsAwarded = years >= 1 ? Math.min(years, 21) : 0;
    basePayout = Math.round(monthlyGrossPay * monthsAwarded);
  } else {
    // Statutory only
    monthsAwarded = 0;
    basePayout = 0;
  }

  // Statutory redundancy benchmark for comparison (assuming mid-age multiplier 1.0)
  const statYears = Math.min(years, 20);
  const statutoryRedundancyEquivalent = Math.round(Math.min(salary / 52, WEEKLY_CAP_GB) * statYears);

  const grossAward = basePayout + customExGratia;
  const afcEnhancement = Math.max(0, grossAward - statutoryRedundancyEquivalent);

  // Treasury thresholds:
  // Any Special Severance Payment (ex-gratia) requires DHSC & Treasury sign-off.
  // Exit packages >= £100,000 or salary >= £150,000 require Ministerial approval.
  const requiresMinisterialApproval = grossAward >= 100000 || salary >= 150000;
  const treasuryApprovalRequired = requiresMinisterialApproval || customExGratia > 0;

  // Tax treatment under ITEPA 2003 s.403 (first £30,000 tax-free)
  const taxFreeAmount = Math.min(grossAward, TAX_FREE_FLOOR);
  const taxableAmount = Math.max(0, grossAward - TAX_FREE_FLOOR);
  const baseSalaryTax = calculateTotalIncomeTax(salary);
  const totalTaxWithExit = calculateTotalIncomeTax(salary + taxableAmount);
  const estimatedTax = Math.max(0, Math.round(totalTaxWithExit - baseSalaryTax));
  const estimatedNet = grossAward - estimatedTax;

  return {
    monthlyGrossPay,
    monthsAwarded,
    grossAward,
    statutoryRedundancyEquivalent,
    afcEnhancement,
    treasuryApprovalRequired,
    requiresMinisterialApproval,
    taxFreeAmount,
    taxableAmount,
    estimatedTax,
    estimatedNet,
  };
}

/* ── PIP Exit Engine ─────────────────────────────────────────────── */

export interface PipExitParams {
  salary: number;
  yearsOfService: number;
  noticeWeeks?: number;
  pipStage?: 'pre_pip' | 'formal_pip' | 'final_warning';
  currentOffer?: number;
}

export interface PipExitResult {
  monthlyGrossPay: number;
  weeklyGrossPay: number;
  contractualNoticePay: number;
  hasUnfairDismissalRights: boolean;
  processCostAvoidanceMin: number;
  processCostAvoidanceMax: number;
  benchmarkedExGratiaMin: number;
  benchmarkedExGratiaMax: number;
  recommendedSettlementTarget: number;
  taxFreeExGratia: number;
  taxableNotice: number;
  estimatedNet: number;
  legalFeeTarget: number;
}

export function calcPipExit({
  salary,
  yearsOfService,
  noticeWeeks,
  pipStage = 'formal_pip',
  currentOffer = 0,
}: PipExitParams): PipExitResult {
  const monthlyGrossPay = Math.round(salary / 12);
  const weeklyGrossPay = Math.round(salary / 52);
  const years = Math.max(0, Math.floor(yearsOfService));

  // Statutory notice (ERA 1996 s.86) vs contractual notice
  const statutoryNoticeWeeks = years < 1 ? 1 : Math.min(years, 12);
  const effectiveNoticeWeeks = noticeWeeks && noticeWeeks > 0 ? noticeWeeks : statutoryNoticeWeeks;
  const contractualNoticePay = Math.round(weeklyGrossPay * effectiveNoticeWeeks);

  // Ordinary unfair dismissal qualifying period (ERA 1996 s.108): 6 months where the effective date of
  // termination is on or after 1 January 2027 (ERA 2025 s.25; S.I. 2026/559), 2 years before then.
  const hasUnfairDismissalRights = yearsOfService * 12 >= getUnfairDismissalRules().qualifyingMonths;

  // PIP Process cost avoidance for employer:
  // Running a 60-90 day PIP involves management time, HR hours, and salary during the procedure.
  const stageMultiplier = pipStage === 'final_warning' ? 1.0 : pipStage === 'formal_pip' ? 2.0 : 2.5;
  const processCostAvoidanceMin = Math.round(monthlyGrossPay * (stageMultiplier * 0.75));
  const processCostAvoidanceMax = Math.round(monthlyGrossPay * (stageMultiplier * 1.25));

  // Commercial ex-gratia benchmark range:
  // With unfair dismissal rights: 2 to 3.5 months' pay. Without: 1 to 2 months' pay.
  const exGratiaMonthsMin = hasUnfairDismissalRights ? 2.0 : 1.0;
  const exGratiaMonthsMax = hasUnfairDismissalRights ? 3.5 : 2.0;

  const benchmarkedExGratiaMin = Math.round(monthlyGrossPay * exGratiaMonthsMin);
  const benchmarkedExGratiaMax = Math.round(monthlyGrossPay * exGratiaMonthsMax);

  // Recommended settlement package (Notice + Ex-Gratia median)
  const recommendedSettlementTarget = contractualNoticePay + Math.round((benchmarkedExGratiaMin + benchmarkedExGratiaMax) / 2);

  // Tax treatment: Notice within the PENP rules is taxable as earnings (ITEPA s.402D), ex-gratia is tax-free up to £30k (s.403)
  const targetExGratia = Math.max(0, recommendedSettlementTarget - contractualNoticePay);
  const taxFreeExGratia = Math.min(targetExGratia, TAX_FREE_FLOOR);
  const taxableExGratia = Math.max(0, targetExGratia - TAX_FREE_FLOOR);
  const totalTaxable = contractualNoticePay + taxableExGratia;

  const baseTax = calculateTotalIncomeTax(salary);
  const totalTax = calculateTotalIncomeTax(salary + totalTaxable);
  const estimatedTax = Math.max(0, Math.round(totalTax - baseTax));
  const estimatedNet = recommendedSettlementTarget - estimatedTax;

  const legalFeeTarget = hasUnfairDismissalRights ? 750 : 500;

  return {
    monthlyGrossPay,
    weeklyGrossPay,
    contractualNoticePay,
    hasUnfairDismissalRights,
    processCostAvoidanceMin,
    processCostAvoidanceMax,
    benchmarkedExGratiaMin,
    benchmarkedExGratiaMax,
    recommendedSettlementTarget,
    taxFreeExGratia,
    taxableNotice: contractualNoticePay,
    estimatedNet,
    legalFeeTarget,
  };
}
