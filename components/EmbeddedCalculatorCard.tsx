'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import { calcRedundancy, formatCurrency, WEEKLY_CAP_GB } from '@/lib/calculations'

export interface StatutoryPill {
  label: string
  value: string
  statute: string
}

export interface EmbeddedCalculatorCardProps {
  badge?: string
  title?: string
  subtitle?: string
  disputeType?: string
  statutoryPills?: StatutoryPill[]
  initialSalary?: number
  initialYears?: number
  initialAge?: number
  ctaText?: string
}

const DEFAULT_PILLS: StatutoryPill[] = [
  { label: 'Weekly Cap', value: '£751/week', statute: 'SI 2026/310' },
  { label: 'Tax-Free Shield', value: '£30,000', statute: 'ITEPA 2003 s.403' },
  { label: 'Independent Legal Advice', value: 'Capped Fee Contribution', statute: 'Commercial Standard' },
]

const REDUNDANCY_PILLS: StatutoryPill[] = [
  { label: 'Weekly Cap (GB)', value: '£751/week', statute: 'SI 2026/310' },
  { label: 'Max Statutory Pay', value: '£22,530 (30 wks)', statute: 'ERA 1996 s.162' },
  { label: 'Tax-Free Shield', value: '£30,000', statute: 'ITEPA 2003 s.403' },
]

function mapDisputeTypeToCalcParams(disputeType?: string): { reason?: string; discrimination?: string } {
  switch (disputeType) {
    case 'redundancy':
      return { reason: 'redundancy_individual' }
    case 'constructive_dismissal':
      return { reason: 'constructive' }
    case 'unfair_dismissal':
    case 'disciplinary_pip':
      return { reason: 'performance' }
    case 'executive_severance':
    case 'protected_conversation':
    case 'nhs_settlement':
      return { reason: 'mutual' }
    case 'discrimination':
    case 'maternity':
    case 'whistleblowing':
      return { discrimination: 'yes' }
    default:
      return {}
  }
}

