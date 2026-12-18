'use client'

import React, { useState, useMemo } from 'react'
import Link from 'next/link'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import FaqAccordion from '@/components/FaqAccordion'
import { calcProtectiveAward, type ProtectiveAwardResult } from '@/lib/calculations'
import { getProtectiveAwardMaxDays } from '@/lib/statutory-rates'

function formatCurrency(n: number): string {
  return '£' + Math.round(n).toLocaleString('en-GB')
}

const FAQS = [
  {
    q: 'What is the maximum protective award an Employment Tribunal can make in 2026?',
    a: 'For dismissals taking effect on or after 6 April 2026, an Employment Tribunal can award up to 180 days of gross pay per employee under Section 189(4) of TULRCA 1992, as amended by the Employment Rights Act 2025. For dismissals that took effect before 6 April 2026 the maximum is 90 days. The tribunal assesses the seriousness of the employer’s failure to consult before deciding the number of days.',
  },
  {
    q: 'What if some redundancies took effect before 6 April 2026 and some after?',
    a: 'The law is unclear when dismissals in the same redundancy exercise fall either side of 6 April 2026. One view is that the 180-day maximum applies only if the first dismissal took effect on or after that date. This calculator follows that view, so if the first dismissal was before 6 April 2026, select the earlier option. An independent solicitor can confirm which maximum applies to your claim.',
  },
  {
    q: 'Does the 180-day maximum apply in Northern Ireland?',
    a: 'No. The increase to 180 days amends Section 189 of TULRCA 1992, which applies in England, Wales and Scotland. Northern Ireland has separate legislation, so this calculator keeps the 90-day maximum for Northern Ireland.',
  },
  {
    q: 'How much will I receive if my employer is insolvent or enters administration?',
    a: 'If your employer is insolvent, you claim from the government Insolvency Service. By law, payments from the National Insurance Fund are capped at 8 weeks of pay. In 2026, the statutory weekly cap is £751 in Great Britain (£783 in Northern Ireland), making the maximum government payout £6,008 in Great Britain (£6,264 in Northern Ireland).',
  },
  {
    q: 'Do I have to belong to a trade union to claim a protective award?',
    a: 'No. If a recognised trade union exists, they must submit the claim. If there is no recognised union, elected employee representatives can claim. If your employer failed to organise elections for representatives, affected employees can submit individual or group claims directly to the tribunal.',
  },
  {
    q: 'What is the strict time limit for claiming a protective award?',
    a: 'For dismissals taking effect on or after 1 October 2026, you must start ACAS Early Conciliation within 6 months less 1 day from the date the last of the dismissals took effect (TULRCA 1992 s.189(5), as amended by the Employment Rights Act 2025). If that date was before 1 October 2026, the old limit of 3 months less 1 day applies. If you miss the deadline, the Employment Tribunal will almost certainly reject your claim.',
  },
  {
    q: 'Can I claim a protective award if I sign a settlement agreement?',
    a: 'No. Standard settlement agreements include an express waiver of all statutory claims, including claims under Section 189 of TULRCA 1992. However, knowing your potential protective award entitlement gives you vital negotiation standing to negotiate a higher compensation payment before signing.',
  },
  {
    q: 'Is a protective award taxable in the UK?',
    a: 'Yes. Under HMRC Employment Income Manual EIM02550 and Section 62 of ITEPA 2003, protective awards are classified as statutory remuneration (wages) rather than termination compensation. Because they represent taxable earnings, the £30,000 exemption under Section 403 does not apply. Protective awards are subject to standard PAYE income tax and Class 1 National Insurance.',
  },
]

