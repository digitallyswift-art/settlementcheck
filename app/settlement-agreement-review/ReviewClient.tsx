'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { calcRedundancy, WEEKLY_CAP_GB, WEEKLY_CAP_NI } from '@/lib/calculations'
import { STATUTORY_RATES_2026_27 } from '@/lib/statutory-rates'
import { trackSolicitorMatchClick } from '@/lib/telemetry'
import { AcasWatchdog } from '@/components/AcasWatchdog'
import { WithoutPrejudiceClarification } from '@/components/WithoutPrejudiceClarification'
import MandatoryLegalDisclaimers from '@/components/MandatoryLegalDisclaimers'

type FeeStatus = 'standard' | 'under_350' | 'none_stated' | 'not_sure'
type NoticeStatus = 'separated' | 'bundled' | 'working_notice' | 'not_sure'
type TaxThresholdStatus = 'under_30k' | 'over_30k' | 'not_sure'
type TriState = 'yes' | 'no' | 'not_sure'
type Jurisdiction = 'GB' | 'NI'

interface ChecklistFlag {
  id: string
  status: 'action' | 'watch' | 'info'
  title: string
  detail: string
  legislation: string
}

function formatGBP(val: number): string {
  return `£${Math.round(val).toLocaleString('en-GB')}`
}

function InfoPill({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="my-2">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="inline-flex items-center gap-1.5 text-xs text-[#5B6577] hover:text-[#0B1F3A] font-medium underline underline-offset-2 cursor-pointer bg-transparent border-0 p-0 transition-colors"
      >
        <span>i</span> {label} {open ? '▲' : '▼'}
      </button>
      {open && (
        <div className="mt-2 p-3 bg-[#0B1F3A]/5 border border-[#0B1F3A]/10 rounded-lg text-xs leading-relaxed text-[#4A5568]">
          {children}
        </div>
      )}
    </div>
  )
}

