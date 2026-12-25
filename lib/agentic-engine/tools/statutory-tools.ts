/**
 * Tool 1: Statutory Invariant Verifier
 * Deterministically enforces Employment Rights Act 1996, ITEPA 2003, and TULRCA 1992.
 */

import { AIToolDefinition } from '@/lib/ai/types';
import { getMinimumShortfall, getVerdict } from '@/lib/calculations';
import { getRatesForDate } from '@/lib/statutory-rates';
import { StatutoryFloorReport } from '../types';

const CALCULATOR_REASON: Record<string, string> = {
  unfair_dismissal: 'dismissal',
  constructive_dismissal: 'constructive',
  pip: 'performance',
};

export const verifyStatutoryInvariantsTool: AIToolDefinition = {
  name: 'verify_statutory_invariants',
  description: 'Deterministically evaluates statutory redundancy (ERA 1996 s.162), contractual notice/PILON (ERA 1996 s.86), and ITEPA 2003 s.403 tax liability without AI hallucination.',
  parameters: {
    type: 'object',
    properties: {
      salary: { type: 'number', description: 'Gross annual salary in GBP' },
      yearsOfService: { type: 'number', description: 'Completed years of service (max 20)' },
      age: { type: 'number', description: 'Age at termination date' },
      employerOffer: { type: 'number', description: 'Current settlement offer from employer' },
      noticeWeeks: { type: 'number', description: 'Contractual notice weeks (defaults to statutory minimum)' },
      monthsOfService: { type: 'number', description: 'Exact service in months, where known' },
      offerIncludesNotice: { type: 'boolean', description: 'False when notice pay is paid on top of the offer (defaults to true)' },
      disputeReason: { type: 'string', description: 'Dispute reason: redundancy, pip, dismissal, discrimination, etc.' },
      isDiscrimination: { type: 'boolean', description: 'Whether discrimination (protected characteristics under Equality Act 2010) is present' },
      jurisdiction: { type: 'string', description: 'GB (England/Scotland/Wales) or NI (Northern Ireland)', enum: ['GB', 'NI'] },
    },
    required: ['salary', 'yearsOfService', 'age', 'employerOffer'],
  },
  execute: (args) => {
    const salary = Number(args.salary);
    const years = Math.min(Math.max(0, Number(args.yearsOfService)), 20);
    const months = args.monthsOfService != null ? Math.max(0, Math.floor(Number(args.monthsOfService))) : Math.floor(years * 12);
    const age = Number(args.age);
    const offer = Number(args.employerOffer);
    const jurisdiction = (args.jurisdiction === 'NI' ? 'NI' : 'GB') as 'GB' | 'NI';
    const disputeReason = String(args.disputeReason || 'other');
    const offerIncludesNotice = args.offerIncludesNotice !== false;
    const isDiscrimination = Boolean(args.isDiscrimination || disputeReason === 'discrimination');
    const discriminationParam = isDiscrimination ? 'yes' : 'no';

    const rates = getRatesForDate();
    const weeklyCap = jurisdiction === 'NI' ? rates.weeklyCapNI : rates.weeklyCapGB;

    const verdict = getVerdict(
      salary,
      months,
      age,
      offer,
      // The calculator's own reason codes, so the typical range matches the employee's result
      CALCULATOR_REASON[disputeReason] ?? disputeReason,
      discriminationParam,
      Number(args.noticeWeeks ?? 0),
      jurisdiction,
      offerIncludesNotice,
    );

    // The same minimum the employee sees: notice pay plus statutory redundancy pay. The basic award is
    // left out because it is only payable if an unfair dismissal claim succeeds (ERA 1996 ss.118-119).
    // With no offer there is nothing to compare, so no shortfall is reported.
    const delta = offer > 0 ? getMinimumShortfall(verdict) : 0;

    const report: StatutoryFloorReport = {
      statutoryRedundancyPay: verdict.redundancy,
      noticePayPilon: verdict.pilon,
      statutoryMinimumTotal: verdict.minimum,
      weeklyCapUsed: weeklyCap,
      maxServiceYearsApplied: years,
      taxFreeTerminationPortion: verdict.taxFreeAmount,
      taxableTerminationPortion: verdict.taxableTermination,
      estimatedTaxLiability: verdict.estimatedTax,
      estimatedNetTakeHome: verdict.estimatedNet,
      isOfferBelowStatutoryMinimum: delta > 0,
      statutoryShortfallDelta: delta,
      offerIncludesNotice: verdict.offerIncludesNotice,
      jurisdiction,
      verdict: verdict.verdict,
      effectiveOffer: verdict.effectiveOffer,
      governingLegislation: jurisdiction === 'NI'
        ? 'Employment Rights (Northern Ireland) Order 1996 arts 118 and 197 & ITEPA 2003 s.403'
        : `Employment Rights Act 1996 ss.86, 162, 227 & ITEPA 2003 s.403 (April 2026 Rate: £${rates.weeklyCapGB}/wk)`,
    };

    return report as unknown as Record<string, unknown>;
  },
};