export default function ProtectiveAwardClient() {
  const [salaryInput, setSalaryInput] = useState<string>('39000')
  const [employeesOption, setEmployeesOption] = useState<'under20' | '20to99' | '100plus'>('20to99')
  const [statusOption, setStatusOption] = useState<'solvent' | 'insolvent'>('solvent')
  const [daysAwarded, setDaysAwarded] = useState<number>(180)
  const [jurisdiction, setJurisdiction] = useState<'GB' | 'NI'>('GB')
  const [dismissalTiming, setDismissalTiming] = useState<'on_or_after' | 'before'>('on_or_after')

  // TULRCA 1992 s.189(4): 180 days for GB dismissals from 6 April 2026, otherwise 90 days
  const maxDays = useMemo(
    () => getProtectiveAwardMaxDays(jurisdiction, dismissalTiming === 'before' ? '2026-04-05' : null).maxDays,
    [jurisdiction, dismissalTiming],
  )
  const effectiveDays = Math.min(daysAwarded, maxDays)

  const salaryNum = useMemo(() => {
    const parsed = parseFloat(salaryInput.replace(/[^0-9.]/g, ''))
    return isNaN(parsed) || parsed < 0 ? 0 : parsed
  }, [salaryInput])

  const employeesCount = useMemo(() => {
    if (employeesOption === 'under20') return 10
    if (employeesOption === '100plus') return 100
    return 30
  }, [employeesOption])

  const result: ProtectiveAwardResult = useMemo(() => {
    return calcProtectiveAward({
      salary: salaryNum,
      daysAwarded: effectiveDays,
      firstDismissalDate: dismissalTiming === 'before' ? '2026-04-05' : null,
      employerStatus: statusOption,
      jurisdiction,
      employeesProposed: employeesCount,
    })
  }, [salaryNum, effectiveDays, dismissalTiming, statusOption, jurisdiction, employeesCount])

  return (
    <>
      <Nav />
      <main className="bg-paper min-h-screen">
        {/* Hero Section */}
        <section className="pt-12 pb-10 border-b border-rule bg-paper">
          <div className="sc-container max-w-4xl mx-auto px-5">
            <div className="flex items-center gap-2 mb-4">
              <Link href="/guides/" className="text-xs font-medium text-muted hover:text-ink transition-colors uppercase tracking-wider">
                Guides
              </Link>
              <span className="text-muted text-xs">/</span>
              <Link href="/guides/protective-award/" className="text-xs font-medium text-muted hover:text-ink transition-colors uppercase tracking-wider">
                Protective Award
              </Link>
              <span className="text-muted text-xs">/</span>
              <span className="text-xs text-ink truncate font-medium">Calculator</span>
            </div>

            <div className="inline-flex items-center gap-2 border border-rule-strong rounded-full px-3.5 py-1 text-xs font-semibold text-ink bg-white/70 mb-4">
              <span className="w-1.5 h-1.5 rounded-full bg-coral" />
              TULRCA 1992 s.189 · 2026 UK Statutory Rates
            </div>

            <h1 className="sc-h1 mb-4 text-3xl md:text-4xl text-ink">
              Protective Award Calculator UK
            </h1>

            <p className="sc-lead text-muted max-w-2xl text-base md:text-lg mb-6 leading-relaxed">
              Calculate your potential compensation if your employer proposed 20 or more redundancies without collective consultation. Tribunals can award up to 180 days of gross pay for dismissals from 6 April 2026 (90 days before then).
            </p>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted border-t border-rule pt-4">
              <span>Statutory baseline: SI 2026/310 (£751/week)</span>
              <span className="w-1.5 h-1.5 rounded-full bg-muted/40" />
              <span>Independent &amp; confidential</span>
              <span className="w-1.5 h-1.5 rounded-full bg-muted/40" />
              <span>Zero email required</span>
            </div>
          </div>
        </section>

        {/* Interactive Calculator Section */}
        <section className="py-10 md:py-14 border-b border-rule bg-white">
          <div className="sc-container max-w-5xl mx-auto px-5">
            <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_1fr] gap-8 md:gap-12 items-start">
              {/* Form Controls Column */}
              <div className="bg-paper p-6 md:p-8 rounded-2xl border border-rule flex flex-col gap-6">
                <div className="border-b border-rule pb-4">
                  <h2 className="text-lg font-bold text-ink mb-1">Your Employment Details</h2>
                  <p className="text-body text-muted">Enter your salary and redundancy circumstances below.</p>
                </div>

                {/* Gross Annual Salary */}
                <div>
                  <label htmlFor="salary" className="block text-xs font-bold text-ink uppercase tracking-wider mb-2">
                    Gross Annual Salary (£)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted font-bold text-base">£</span>
                    <input
                      id="salary"
                      type="text"
                      inputMode="numeric"
                      value={salaryInput}
                      onChange={(e) => setSalaryInput(e.target.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, ''))}
                      placeholder="e.g. 39000"
                      className="w-full pl-9 pr-4 py-3 rounded-xl border border-rule bg-white text-ink text-base font-semibold focus:outline-none focus:border-coral transition-colors"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2 mt-2.5">
                    {['25000', '35000', '50000', '75000'].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setSalaryInput(preset)}
                        className={`text-xs px-2.5 py-1 rounded-md border transition-colors ${
                          salaryInput === preset
                            ? 'bg-ink text-white border-ink'
                            : 'bg-white text-muted border-rule hover:text-ink'
                        }`}
                      >
                        £{parseInt(preset).toLocaleString('en-GB')}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Number of redundancies proposed */}
                <div>
                  <label className="block text-xs font-bold text-ink uppercase tracking-wider mb-2">
                    Redundancies Proposed at Your Workplace
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setEmployeesOption('under20')}
                      className={`p-3 text-left rounded-xl border transition-all ${
                        employeesOption === 'under20'
                          ? 'border-coral bg-[#FFF7F4] shadow-sm'
                          : 'border-rule bg-white hover:border-rule-strong'
                      }`}
                    >
                      <span className="block font-bold text-xs text-ink mb-0.5">Under 20</span>
                      <span className="block text-[11px] text-muted">Individual rules only</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEmployeesOption('20to99')}
                      className={`p-3 text-left rounded-xl border transition-all ${
                        employeesOption === '20to99'
                          ? 'border-coral bg-[#FFF7F4] shadow-sm'
                          : 'border-rule bg-white hover:border-rule-strong'
                      }`}
                    >
                      <span className="block font-bold text-xs text-ink mb-0.5">20 to 99</span>
                      <span className="block text-[11px] text-muted">30 days consultation</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEmployeesOption('100plus')}
                      className={`p-3 text-left rounded-xl border transition-all ${
                        employeesOption === '100plus'
                          ? 'border-coral bg-[#FFF7F4] shadow-sm'
                          : 'border-rule bg-white hover:border-rule-strong'
                      }`}
                    >
                      <span className="block font-bold text-xs text-ink mb-0.5">100 or more</span>
                      <span className="block text-[11px] text-muted">45 days consultation</span>
                    </button>
                  </div>
                  {employeesOption === 'under20' && (
                    <div className="mt-2.5 p-3 rounded-lg bg-[#FFF2EE] border border-coral/30 text-xs text-[#A8341F] leading-relaxed">
                      <strong>Statutory Threshold Note:</strong> Collective consultation rights apply only when an employer proposes 20 or more redundancies within 90 days. For fewer than 20 redundancies, standard unfair dismissal rules apply instead.
                    </div>
                  )}
                </div>

                {/* Employer Financial Status */}
                <div>
                  <label className="block text-xs font-bold text-ink uppercase tracking-wider mb-2">
                    Employer Status
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setStatusOption('solvent')}
                      className={`p-3 text-left rounded-xl border transition-all ${
                        statusOption === 'solvent'
                          ? 'border-coral bg-[#FFF7F4] shadow-sm'
                          : 'border-rule bg-white hover:border-rule-strong'
                      }`}
                    >
                      <span className="block font-bold text-xs text-ink mb-0.5">Trading (Solvent)</span>
                      <span className="block text-[11px] text-muted">Actual gross pay, uncapped</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusOption('insolvent')}
                      className={`p-3 text-left rounded-xl border transition-all ${
                        statusOption === 'insolvent'
                          ? 'border-coral bg-[#FFF7F4] shadow-sm'
                          : 'border-rule bg-white hover:border-rule-strong'
                      }`}
                    >
                      <span className="block font-bold text-xs text-ink mb-0.5">Insolvent (Bust)</span>
                      <span className="block text-[11px] text-muted">Insolvency Service: capped at 8 wks</span>
                    </button>
                  </div>
                </div>

                {/* Award Days Selector */}
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <label htmlFor="award-days" className="text-xs font-bold text-ink uppercase tracking-wider">
                      Days of Protective Award ({effectiveDays} Days)
                    </label>
                    <span className="text-xs text-muted font-medium">Max {maxDays} Days (~{(maxDays / 7).toFixed(2)} weeks)</span>
                  </div>
                  <input
                    id="award-days"
                    type="range"
                    min="14"
                    max={maxDays}
                    step="1"
                    value={effectiveDays}
                    onChange={(e) => setDaysAwarded(parseInt(e.target.value, 10))}
                    className="w-full accent-coral cursor-pointer"
                  />
                  <div className="flex justify-between text-[11px] text-muted mt-1">
                    <span>14 days</span>
                    <span>{Math.round(maxDays / 3)} days</span>
                    <span>{Math.round((maxDays * 2) / 3)} days</span>
                    <span className="font-bold text-ink">{maxDays} days (Full award)</span>
                  </div>
                </div>

                {/* Jurisdiction */}
                <div>
                  <label className="block text-xs font-bold text-ink uppercase tracking-wider mb-2">
                    Jurisdiction
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setJurisdiction('GB')}
                      className={`py-2 px-3 text-xs font-semibold rounded-lg border text-center transition-colors ${
                        jurisdiction === 'GB'
                          ? 'bg-ink text-white border-ink'
                          : 'bg-white text-muted border-rule hover:text-ink'
                      }`}
                    >
                      England, Wales &amp; Scotland (£751 cap)
                    </button>
                    <button
                      type="button"
                      onClick={() => setJurisdiction('NI')}
                      className={`py-2 px-3 text-xs font-semibold rounded-lg border text-center transition-colors ${
                        jurisdiction === 'NI'
                          ? 'bg-ink text-white border-ink'
                          : 'bg-white text-muted border-rule hover:text-ink'
                      }`}
                    >
                      Northern Ireland (£783 cap)
                    </button>
                  </div>
                </div>

                {/* First dismissal date: decides the 90- or 180-day maximum (GB only) */}
                {jurisdiction === 'GB' && (
                  <fieldset>
                    <legend className="block text-xs font-bold text-ink uppercase tracking-wider mb-2">
                      When did (or will) the first dismissal take effect?
                    </legend>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        aria-pressed={dismissalTiming === 'on_or_after'}
                        onClick={() => setDismissalTiming('on_or_after')}
                        className={`p-3 text-left rounded-xl border transition-all ${
                          dismissalTiming === 'on_or_after'
                            ? 'border-coral bg-[#FFF7F4] shadow-sm'
                            : 'border-rule bg-white hover:border-rule-strong'
                        }`}
                      >
                        <span className="block font-bold text-xs text-ink mb-0.5">On or after 6 April 2026</span>
                        <span className="block text-[11px] text-muted">Maximum 180 days</span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={dismissalTiming === 'before'}
                        onClick={() => setDismissalTiming('before')}
                        className={`p-3 text-left rounded-xl border transition-all ${
                          dismissalTiming === 'before'
                            ? 'border-coral bg-[#FFF7F4] shadow-sm'
                            : 'border-rule bg-white hover:border-rule-strong'
                        }`}
                      >
                        <span className="block font-bold text-xs text-ink mb-0.5">Before 6 April 2026</span>
                        <span className="block text-[11px] text-muted">Maximum 90 days</span>
                      </button>
                    </div>
                    <p className="mt-2.5 text-[11px] text-muted leading-relaxed">
                      If dismissals in your redundancy fell either side of 6 April 2026, the maximum is uncertain. This calculator uses the date of the first dismissal. An independent solicitor can confirm which applies.
                    </p>
                  </fieldset>
                )}
              </div>

              {/* Live Output Card Column */}
              <div className="flex flex-col gap-5">
                <div className="rounded-2xl border-2 border-coral/30 bg-paper p-6 md:p-8 shadow-sm">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded bg-[#FBF0EE] text-[#A8341F]">
                      Statutory Award Estimate
                    </span>
                    <span className="text-xs font-medium text-muted">
                      {statusOption === 'solvent' ? 'Solvent Employer' : 'Insolvent Employer'}
                    </span>
                  </div>

                  <div className="mb-4">
                    <div className="text-3xl md:text-4xl font-extrabold text-ink tracking-tight mb-1">
                      {statusOption === 'solvent'
                        ? formatCurrency(result.solventAward)
                        : formatCurrency(result.insolventAward)}
                    </div>
                    <p className="text-body text-muted">
                      Estimated gross entitlement based on {effectiveDays} days ({result.weeksAwarded} weeks) of remuneration.
                    </p>
                  </div>

                  {/* Summary Metric Rows */}
                  <div className="border-t border-rule pt-4 flex flex-col gap-2.5 text-xs">
                    <div className="flex justify-between py-1 border-b border-rule/60">
                      <span className="text-muted">Gross Weekly Pay</span>
                      <span className="font-bold text-ink">{formatCurrency(result.weeklyGrossPay)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-rule/60">
                      <span className="text-muted">Award Period</span>
                      <span className="font-bold text-ink">{effectiveDays} days ({result.weeksAwarded} weeks)</span>
                    </div>

                    {statusOption === 'solvent' ? (
                      <div className="flex justify-between py-1 border-b border-rule/60">
                        <span className="text-muted">Statutory Cap Status</span>
                        <span className="font-bold text-coral">Uncapped (Actual Earnings)</span>
                      </div>
                    ) : (
                      <>
                        <div className="flex justify-between py-1 border-b border-rule/60">
                          <span className="text-muted">Insolvency Service Limit</span>
                          <span className="font-bold text-ink">8 weeks @ £{result.weeklyCapUsed}/wk</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-rule/60">
                          <span className="text-muted">Government Payment</span>
                          <span className="font-bold text-coral">{formatCurrency(result.insolventAward)}</span>
                        </div>
                        {result.insolventShortfall > 0 && (
                          <div className="flex justify-between py-1 border-b border-rule/60">
                            <span className="text-muted">Unsecured Debt Claim</span>
                            <span className="font-bold text-muted">{formatCurrency(result.insolventShortfall)}</span>
                          </div>
                        )}
                      </>
                    )}

                    <div className="flex justify-between py-1 border-b border-rule/60">
                      <span className="text-muted">Tax Classification (ITEPA s.62)</span>
                      <span className="font-bold text-ink">Taxable Earnings (PAYE)</span>
                    </div>

                    <div className="flex justify-between py-1">
                      <span className="text-muted">National Insurance</span>
                      <span className="font-bold text-ink">Class 1 Deductions</span>
                    </div>
                  </div>

                  {/* Tax Note */}
                  <div className="mt-4 p-3 rounded-lg bg-white border border-rule text-xs text-muted leading-relaxed">
                    Under HMRC EIM02550 and Section 62 of ITEPA 2003, protective awards are treated as remuneration rather than termination compensation. The Section 403 £30,000 exemption does not apply.
                  </div>

                  {/* Next Step Primary CTA */}
                  <div className="mt-6 flex flex-col gap-2.5">
                    <Link
                      href="/get-matched/"
                      className="w-full py-3.5 px-4 rounded-xl bg-coral text-white font-bold text-sm text-center hover:bg-[#c24f2d] transition-colors shadow-sm"
                    >
                      Connect with an independent solicitor →
                    </Link>
                    <p className="text-[11px] text-center text-muted">
                      Your employer typically contributes £350 to £750 + VAT to independent legal advice.
                    </p>
                  </div>
                </div>

                {/* ACAS Limitation Alert Box */}
                <div className="rounded-xl border border-rule bg-white p-5 flex items-start gap-3.5">
                  <div className="w-8 h-8 rounded-full bg-[#FFF2EE] text-[#A8341F] flex items-center justify-center flex-shrink-0 mt-0.5 font-bold text-sm">
                    !
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-ink mb-1">Strict Tribunal Deadline</h3>
                    <p className="text-body text-muted leading-relaxed">
                      You must start ACAS Early Conciliation within <strong>6 months less 1 day</strong> from the date the last dismissal took effect (<strong>3 months less 1 day</strong> if that was before 1 October 2026). Missing this window means you lose the right to claim a protective award.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Solvent vs Insolvent Comparison Guide */}
        <section className="py-12 border-b border-rule bg-paper">
          <div className="sc-container max-w-4xl mx-auto px-5">
            <h2 className="sc-section-h2 mb-4 text-center">Solvent vs Insolvent Employer Claims</h2>
            <p className="sc-lead text-center max-w-2xl mx-auto mb-8 text-sm md:text-base">
              The amount you actually recover depends heavily on whether your employer is actively trading or has entered liquidation.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white p-6 rounded-2xl border border-rule shadow-sm">
                <span className="inline-block px-2.5 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider bg-paper text-ink mb-3">
                  Option 1: Trading Employer
                </span>
                <h3 className="text-base font-bold text-ink mb-2">Claim Against a Solvent Company</h3>
                <p className="sc-body text-muted mb-4 leading-relaxed">
                  When the company continues trading, the award is paid directly by your employer. The calculation uses your actual gross earnings without any statutory weekly cap.
                </p>
                <ul className="flex flex-col gap-2 text-xs text-ink">
                  <li className="flex items-center gap-2">
                    <span className="text-coral font-bold">✓</span>
                    <span>Uncapped gross weekly pay applies</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-coral font-bold">✓</span>
                    <span>Up to 180 days awarded by the tribunal (90 days for dismissals before 6 April 2026)</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-coral font-bold">✓</span>
                    <span>Paid directly by the employer&apos;s funds</span>
                  </li>
                </ul>
              </div>

              <div className="bg-white p-6 rounded-2xl border border-rule shadow-sm">
                <span className="inline-block px-2.5 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider bg-[#FFF2EE] text-[#A8341F] mb-3">
                  Option 2: Insolvent Employer
                </span>
                <h3 className="text-base font-bold text-ink mb-2">Claim from the Insolvency Service</h3>
                <p className="sc-body text-muted mb-4 leading-relaxed">
                  When a company enters liquidation or administration, payments come from the National Insurance Fund via the Redundancy Payments Service.
                </p>
                <ul className="flex flex-col gap-2 text-xs text-ink">
                  <li className="flex items-center gap-2">
                    <span className="text-coral font-bold">✓</span>
                    <span>Capped at 8 weeks maximum (ERA 1996 s.184)</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-coral font-bold">✓</span>
                    <span>Capped at £751/week in GB (£783 in NI)</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-coral font-bold">✓</span>
                    <span>Statutory RPS claim limit up to £6,008</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Settlement Agreement Warning Section */}
        <section className="py-12 border-b border-rule bg-white">
          <div className="sc-container max-w-4xl mx-auto px-5">
            <div className="bg-paper p-6 md:p-8 rounded-2xl border border-rule flex flex-col md:flex-row items-center justify-between gap-6">
              <div className="max-w-xl">
                <span className="text-xs font-bold text-coral uppercase tracking-wider mb-1 block">
                  Settlement Agreement Warning
                </span>
                <h2 className="text-xl font-bold text-ink mb-2">
                  Have you been offered a settlement agreement?
                </h2>
                <p className="sc-body text-muted leading-relaxed">
                  Signing a settlement agreement waives your right to claim a protective award. If your employer failed to consult collectively on 20+ redundancies, you should factor this entitlement into your settlement negotiations.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto flex-shrink-0">
                <Link
                  href="/calculator/"
                  className="px-5 py-3 rounded-xl bg-ink text-white font-bold text-xs text-center hover:bg-ink/90 transition-colors"
                >
                  Check my settlement offer →
                </Link>
                <Link
                  href="/guides/protective-award/"
                  className="px-5 py-3 rounded-xl border border-rule bg-white text-ink font-semibold text-xs text-center hover:bg-paper transition-colors"
                >
                  Read the protective guide →
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* FAQs */}
        <section className="py-12 border-b border-rule bg-paper">
          <div className="sc-container max-w-4xl mx-auto px-5">
            <h2 className="sc-section-h2 mb-8 text-center">Frequently Asked Questions</h2>
            <div className="max-w-3xl mx-auto">
              <FaqAccordion faqs={FAQS} />
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}