export default function ReviewClient() {
  const searchParams = useSearchParams()

  const [activeTab, setActiveTab] = useState<'checklist' | 'watchdog' | 'agenda'>('checklist')
  const [jurisdiction, setJurisdiction] = useState<Jurisdiction>('GB')

  // Structured zero-PII checklist state
  const [feeStatus, setFeeStatus] = useState<FeeStatus>('not_sure')
  const [noticeStatus, setNoticeStatus] = useState<NoticeStatus>('not_sure')
  const [taxStatus, setTaxStatus] = useState<TaxThresholdStatus>('not_sure')
  const [hasCovenants, setHasCovenants] = useState<TriState>('not_sure')
  const [hasPensionOrPiWaiver, setHasPensionOrPiWaiver] = useState<TriState>('not_sure')
  const [hasReferenceAndMutual, setHasReferenceAndMutual] = useState<TriState>('not_sure')

  // Optional numeric baseline fields (processed strictly in-browser)
  const [salary, setSalary] = useState('')
  const [yearsOfService, setYearsOfService] = useState('')
  const [age, setAge] = useState('')
  const [exGratiaOffer, setExGratiaOffer] = useState('')

  const [showSummary, setShowSummary] = useState(false)
  const [showOptionalFigures, setShowOptionalFigures] = useState(false)
  const [copiedAgenda, setCopiedAgenda] = useState(false)
  const hydratedRef = useRef(false)
  const summaryRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let hasRestoredNumeric = false
    try {
      const raw = sessionStorage.getItem('sc_review_draft')
      if (raw) {
        const parsed = JSON.parse(raw)
        if (parsed.jurisdiction === 'GB' || parsed.jurisdiction === 'NI') setJurisdiction(parsed.jurisdiction)
        if (parsed.feeStatus === 'standard' || parsed.feeStatus === 'under_350' || parsed.feeStatus === 'none_stated' || parsed.feeStatus === 'not_sure') {
          setFeeStatus(parsed.feeStatus)
        }
        if (parsed.noticeStatus === 'separated' || parsed.noticeStatus === 'bundled' || parsed.noticeStatus === 'working_notice' || parsed.noticeStatus === 'not_sure') {
          setNoticeStatus(parsed.noticeStatus)
        }
        if (parsed.taxStatus === 'under_30k' || parsed.taxStatus === 'over_30k' || parsed.taxStatus === 'not_sure') {
          setTaxStatus(parsed.taxStatus)
        }
        if (parsed.hasCovenants === 'yes' || parsed.hasCovenants === 'no' || parsed.hasCovenants === 'not_sure') {
          setHasCovenants(parsed.hasCovenants)
        }
        if (parsed.hasPensionOrPiWaiver === 'yes' || parsed.hasPensionOrPiWaiver === 'no' || parsed.hasPensionOrPiWaiver === 'not_sure') {
          setHasPensionOrPiWaiver(parsed.hasPensionOrPiWaiver)
        }
        if (parsed.hasReferenceAndMutual === 'yes' || parsed.hasReferenceAndMutual === 'no' || parsed.hasReferenceAndMutual === 'not_sure') {
          setHasReferenceAndMutual(parsed.hasReferenceAndMutual)
        }
        if (typeof parsed.salary === 'string' && parsed.salary) { setSalary(parsed.salary); hasRestoredNumeric = true }
        if (typeof parsed.yearsOfService === 'string' && parsed.yearsOfService) { setYearsOfService(parsed.yearsOfService); hasRestoredNumeric = true }
        if (typeof parsed.age === 'string' && parsed.age) { setAge(parsed.age); hasRestoredNumeric = true }
        if (typeof parsed.exGratiaOffer === 'string' && parsed.exGratiaOffer) { setExGratiaOffer(parsed.exGratiaOffer); hasRestoredNumeric = true }
      }
    } catch {
      // Safe fallback
    } finally {
      hydratedRef.current = true
    }

    if (hasRestoredNumeric) setShowOptionalFigures(true)

    if (!searchParams) return
    const pSalary = searchParams.get('salary')
    const pYears = searchParams.get('yearsNum') || searchParams.get('years') || searchParams.get('yearsOfService')
    const pAge = searchParams.get('age')
    const pOffer = searchParams.get('offer')

    if (pSalary) { setSalary(pSalary.replace(/[^0-9]/g, '')); setShowOptionalFigures(true) }
    if (pYears) { setYearsOfService(pYears.replace(/[^0-9]/g, '')); setShowOptionalFigures(true) }
    if (pAge) { setAge(pAge.replace(/[^0-9]/g, '')); setShowOptionalFigures(true) }
    if (pOffer) {
      const cleanOffer = pOffer.replace(/[^0-9]/g, '')
      setExGratiaOffer(cleanOffer)
      if (cleanOffer) setShowOptionalFigures(true)
      const num = Number(cleanOffer)
      if (num > 30000) setTaxStatus('over_30k')
      else if (num > 0) setTaxStatus('under_30k')
    }
  }, [searchParams])

  useEffect(() => {
    if (!hydratedRef.current) return
    try {
      sessionStorage.setItem(
        'sc_review_draft',
        JSON.stringify({
          jurisdiction,
          feeStatus,
          noticeStatus,
          taxStatus,
          hasCovenants,
          hasPensionOrPiWaiver,
          hasReferenceAndMutual,
          salary,
          yearsOfService,
          age,
          exGratiaOffer,
        })
      )
    } catch {
      // Safe fallback
    }
  }, [
    jurisdiction,
    feeStatus,
    noticeStatus,
    taxStatus,
    hasCovenants,
    hasPensionOrPiWaiver,
    hasReferenceAndMutual,
    salary,
    yearsOfService,
    age,
    exGratiaOffer,
  ])

  const weeklyCap = jurisdiction === 'NI' ? WEEKLY_CAP_NI : WEEKLY_CAP_GB
  const waiverActLabel =
    jurisdiction === 'NI'
      ? 'Employment Rights (Northern Ireland) Order 1996 art. 245'
      : 'Employment Rights Act 1996 s.203(3)'

  const numericSalary = Number(salary) || 0
  const numericYears = Number(yearsOfService) || 0
  const numericAge = Number(age) || 0
  const numericOffer = Number(exGratiaOffer) || 0

  const calculatedRedundancyBaseline = useMemo(() => {
    if (numericSalary > 0 && numericYears >= 2 && numericAge >= 18) {
      return calcRedundancy(numericSalary, numericYears * 12, numericAge, weeklyCap)
    }
    return null
  }, [numericSalary, numericYears, numericAge, weeklyCap])

  const flags = useMemo<ChecklistFlag[]>(() => {
    const items: ChecklistFlag[] = []

    // 1. Employer legal fee contribution (Trap 5 compliant)
    if (feeStatus === 'none_stated') {
      items.push({
        id: 'fee',
        status: 'action',
        title: 'Employer Legal Fee Contribution Not Recorded',
        detail:
          'While independent legal advice is required to validate a statutory waiver, employer fee contributions are a commercial convention rather than a legal obligation. Employers standardly provide a capped contribution (typically £350 to £500+ plus VAT) paid directly to your solicitor upon completion. Discuss with your solicitor whether to ask the employer to include a fee contribution and confirm engagement terms for any abortive or excess costs.',
        legislation: waiverActLabel,
      })
    } else if (feeStatus === 'under_350') {
      items.push({
        id: 'fee',
        status: 'watch',
        title: 'Employer Fee Contribution Below Typical Commercial Range',
        detail:
          'Employers standardly provide a capped contribution (typically £350 to £500+ plus VAT) upon completion. A lower cap may leave a balance payable under your solicitor’s terms if detailed negotiation is needed. Confirm fee scope and abortive-cost terms with your instructed solicitor before starting work.',
        legislation: waiverActLabel,
      })
    } else if (feeStatus === 'standard') {
      items.push({
        id: 'fee',
        status: 'info',
        title: 'Employer Legal Fee Contribution Recorded',
        detail:
          'A contribution in the standard commercial range (£350 to £500+ plus VAT upon completion) is noted. Your instructed solicitor will confirm whether this covers a standard review and outline their terms if negotiations extend beyond the cap or the agreement does not complete.',
        legislation: waiverActLabel,
      })
    } else {
      items.push({
        id: 'fee',
        status: 'watch',
        title: 'Check Employer Legal Fee Contribution Clause',
        detail:
          'Locate the legal fees clause in your draft agreement. Employers standardly provide a capped commercial contribution (typically £350 to £500+ plus VAT) payable upon completion. Confirm with your solicitor how fees exceeding the cap or abortive costs are handled.',
        legislation: waiverActLabel,
      })
    }

    // 2. Notice pay / PILON & PENP separation
    if (noticeStatus === 'bundled' || noticeStatus === 'not_sure') {
      items.push({
        id: 'pilon',
        status: 'action',
        title: 'Verify Notice Pay (PILON / PENP) Separation',
        detail:
          'Under ITEPA 2003 s.402D, any unworked notice period is treated as Post-Employment Notice Pay (PENP) and taxed as normal earnings (income tax and Class 1 NICs), even if bundled into an ex-gratia lump sum. Ask your solicitor to confirm contractual notice pay is clearly separated from the s.403 termination payment.',
        legislation: 'ITEPA 2003 s.402D',
      })
    } else if (noticeStatus === 'separated') {
      items.push({
        id: 'pilon',
        status: 'info',
        title: 'Notice Pay (PILON) Separated from Ex-Gratia Sum',
        detail:
          'Separating taxable PILON from genuine termination compensation helps align the draft with HMRC PENP rules. Your solicitor can verify that the notice calculation matches your contractual and statutory notice entitlement.',
        legislation: 'ITEPA 2003 s.402D',
      })
    } else {
      items.push({
        id: 'pilon',
        status: 'info',
        title: 'Working Notice Period Recorded',
        detail:
          'Working your full notice period avoids an unworked PENP deduction from the £30,000 exemption, as normal salary during notice is taxed through PAYE as usual.',
        legislation: 'ITEPA 2003 s.402D',
      })
    }

    // 3. £30,000 Tax-Free Cap & Employer Class 1A NIC
    const isOver30k = taxStatus === 'over_30k' || numericOffer > STATUTORY_RATES_2026_27.taxFreeLimit
    if (isOver30k) {
      items.push({
        id: 'tax',
        status: 'watch',
        title: 'Termination Payment Above £30,000 Tax-Free Cap',
        detail: `Under ITEPA 2003 s.403, genuine ex-gratia compensation up to £30,000 is exempt from income tax and National Insurance (subject to PENP rules). Statutory redundancy pay is exempt under s.309 and does not use that limit. Amounts above £30,000 are subject to income tax at your marginal rate and employer Class 1A NIC (${(STATUTORY_RATES_2026_27.employerClass1ANICRate * 100).toFixed(1)}% in 2026/27), while employee NIC remains 0%. Discuss tax allocation and any employer pension contribution options with your solicitor.`,
        legislation: 'ITEPA 2003 s.403',
      })
    } else {
      items.push({
        id: 'tax',
        status: 'info',
        title: '£30,000 Tax-Free Cap (ITEPA 2003 s.403)',
        detail:
          'Genuine termination compensation up to the £30,000 statutory cap is exempt from income tax and National Insurance. Statutory redundancy pay is exempt under s.309 and does not use that cap. Contractual earnings, accrued holiday pay, PENP (ss.402A to 402E), and any separate restrictive covenant payments (s.225) are taxed separately.',
        legislation: 'ITEPA 2003 s.403',
      })
    }

    // 4. Restrictive Covenants & s.225 Tax Consideration
    if (hasCovenants === 'yes' || hasCovenants === 'not_sure') {
      items.push({
        id: 'covenants',
        status: hasCovenants === 'yes' ? 'action' : 'watch',
        title: 'Post-Termination Restrictions & ITEPA s.225 Review',
        detail:
          'Discuss any new or restated non-compete, non-solicitation, or non-dealing clauses with your independent solicitor. Key discussion points include scope and duration (Tillman v Egon Zehnder [2019] UKSC 32), garden leave set-off, and whether separate consideration is allocated to covenants (which is taxable under PAYE and Class 1 NICs under ITEPA 2003 s.225 rather than the £30,000 exemption).',
        legislation: 'ITEPA 2003 s.225 / Tillman [2019] UKSC 32',
      })
    }

    // 5. Accrued Pension Rights & Future Personal Injury Carve-Outs
    if (hasPensionOrPiWaiver === 'yes' || hasPensionOrPiWaiver === 'not_sure') {
      items.push({
        id: 'waivers',
        status: hasPensionOrPiWaiver === 'yes' ? 'action' : 'watch',
        title: 'Accrued Pension Rights & Personal Injury Carve-Outs',
        detail:
          'Independent solicitors routinely check that the general waiver expressly carves out accrued occupational pension rights (inalienable under Pensions Act 1995 s.91), unknown future personal injury claims (BCCI v Ali [2001] UKHL 8), and claims to enforce the settlement agreement itself.',
        legislation: 'Pensions Act 1995 s.91 / BCCI v Ali [2001]',
      })
    }

    // 6. Agreed Reference & Mutual Non-Derogatory Clauses
    if (hasReferenceAndMutual === 'no' || hasReferenceAndMutual === 'not_sure') {
      items.push({
        id: 'reference',
        status: 'watch',
        title: 'Agreed Reference Schedule & Mutual Non-Derogatory Wording',
        detail:
          'Draft agreements often bind the employee to confidentiality and non-derogatory obligations without equivalent employer obligations or an agreed factual reference attached as a schedule. Add these points to your solicitor discussion agenda.',
        legislation: 'Commercial Practice / ACAS Guidance',
      })
    }

    // 7. Calculated Statutory Redundancy Baseline (Trap 4 compliant)
    if (calculatedRedundancyBaseline !== null && numericOffer > 0) {
      if (numericOffer < calculatedRedundancyBaseline) {
        items.push({
          id: 'baseline',
          status: 'action',
          title: 'Recorded Offer Below Calculated Statutory Redundancy Baseline',
          detail: `Your recorded ex-gratia figure (${formatGBP(numericOffer)}) is below the calculated statutory redundancy baseline of ${formatGBP(calculatedRedundancyBaseline)} (using the April 2026 ${jurisdiction} weekly pay cap of £${weeklyCap}). Note that statutory redundancy is subject to eligibility (ERA 1996 s.141 on unreasonable refusal of suitable alternative employment) and does not apply in cases of lawful dismissal for gross misconduct.`,
          legislation: jurisdiction === 'NI' ? 'ERO(NI) 1996' : 'ERA 1996 s.141 & s.162',
        })
      } else {
        items.push({
          id: 'baseline',
          status: 'info',
          title: 'Calculated Statutory Redundancy Baseline (Subject to Eligibility)',
          detail: `Your calculated statutory redundancy baseline is ${formatGBP(calculatedRedundancyBaseline)} (using the April 2026 ${jurisdiction} weekly pay cap of £${weeklyCap}, subject to eligibility under ERA 1996 s.141 and absence of gross misconduct). Your recorded ex-gratia figure of ${formatGBP(numericOffer)} is at or above this statutory redundancy baseline.`,
          legislation: jurisdiction === 'NI' ? 'ERO(NI) 1996' : 'ERA 1996 s.141 & s.162',
        })
      }
    }

    return items
  }, [
    feeStatus,
    noticeStatus,
    taxStatus,
    hasCovenants,
    hasPensionOrPiWaiver,
    hasReferenceAndMutual,
    calculatedRedundancyBaseline,
    numericOffer,
    jurisdiction,
    weeklyCap,
    waiverActLabel,
  ])

  const solicitorAgendaText = useMemo(() => {
    const lines = [
      'INTAKE AGENDA FOR YOUR INSTRUCTED SOLICITOR: PRE-CONSULTATION CLAUSE CHECKLIST',
      '',
      `Jurisdiction: ${jurisdiction === 'NI' ? 'Northern Ireland (£783/wk cap)' : 'Great Britain (£751/wk cap)'}`,
      numericOffer > 0 ? `Recorded Ex-Gratia Offer: ${formatGBP(numericOffer)}` : 'Recorded Ex-Gratia Offer: Not entered',
      calculatedRedundancyBaseline !== null
        ? `Calculated Statutory Redundancy Baseline (Subject to Eligibility): ${formatGBP(calculatedRedundancyBaseline)}`
        : 'Calculated Statutory Redundancy Baseline: Not calculated (optional context not entered)',
      '',
      'POINTS TO DISCUSS WITH YOUR INDEPENDENT SRA-REGULATED SOLICITOR:',
      ...flags.map((f, idx) => `${idx + 1}. ${f.title} (${f.legislation}): ${f.detail}`),
      '',
      'Important Privilege Notice: Do not send unreviewed financial proposals directly to HR; unreviewed correspondence can inadvertently waive legal privilege or compromise your position.',
    ]
    return lines.join('\n')
  }, [jurisdiction, numericOffer, calculatedRedundancyBaseline, flags])

  const getMatchedHref = useMemo(() => {
    const qs = new URLSearchParams()
    if (numericOffer > 0) qs.set('offer', String(Math.round(numericOffer)))
    if (numericSalary > 0) qs.set('salary', String(Math.round(numericSalary)))
    if (numericYears > 0) qs.set('yearsNum', String(Math.round(numericYears)))
    const query = qs.toString()
    return query ? `/get-matched/?${query}` : '/get-matched/'
  }, [numericOffer, numericSalary, numericYears])

  function handleGenerateSummary() {
    setShowSummary(true)
    requestAnimationFrame(() => {
      summaryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  const handleCopyAgenda = async () => {
    try {
      await navigator.clipboard.writeText(solicitorAgendaText)
      setCopiedAgenda(true)
      setTimeout(() => setCopiedAgenda(false), 3000)
    } catch {
      setCopiedAgenda(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      {/* Persistent SRA Rule 5.1 Independent Introducer & Non-Law-Firm Notice */}
      <div className="mb-6 p-4 bg-card border border-rule rounded-xl text-xs leading-relaxed text-muted">
        <strong className="text-ink font-semibold block mb-1">
          Independent Informational Checklist (Not Legal Advice, SRA Rule 5.1 Transparency)
        </strong>
        SettlementCheck is an independent statutory information platform and solicitor introducer, not an SRA-regulated law firm. This checklist runs entirely in your browser with zero document uploads or free-text data collection. Any SRA-regulated solicitor you choose to instruct acts solely in your independent best interest under {waiverActLabel}.
      </div>

      {/* Interactive Tool Suite Tabs */}
      <div className="flex flex-wrap items-center justify-center gap-2 mb-8">
        <button
          type="button"
          onClick={() => setActiveTab('checklist')}
          className={`min-h-[44px] px-4 py-2.5 rounded-lg text-xs font-semibold transition-[background-color,border-color,color,transform] duration-[150ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] cursor-pointer ${
            activeTab === 'checklist'
              ? 'bg-[#0B1F3A] text-white shadow-sm'
              : 'bg-white text-[#0B1F3A] border border-[#E2DCCE] hover:border-[#0B1F3A]'
          }`}
        >
          1. Clause &amp; Offer Checklist
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('watchdog')}
          className={`min-h-[44px] px-4 py-2.5 rounded-lg text-xs font-semibold transition-[background-color,border-color,color,transform] duration-[150ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] cursor-pointer ${
            activeTab === 'watchdog'
              ? 'bg-[#0B1F3A] text-white shadow-sm'
              : 'bg-white text-[#0B1F3A] border border-[#E2DCCE] hover:border-[#0B1F3A]'
          }`}
        >
          2. ACAS 10-Day Timeline Checker
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('agenda')}
          className={`min-h-[44px] px-4 py-2.5 rounded-lg text-xs font-semibold transition-[background-color,border-color,color,transform] duration-[150ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] cursor-pointer ${
            activeTab === 'agenda'
              ? 'bg-[#0B1F3A] text-white shadow-sm'
              : 'bg-white text-[#0B1F3A] border border-[#E2DCCE] hover:border-[#0B1F3A]'
          }`}
        >
          3. Solicitor Intake Agenda
        </button>
      </div>

      {/* Tab 2: ACAS Watchdog */}
      {activeTab === 'watchdog' && (
        <div className="mb-8">
          <AcasWatchdog />
        </div>
      )}

      {/* Tab 3: Solicitor Intake Agenda */}
      {activeTab === 'agenda' && (
        <div className="mb-8">
          <WithoutPrejudiceClarification
            initialOfferAmount={numericOffer > 0 ? numericOffer : undefined}
          />
        </div>
      )}

      {/* Tab 1: Zero-PII Deterministic Clause & Offer Readiness Checklist */}
      {activeTab === 'checklist' && (
        <div className="space-y-6 mb-8">
          <div className="bg-card border border-rule rounded-xl p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-rule pb-4 mb-5">
              <h2 className="text-xl font-serif font-bold text-ink m-0">
                Pre-solicitor clause check
              </h2>
              <span className="text-[12px] font-medium text-muted self-start sm:self-auto">
                Runs privately in your browser · No uploads
              </span>
            </div>

            <div className="space-y-6">
              {/* Jurisdiction */}
              <fieldset className="border-0 p-0 m-0">
                <legend className="block text-[13px] font-semibold text-ink mb-2 p-0">
                  Jurisdiction (statutory weekly cap &amp; waiver act)
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    aria-pressed={jurisdiction === 'GB'}
                    onClick={() => setJurisdiction('GB')}
                    className={`min-h-[48px] p-3 rounded-lg border text-left text-xs transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0B1F3A] focus-visible:outline-offset-2 ${
                      jurisdiction === 'GB'
                        ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                        : 'bg-paper text-ink border-rule hover:border-ink'
                    }`}
                  >
                    <div className="font-semibold">Great Britain (England, Scotland, Wales)</div>
                    <div className={`text-[12px] mt-0.5 ${jurisdiction === 'GB' ? 'text-white/80' : 'text-muted'}`}>
                      April 2026 cap: £751/week · ERA 1996 s.203(3)
                    </div>
                  </button>
                  <button
                    type="button"
                    aria-pressed={jurisdiction === 'NI'}
                    onClick={() => setJurisdiction('NI')}
                    className={`min-h-[48px] p-3 rounded-lg border text-left text-xs transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0B1F3A] focus-visible:outline-offset-2 ${
                      jurisdiction === 'NI'
                        ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                        : 'bg-paper text-ink border-rule hover:border-ink'
                    }`}
                  >
                    <div className="font-semibold">Northern Ireland</div>
                    <div className={`text-[12px] mt-0.5 ${jurisdiction === 'NI' ? 'text-white/80' : 'text-muted'}`}>
                      April 2026 cap: £783/week · ERO(NI) 1996 art. 245
                    </div>
                  </button>
                </div>
              </fieldset>

              {/* 6 Scannable Clause Rows */}
              <div className="divide-y divide-rule border-t border-rule">
                <fieldset className="py-4 border-0 m-0">
                  <legend className="text-[14px] font-semibold text-ink mb-2.5 p-0">
                    1. Employer legal fee contribution
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {([
                      { value: 'not_sure', label: 'Not sure' },
                      { value: 'standard', label: '£350 to £500+ plus VAT' },
                      { value: 'under_350', label: 'Under £350 plus VAT' },
                      { value: 'none_stated', label: 'None stated' },
                    ] as const).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={feeStatus === opt.value}
                        onClick={() => setFeeStatus(opt.value)}
                        className={`min-h-[44px] px-3.5 py-2 rounded-lg text-[13px] font-medium border cursor-pointer transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0B1F3A] focus-visible:outline-offset-2 ${
                          feeStatus === opt.value
                            ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                            : 'bg-paper text-ink border-rule hover:border-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="py-4 border-0 m-0">
                  <legend className="text-[14px] font-semibold text-ink mb-2.5 p-0">
                    2. Notice pay / PILON separation
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {([
                      { value: 'not_sure', label: 'Not sure' },
                      { value: 'separated', label: 'Separated from ex-gratia' },
                      { value: 'bundled', label: 'Bundled in lump sum' },
                      { value: 'working_notice', label: 'Working notice' },
                    ] as const).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={noticeStatus === opt.value}
                        onClick={() => setNoticeStatus(opt.value)}
                        className={`min-h-[44px] px-3.5 py-2 rounded-lg text-[13px] font-medium border cursor-pointer transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0B1F3A] focus-visible:outline-offset-2 ${
                          noticeStatus === opt.value
                            ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                            : 'bg-paper text-ink border-rule hover:border-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="py-4 border-0 m-0">
                  <legend className="text-[14px] font-semibold text-ink mb-2.5 p-0">
                    3. Ex-gratia sum vs £30,000 cap
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {([
                      { value: 'not_sure', label: 'Not sure' },
                      { value: 'under_30k', label: '£30,000 or less' },
                      { value: 'over_30k', label: 'Over £30,000' },
                    ] as const).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={taxStatus === opt.value}
                        onClick={() => setTaxStatus(opt.value)}
                        className={`min-h-[44px] px-3.5 py-2 rounded-lg text-[13px] font-medium border cursor-pointer transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0B1F3A] focus-visible:outline-offset-2 ${
                          taxStatus === opt.value
                            ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                            : 'bg-paper text-ink border-rule hover:border-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="py-4 border-0 m-0">
                  <legend className="text-[14px] font-semibold text-ink mb-2.5 p-0">
                    4. Post-termination restrictions (non-compete / non-solicit)
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {([
                      { value: 'not_sure', label: 'Not sure' },
                      { value: 'yes', label: 'Yes, included' },
                      { value: 'no', label: 'No restrictions' },
                    ] as const).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={hasCovenants === opt.value}
                        onClick={() => setHasCovenants(opt.value)}
                        className={`min-h-[44px] px-3.5 py-2 rounded-lg text-[13px] font-medium border cursor-pointer transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0B1F3A] focus-visible:outline-offset-2 ${
                          hasCovenants === opt.value
                            ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                            : 'bg-paper text-ink border-rule hover:border-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="py-4 border-0 m-0">
                  <legend className="text-[14px] font-semibold text-ink mb-2.5 p-0">
                    5. Pension or personal injury waiver wording
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {([
                      { value: 'not_sure', label: 'Not sure' },
                      { value: 'yes', label: 'Yes, broad waiver' },
                      { value: 'no', label: 'Carve-outs included' },
                    ] as const).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={hasPensionOrPiWaiver === opt.value}
                        onClick={() => setHasPensionOrPiWaiver(opt.value)}
                        className={`min-h-[44px] px-3.5 py-2 rounded-lg text-[13px] font-medium border cursor-pointer transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0B1F3A] focus-visible:outline-offset-2 ${
                          hasPensionOrPiWaiver === opt.value
                            ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                            : 'bg-paper text-ink border-rule hover:border-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="py-4 border-0 m-0">
                  <legend className="text-[14px] font-semibold text-ink mb-2.5 p-0">
                    6. Agreed reference &amp; mutual non-derogatory clause
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {([
                      { value: 'not_sure', label: 'Not sure' },
                      { value: 'yes', label: 'Yes, both included' },
                      { value: 'no', label: 'Missing or one-sided' },
                    ] as const).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={hasReferenceAndMutual === opt.value}
                        onClick={() => setHasReferenceAndMutual(opt.value)}
                        className={`min-h-[44px] px-3.5 py-2 rounded-lg text-[13px] font-medium border cursor-pointer transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0B1F3A] focus-visible:outline-offset-2 ${
                          hasReferenceAndMutual === opt.value
                            ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                            : 'bg-paper text-ink border-rule hover:border-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </fieldset>
              </div>

              <InfoPill label="Six statutory conditions for a valid settlement agreement (ERA 1996 s.203(3))">
                Under Section 203(3) of the Employment Rights Act 1996 (and art. 245 ERO(NI) 1996 in Northern Ireland), a settlement agreement waiving statutory employment claims is only legally binding if all six conditions are met: (1) it is in writing; (2) it relates to the particular complaint or proceedings (see also <em>Bathgate v Technip Singapore PTE Ltd [2023] CSIH 48</em> on plain and unequivocal drafting); (3) the employee has received advice from a relevant independent adviser; (4) the adviser has professional indemnity insurance in force; (5) the agreement identifies the adviser; and (6) the agreement states that the statutory conditions regulating settlement agreements are satisfied.
              </InfoPill>

              {/* Optional Numeric Baseline Inputs (Progressive Disclosure) */}
              <div className="pt-4 border-t border-rule">
                <button
                  type="button"
                  aria-expanded={showOptionalFigures}
                  onClick={() => setShowOptionalFigures((prev) => !prev)}
                  className="min-h-[44px] inline-flex items-center gap-2 text-[13px] font-semibold text-ink underline underline-offset-2 hover:text-coral-ink bg-transparent border-0 p-0 cursor-pointer"
                >
                  <span>
                    {showOptionalFigures
                      ? 'Hide optional salary & offer figures'
                      : 'Add optional salary & offer figures (calculates redundancy baseline)'}
                  </span>
                  <span aria-hidden="true">{showOptionalFigures ? '▲' : '▼'}</span>
                </button>

                {showOptionalFigures && (
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mt-4">
                    <div>
                      <label htmlFor="salary-input" className="block text-xs font-medium text-ink mb-1">
                        Gross Annual Salary (£)
                      </label>
                      <input
                        id="salary-input"
                        type="text"
                        inputMode="numeric"
                        placeholder="55000"
                        value={salary}
                        onChange={(e) => setSalary(e.target.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, ''))}
                        className="w-full min-h-[44px] p-2.5 border border-rule rounded-lg text-[16px] sm:text-sm bg-paper text-ink placeholder-[#647084] focus:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0B1F3A] focus-visible:outline-offset-2"
                      />
                    </div>
                    <div>
                      <label htmlFor="service-input" className="block text-xs font-medium text-ink mb-1">
                        Complete Years of Service
                      </label>
                      <input
                        id="service-input"
                        type="text"
                        inputMode="numeric"
                        placeholder="4"
                        value={yearsOfService}
                        onChange={(e) => setYearsOfService(e.target.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, ''))}
                        className="w-full min-h-[44px] p-2.5 border border-rule rounded-lg text-[16px] sm:text-sm bg-paper text-ink placeholder-[#647084] focus:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0B1F3A] focus-visible:outline-offset-2"
                      />
                    </div>
                    <div>
                      <label htmlFor="age-input" className="block text-xs font-medium text-ink mb-1">
                        Age
                      </label>
                      <input
                        id="age-input"
                        type="text"
                        inputMode="numeric"
                        placeholder="38"
                        value={age}
                        onChange={(e) => setAge(e.target.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, ''))}
                        className="w-full min-h-[44px] p-2.5 border border-rule rounded-lg text-[16px] sm:text-sm bg-paper text-ink placeholder-[#647084] focus:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0B1F3A] focus-visible:outline-offset-2"
                      />
                    </div>
                    <div>
                      <label htmlFor="offer-input" className="block text-xs font-medium text-ink mb-1">
                        Proposed Ex-Gratia Offer (£)
                      </label>
                      <input
                        id="offer-input"
                        type="text"
                        inputMode="numeric"
                        placeholder="15000"
                        value={exGratiaOffer}
                        onChange={(e) => setExGratiaOffer(e.target.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, ''))}
                        className="w-full min-h-[44px] p-2.5 border border-rule rounded-lg text-[16px] sm:text-sm bg-paper text-ink placeholder-[#647084] focus:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0B1F3A] focus-visible:outline-offset-2"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleGenerateSummary}
                  className="w-full sm:w-auto min-h-[48px] px-6 py-3.5 bg-[#C24D29] hover:bg-[#A83E1E] text-white font-semibold rounded-lg text-[15px] transition-colors cursor-pointer"
                >
                  Generate solicitor discussion checklist →
                </button>
              </div>
            </div>
          </div>

          {/* Checklist Summary Output */}
          {showSummary && (
            <div ref={summaryRef} className="bg-card border border-rule rounded-xl p-6 sm:p-8 space-y-6 scroll-mt-24">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-rule pb-4">
                <h2 className="text-xl font-serif font-bold text-ink m-0">
                  Your pre-solicitor summary
                </h2>
                <button
                  type="button"
                  onClick={handleCopyAgenda}
                  className="min-h-[44px] px-4 py-2 bg-[#0B1F3A] hover:bg-[#0B1F3A]/90 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer self-start sm:self-auto"
                >
                  {copiedAgenda ? '✓ Agenda Copied' : 'Copy Solicitor Agenda'}
                </button>
              </div>

              {/* Statutory Summary Tiles */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-paper p-3.5 rounded-lg border border-rule">
                  <span className="text-xs text-muted block mb-1">Weekly Pay Cap (2026/27)</span>
                  <span className="text-lg font-bold text-ink">£{weeklyCap}/wk ({jurisdiction})</span>
                </div>
                <div className="bg-paper p-3.5 rounded-lg border border-rule">
                  <span className="text-xs text-muted block mb-1">Tax-Free Cap (s.403)</span>
                  <span className="text-lg font-bold text-ink">£30,000</span>
                </div>
                <div className="bg-paper p-3.5 rounded-lg border border-rule">
                  <span className="text-xs text-muted block mb-1">Recorded Ex-Gratia Offer</span>
                  <span className="text-lg font-bold text-ink">
                    {numericOffer > 0 ? formatGBP(numericOffer) : 'Not recorded'}
                  </span>
                </div>
                <div className="bg-paper p-3.5 rounded-lg border border-rule">
                  <span className="text-xs text-muted block mb-1">Statutory Baseline (Est.)</span>
                  <span className="text-lg font-bold text-ink">
                    {calculatedRedundancyBaseline !== null
                      ? formatGBP(calculatedRedundancyBaseline)
                      : 'Enter context'}
                  </span>
                </div>
              </div>

              {/* Checklist Flags */}
              <div className="space-y-3">
                {flags.map((flag) => (
                  <div
                    key={flag.id}
                    className={`p-4 rounded-lg border text-sm flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                      flag.status === 'action'
                        ? 'bg-[#FEF5F3] border-[#F3C4B8] text-ink'
                        : flag.status === 'watch'
                        ? 'bg-[#FEFBF0] border-[#E0CB94] text-ink'
                        : 'bg-paper border-rule text-ink'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded font-mono font-semibold uppercase ${
                            flag.status === 'action'
                              ? 'bg-coral-btn text-white'
                              : flag.status === 'watch'
                              ? 'bg-[#7A5B15] text-white'
                              : 'bg-[#0B1F3A] text-white'
                          }`}
                        >
                          {flag.status === 'action'
                            ? 'Priority Topic'
                            : flag.status === 'watch'
                            ? 'Check With Solicitor'
                            : 'Statutory Note'}
                        </span>
                        <span className="font-semibold text-ink">{flag.title}</span>
                      </div>
                      <p className="text-body sm:text-body text-ink/90 leading-relaxed m-0">{flag.detail}</p>
                    </div>
                    <span className="text-[11px] text-muted whitespace-nowrap self-end sm:self-auto font-mono">
                      {flag.legislation}
                    </span>
                  </div>
                ))}
              </div>

              {/* High-Intent Next Step Box */}
              <div className="bg-ink text-paper p-6 sm:p-8 rounded-xl space-y-4">
                <div className="space-y-2">
                  <span className="text-xs font-mono uppercase tracking-wider text-coral-onDark font-semibold block">
                    Independent Solicitor Review • {waiverActLabel}
                  </span>
                  <h3 className="text-xl sm:text-2xl font-serif font-bold text-white m-0">
                    Connect with an Independent SRA-Regulated Employment Solicitor
                  </h3>
                  <p className="text-body sm:text-body text-paper opacity-90 max-w-2xl leading-relaxed m-0">
                    For a settlement agreement to be legally binding, you must receive independent legal advice. Employers standardly provide a capped commercial contribution (typically £350 to £500+ plus VAT) paid directly to your solicitor upon completion. Your solicitor will confirm all fee terms, including any abortive or excess costs, before starting work.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                  <Link
                    href={getMatchedHref}
                    onClick={() =>
                      trackSolicitorMatchClick('review_checklist_cta', {
                        offer: numericOffer || undefined,
                        salary: numericSalary || undefined,
                      })
                    }
                    className="inline-flex justify-center items-center min-h-[48px] px-6 py-3.5 bg-[#C24D29] hover:bg-[#A83E1E] text-white font-semibold rounded-lg text-[15px] transition-colors text-center"
                  >
                    Match with an SRA solicitor →
                  </Link>
                  <Link
                    href="/calculator/"
                    className="inline-flex justify-center items-center min-h-[48px] px-5 py-3.5 bg-transparent border border-paper text-white hover:bg-white hover:text-ink font-medium rounded-lg text-sm transition-colors text-center"
                  >
                    Open full settlement calculator
                  </Link>
                </div>
                <div className="pt-1">
                  <Link
                    href="/tribunal-backlog-tracker/"
                    className="inline-flex items-center min-h-[44px] text-[13px] text-paper/85 hover:text-white underline underline-offset-2 transition-colors"
                  >
                    Check tribunal wait times →
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Persistent Mandatory Regulatory Disclaimers across ALL tabs */}
      <MandatoryLegalDisclaimers className="mt-6" />
    </div>
  )
}