export default function EmbeddedCalculatorCard({
  badge = 'Interactive Statutory Check',
  title = 'Check Your Settlement Offer Against April 2026 Statutory Limits',
  subtitle = 'Evaluate statutory redundancy, notice pay, and tax-free exit compensation before signing.',
  disputeType = 'general',
  statutoryPills,
  initialSalary = 45000,
  initialYears = 4,
  initialAge = 38,
  ctaText = 'Calculate My Complete Settlement Package →',
}: EmbeddedCalculatorCardProps) {
  const effectivePills = statutoryPills ?? (disputeType === 'redundancy' ? REDUNDANCY_PILLS : DEFAULT_PILLS)
  const isRedundancyMode = disputeType === 'redundancy'
  const [salary, setSalary] = useState<string>(String(initialSalary))
  const [years, setYears] = useState<string>(String(initialYears))
  const [age, setAge] = useState<string>(String(initialAge))

  const numSalary = parseInt(salary.replace(/[^0-9]/g, ''), 10) || 0
  const numYears = Math.min(40, parseInt(years.replace(/[^0-9]/g, ''), 10) || 0)
  const parsedAge = parseInt(age.replace(/[^0-9]/g, ''), 10)
  const numAge = isNaN(parsedAge) || parsedAge === 0 ? 38 : Math.min(75, Math.max(18, parsedAge))

  const srp = useMemo(() => {
    return calcRedundancy(numSalary, numYears * 12, numAge, WEEKLY_CAP_GB)
  }, [numSalary, numYears, numAge])

  const typicalLow = useMemo(() => {
    // 1 month gross + SRP
    const monthlyGross = Math.round(numSalary / 12)
    return Math.max(srp, monthlyGross + srp)
  }, [numSalary, srp])

  const typicalHigh = useMemo(() => {
    // 3 months gross + SRP
    const threeMonthsGross = Math.round((numSalary / 12) * 3)
    return Math.max(typicalLow, threeMonthsGross + srp)
  }, [numSalary, srp, typicalLow])

  const calculatorQuery = useMemo(() => {
    const params = new URLSearchParams()
    if (numSalary > 0) params.set('salary', String(numSalary))
    if (numYears > 0) params.set('yearsNum', String(numYears))
    if (numAge > 0) params.set('age', String(numAge))
    const mapped = mapDisputeTypeToCalcParams(disputeType)
    if (mapped.reason) params.set('reason', mapped.reason)
    if (mapped.discrimination) params.set('discrimination', mapped.discrimination)
    if (disputeType && disputeType !== 'general') params.set('sourceGuide', disputeType)
    return `/calculator/?${params.toString()}`
  }, [numSalary, numYears, numAge, disputeType])

  return (
    <aside
      aria-label="Embedded Settlement Calculator"
      className="my-8 rounded-xl border border-rule-strong bg-[#FDFBF7] p-5 sm:p-7"
    >
      <div className="flex flex-col gap-5">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-4">
          <span className="text-[13px] font-semibold text-coral-ink">
            {badge}
          </span>
          <span className="text-[12px] font-medium text-muted">
            April 2026 UK rates (£751/wk cap)
          </span>
        </div>

        {/* Title and Subtitle */}
        <div>
          <h3 className="font-serif text-[20px] sm:text-[23px] font-bold text-ink leading-tight m-0">
            {title}
          </h3>
          <p className="text-[13px] sm:text-[14px] text-muted leading-relaxed mt-1.5 mb-0">
            {subtitle}
          </p>
        </div>

        {/* Statutory Invariant Pills */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {effectivePills.map((pill, idx) => (
            <div
              key={idx}
              className="bg-white rounded-lg p-2.5 border border-rule/80 flex flex-col gap-0.5"
            >
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                {pill.label}
              </span>
              <span className="text-[13px] font-bold text-ink">{pill.value}</span>
              <span className="text-[10px] text-muted/70 font-mono">{pill.statute}</span>
            </div>
          ))}
        </div>

        {/* Interactive Controls */}
        <div className="bg-white/80 rounded-xl p-4 sm:p-5 border border-rule">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="card-salary" className="block text-[12px] font-medium text-muted mb-1">
                Gross Annual Salary
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted text-sm font-medium">£</span>
                <input
                  id="card-salary"
                  type="text"
                  inputMode="numeric"
                  value={salary}
                  onChange={(e) => setSalary(e.target.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, ''))}
                  placeholder="e.g. 45000"
                  className="w-full pl-7 pr-3 py-2 text-sm font-semibold text-ink bg-white border border-rule rounded-lg focus:outline-none focus:border-coral transition-colors"
                />
              </div>
            </div>

            <div>
              <label htmlFor="card-years" className="block text-[12px] font-medium text-muted mb-1">
                Complete Years of Service
              </label>
              <input
                id="card-years"
                type="text"
                inputMode="numeric"
                value={years}
                onChange={(e) => {
                  const clean = e.target.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '')
                  if (clean.length <= 2) setYears(clean)
                }}
                placeholder="e.g. 4"
                className="w-full px-3 py-2 text-sm font-semibold text-ink bg-white border border-rule rounded-lg focus:outline-none focus:border-coral transition-colors"
              />
            </div>

            <div>
              <label htmlFor="card-age" className="block text-[12px] font-medium text-muted mb-1">
                Age
              </label>
              <input
                id="card-age"
                type="text"
                inputMode="numeric"
                value={age}
                onChange={(e) => {
                  const clean = e.target.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '')
                  if (clean.length <= 2) setAge(clean)
                }}
                placeholder="e.g. 38"
                className="w-full px-3 py-2 text-sm font-semibold text-ink bg-white border border-rule rounded-lg focus:outline-none focus:border-coral transition-colors"
              />
            </div>
          </div>

          {/* Real-time Baseline Readout */}
          <div className="mt-4 pt-4 border-t border-rule/80 grid grid-cols-2 sm:grid-cols-3 gap-3 items-center">
            <div>
              <span className="block text-[11px] text-muted font-medium">
                Statutory Redundancy Baseline
              </span>
              <span className="text-[15px] sm:text-[17px] font-bold text-ink">
                {formatCurrency(srp)}
              </span>
              <span className="block text-[10px] text-muted">ERA 1996 s.162 (subject to eligibility)</span>
            </div>

            <div>
              <span className="block text-[11px] text-muted font-medium">
                {isRedundancyMode ? 'If Offered a Settlement Package' : 'Illustrative Commercial Range'}
              </span>
              <span className="text-[15px] sm:text-[17px] font-bold text-coral-ink">
                {formatCurrency(typicalLow)} to {formatCurrency(typicalHigh)}
              </span>
              <span className="block text-[10px] text-muted">
                {isRedundancyMode
                  ? 'Statutory + 1 to 3 months enhanced range'
                  : 'Statutory + 1 to 3 months illustrative range'}
              </span>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <span className="block text-[11px] text-muted font-medium">
                Tax-Free Portion
              </span>
              <span className="text-[15px] sm:text-[17px] font-bold text-ink">
                {formatCurrency(Math.min(30000, typicalHigh))}
              </span>
              <span className="block text-[10px] text-muted">ITEPA 2003 s.403 (up to £30k)</span>
            </div>
          </div>
        </div>

        {/* CTA and Legal Fee Reminder */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <p className="text-[12px] text-muted m-0 leading-normal max-w-[52ch]">
            Statutory baselines are subject to qualifying service, absence of gross misconduct, and ERA 1996 s.141 rules. Under Section 203(3) ERA 1996, independent advice is required for a binding waiver. Employers standardly offer a capped contribution (typically £350 to £500+ plus VAT) directly to your solicitor upon completion. Fees above the cap or abortive work remain subject to your solicitor&apos;s terms.
          </p>

          <Link
            href={calculatorQuery}
            className="inline-flex items-center justify-center whitespace-nowrap rounded-lg bg-coral-btn hover:bg-coral-hover px-5 py-3 text-sm font-semibold text-white transition-colors text-center"
          >
            {ctaText}
          </Link>
        </div>
      </div>
    </aside>
  )
}
