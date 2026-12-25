'use client'

import { useSearchParams, useRouter } from 'next/navigation'
import React, { Suspense, useState, useEffect } from 'react'
import Link from 'next/link'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import {
  getVerdict,
  formatCurrency,
  getMinimumShortfall,
  VerdictResult,
  WEEKLY_CAP_GB,
  WEEKLY_CAP_NI,
} from '@/lib/calculations'
import { calcInputsChanged, parseCalcInputs, type LeadCalcInputs } from '@/lib/leads/calc-inputs'
import { trackClientEvent, trackSolicitorMatchClick } from '@/lib/telemetry'
import { CONSENT_CHANGED_EVENT, readConsentCookie } from '@/lib/consent'
import InlineSolicitorIntakeCard from '@/components/InlineSolicitorIntakeCard'

/* ── Types ──────────────────────────────────────────────────────── */

interface EditableInputs {
  salary: string
  yearsNum: string
  monthsNum: string
  age: string
  offer: string
  offerIncludesNotice: string
  reason: string
  discrimination: string
  contractualNotice: string
}

const REASON_LABELS: Record<string, string> = {
  redundancy: 'Redundancy',
  redundancy_collective: 'Collective redundancy (20+ people)',
  dismissal: 'Unfair dismissal',
  constructive: 'Constructive dismissal',
  resignation: 'Resignation / mutual agreement',
  mutual: 'Mutual agreement',
  other: 'Other / Unspecified',
}

// First visible field of the intake card for its current step (email at step 1,
// name at step 2, code at step 3). Never falls back to the hidden honeypot input.
function getVisibleIntakeInput(): HTMLInputElement | null {
  for (const id of ['sc-personal-email', 'sc-first-name', 'sc-otp-code']) {
    const input = document.getElementById(id) as HTMLInputElement | null
    if (input) return input
  }
  return null
}

/* ── Compact Edit Inputs Drawer ─────────────────────────────────── */

function InputsSummaryPanel({
  inputs,
  jurisdiction,
  onJurisdictionChange,
  onUpdate,
}: {
  inputs: EditableInputs
  jurisdiction: 'GB' | 'NI'
  onJurisdictionChange: (j: 'GB' | 'NI') => void
  onUpdate: (next: EditableInputs) => void
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<EditableInputs>(inputs)
  const [editError, setEditError] = useState<string | null>(null)
  const [showJurisdiction, setShowJurisdiction] = useState(false)

  function togglePanel() {
    if (!open) setDraft(inputs)
    setOpen((o) => !o)
    setEditError(null)
  }

  function set(k: keyof EditableInputs, v: string) {
    setDraft((d) => ({ ...d, [k]: v }))
    setEditError(null)
  }

  function apply() {
    const s = parseFloat(draft.salary)
    const a = parseInt(draft.age, 10)
    const y = draft.yearsNum === '' ? 0 : parseInt(draft.yearsNum, 10)
    const m = draft.monthsNum === '' ? 0 : parseInt(draft.monthsNum, 10)
    const o = draft.offer === '' ? 0 : parseFloat(draft.offer)
    const n = draft.contractualNotice === '' ? 0 : parseInt(draft.contractualNotice, 10)

    if (!draft.salary || isNaN(s) || s <= 0) {
      setEditError('Please enter an annual salary above £0.')
      return
    }
    if (!draft.age || isNaN(a) || a < 16 || a > 100) {
      setEditError('Please enter an age between 16 and 100.')
      return
    }
    if (isNaN(y) || isNaN(m) || y < 0 || y > 60 || m < 0 || m > 11) {
      setEditError('Enter 0 to 60 years and 0 to 11 additional months.')
      return
    }
    if (isNaN(o) || o < 0) {
      setEditError('Please enter a settlement offer of £0 or more.')
      return
    }
    if (isNaN(n) || n < 0 || n > 52) {
      setEditError('Enter contractual notice between 0 and 52 weeks.')
      return
    }
    if (!draft.reason) {
      setEditError('Please select a reason for leaving.')
      return
    }

    setEditError(null)
    onUpdate({
      ...draft,
      yearsNum: String(y),
      monthsNum: String(m),
      offer: String(o),
      contractualNotice: String(n),
    })
    setOpen(false)
  }

  const fields: {
    key: keyof EditableInputs
    label: string
    type: 'number' | 'select' | 'pill'
    options?: { value: string; label: string }[]
  }[] = [
    { key: 'salary', label: 'Annual salary (£)', type: 'number' },
    { key: 'yearsNum', label: 'Years of service', type: 'number' },
    { key: 'monthsNum', label: 'Additional months', type: 'number' },
    { key: 'age', label: 'Age', type: 'number' },
    { key: 'offer', label: 'Settlement offer (£)', type: 'number' },
    {
      key: 'offerIncludesNotice',
      label: 'Notice included in offer',
      type: 'pill',
      options: [
        { value: 'true', label: 'Yes (included)' },
        { value: 'false', label: 'No (paid on top)' },
      ],
    },
    {
      key: 'reason',
      label: 'Reason for leaving',
      type: 'select',
      options: Object.entries(REASON_LABELS).map(([value, label]) => ({ value, label })),
    },
    {
      key: 'discrimination',
      label: 'Discrimination element',
      type: 'pill',
      options: [
        { value: 'no', label: 'No' },
        { value: 'yes', label: 'Yes' },
        { value: 'not_sure', label: 'Not sure' },
      ],
    },
    { key: 'contractualNotice', label: 'Contractual notice (weeks)', type: 'number' },
  ]

  return (
    <div className="mb-4 sm:mb-5">
      <div className="flex items-center justify-between gap-2 pb-1 border-b border-[#E2DCCE]">
        <button
          type="button"
          onClick={togglePanel}
          className="inline-flex items-center gap-1.5 min-h-[44px] py-2 pr-2 text-[14px] font-semibold text-[#0B1F3A] hover:text-[#C24D29] transition-colors bg-transparent border-0 cursor-pointer shrink-0"
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M10 13L5 8L10 3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {open ? 'Close inputs' : 'Edit numbers'}
        </button>

        <div className="flex items-center gap-1.5 text-[13px] text-[#525D70] min-w-0">
          <span className="sm:hidden truncate">
            {jurisdiction} · £{jurisdiction === 'NI' ? WEEKLY_CAP_NI : WEEKLY_CAP_GB}/wk cap
          </span>
          <span className="hidden sm:inline">
            2026/27 rates · {jurisdiction === 'NI' ? 'Northern Ireland' : 'England, Scotland & Wales'} (£{jurisdiction === 'NI' ? WEEKLY_CAP_NI : WEEKLY_CAP_GB}/wk cap)
          </span>
          {!showJurisdiction ? (
            <button
              type="button"
              onClick={() => setShowJurisdiction(true)}
              className="inline-flex items-center min-h-[44px] px-1.5 underline underline-offset-2 text-[#0B1F3A] hover:text-[#C24D29] bg-transparent border-0 cursor-pointer text-[13px] font-medium shrink-0"
            >
              Change
            </button>
          ) : (
            <div className="inline-flex gap-1.5 shrink-0">
              {(['GB', 'NI'] as const).map((j) => (
                <button
                  key={j}
                  type="button"
                  onClick={() => {
                    onJurisdictionChange(j)
                    setShowJurisdiction(false)
                  }}
                  className="min-h-[44px] min-w-[44px] px-3 py-1 rounded-full text-[13px] font-semibold border cursor-pointer"
                  style={{
                    background: jurisdiction === j ? '#0B1F3A' : '#fff',
                    color: jurisdiction === j ? '#fff' : '#0B1F3A',
                    borderColor: jurisdiction === j ? '#0B1F3A' : '#E2DCCE',
                  }}
                >
                  {j === 'GB' ? 'GB' : 'NI'}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {open && (
        <div className="bg-white border border-[#E2DCCE] rounded-xl p-5 mt-3 shadow-sm flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-[18px] font-bold text-[#0B1F3A] m-0">Your details</h3>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center text-[22px] text-[#525D70] hover:text-[#0B1F3A] leading-none bg-transparent border-0 cursor-pointer"
              aria-label="Close inputs"
            >
              &times;
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4">
            {fields.map((f) => (
              <div key={f.key} className="min-w-0">
                {f.type === 'pill' && f.options ? (
                  <fieldset className="border-0 p-0 m-0">
                    <legend className="text-[13px] font-medium text-[#525D70] mb-1.5 p-0">{f.label}</legend>
                    <div className="flex flex-wrap gap-1.5">
                      {f.options.map((o) => (
                        <button
                          key={o.value}
                          type="button"
                          aria-pressed={draft[f.key] === o.value}
                          onClick={() => set(f.key, o.value)}
                          className="min-h-[44px] px-3 py-1.5 rounded-full text-[13px] font-medium border cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0B1F3A] focus-visible:outline-offset-2"
                          style={{
                            background: draft[f.key] === o.value ? '#0B1F3A' : '#fff',
                            color: draft[f.key] === o.value ? '#fff' : '#0B1F3A',
                            borderColor: draft[f.key] === o.value ? '#0B1F3A' : '#E2DCCE',
                          }}
                        >
                          {o.label}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                ) : (
                  <>
                    <label htmlFor={`sc-edit-${f.key}`} className="block text-[13px] font-medium text-[#525D70] mb-1.5">
                      {f.label}
                    </label>
                    {f.type === 'number' && (
                      <input
                        id={`sc-edit-${f.key}`}
                        type="text"
                        inputMode="numeric"
                        className="w-full min-h-[44px] border border-[#D8D2C6] rounded-md py-2 px-3 text-[16px] text-[#0B1F3A] bg-white tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0B1F3A] focus-visible:outline-offset-2"
                        value={draft[f.key]}
                        onChange={(e) => set(f.key, e.target.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, ''))}
                      />
                    )}
                    {f.type === 'select' && f.options && (
                      <select
                        id={`sc-edit-${f.key}`}
                        className="w-full min-h-[44px] py-2 px-3 text-[16px] text-[#0B1F3A] bg-white border border-[#D8D2C6] rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0B1F3A] focus-visible:outline-offset-2"
                        value={draft[f.key]}
                        onChange={(e) => set(f.key, e.target.value)}
                      >
                        {f.options.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>

          {editError && (
            <div role="alert" className="p-3 bg-[#FBF0EE] border border-[#D9A99E] rounded-lg text-[13px] font-medium text-[#A8341F]">
              {editError}
            </div>
          )}

          <button type="button" onClick={apply} className="btn-primary self-start min-h-[44px] cursor-pointer">
            Recalculate
          </button>
        </div>
      )}
    </div>
  )
}

/* ── 1. Verdict Hero Card (Top-Left on Desktop, 1st on Mobile) ──── */

function getVerdictCopy(result: VerdictResult, offer: number, yearsNum: number) {
  const typicalRangeText = result.typicalHighUncapped
    ? `${formatCurrency(result.typicalLow)}+ (uncapped)`
    : `${formatCurrency(result.typicalLow)} to ${formatCurrency(result.typicalHigh)}`

  let pillText = 'Within Typical Range'
  let headerBg = '#F2F5F8'
  let headerBorder = '#C8D3DF'
  let pillColor = '#0B1F3A'
  let headline = `Your ${formatCurrency(offer)} offer sits within the typical range.`
  let summary = `Typical settlements for ${yearsNum} ${yearsNum === 1 ? 'year' : 'years'} of service sit around ${typicalRangeText}. Even an offer in this range needs an independent solicitor to sign it off and check the fine print.`

  if (offer === 0) {
    pillText = 'Pre-Offer Baseline'
    headerBg = '#F2F5F8'
    headerBorder = '#C8D3DF'
    pillColor = '#0B1F3A'
    headline = `Your calculated minimum is ${formatCurrency(result.minimum)}.`
    summary = `That covers ${
      result.redundancy > 0
        ? `${formatCurrency(result.pilon)} notice pay and ${formatCurrency(result.redundancy)} statutory redundancy`
        : `${formatCurrency(result.pilon)} notice pay`
    } for ${yearsNum} ${yearsNum === 1 ? 'year' : 'years'} of service (subject to eligibility). Typical settlements in similar cases sit around ${typicalRangeText}.`
  } else if (result.verdict === 'BELOW_MINIMUM') {
    const shortfall = getMinimumShortfall(result)
    pillText = 'Below Calculated Minimum'
    headerBg = '#FBF0EE'
    headerBorder = '#D9A99E'
    pillColor = '#A8341F'
    const offerText = result.offerIncludesNotice ? 'offer is' : 'offer plus notice pay is'
    headline = `Your ${formatCurrency(offer)} ${offerText} ${formatCurrency(shortfall)} below your calculated minimum.`
    summary = `Your calculated minimum for notice and redundancy pay is ${formatCurrency(result.minimum)} (subject to eligibility). An independent solicitor can check whether anything has been missed.`
  } else if (result.verdict === 'BELOW_TYPICAL') {
    pillText = 'Below Typical Range'
    headerBg = '#FEFBF0'
    headerBorder = '#E0CB94'
    pillColor = '#9A6B16'
    headline = `Your ${formatCurrency(offer)} offer covers the minimum, but sits below typical payouts.`
    summary = `Typical settlements for ${yearsNum} ${yearsNum === 1 ? 'year' : 'years'} of service sit around ${typicalRangeText}. First offers are often a starting point, and a solicitor can check if there is room to negotiate.`
  }

  return { typicalRangeText, pillText, headerBg, headerBorder, pillColor, headline, summary }
}

function VerdictHeroCard({
  result,
  offer,
  yearsNum,
}: {
  result: VerdictResult
  offer: number
  yearsNum: number
}) {
  const { typicalRangeText, pillText, headerBg, headerBorder, pillColor, headline, summary } =
    getVerdictCopy(result, offer, yearsNum)

  return (
    <section
      aria-label="Your settlement verdict"
      className="bg-white border border-[#E2DCCE] rounded-xl overflow-hidden shadow-sm"
    >
      <div
        className="p-4 sm:p-6"
        style={{ background: headerBg }}
      >
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <span
            className="inline-flex items-center px-3 py-1 rounded-full text-[12px] font-bold tracking-[0.08em] uppercase bg-white"
            style={{ color: pillColor, border: `1px solid ${headerBorder}` }}
          >
            {pillText}
          </span>
        </div>

        <h1 className="font-serif text-[25px] sm:text-[31px] leading-[1.2] font-bold text-[#0B1F3A] m-0 mb-3.5">
          {headline}
        </h1>

        {/* 3 Concrete Numbers Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4 py-3 border-y border-[#0B1F3A]/10 mb-3">
          {offer > 0 ? (
            <>
              <div>
                <div className="text-[12px] font-mono uppercase tracking-wider text-[#525D70] mb-1">
                  {result.offerIncludesNotice ? 'Your offer' : 'Total package'}
                </div>
                <div className="font-serif text-[23px] sm:text-[27px] font-bold text-[#0B1F3A] leading-tight tabular-nums">
                  {formatCurrency(result.effectiveOffer)}
                </div>
                {!result.offerIncludesNotice && result.pilon > 0 && (
                  <div className="text-[12px] text-[#525D70] mt-0.5 leading-snug tabular-nums">
                    {formatCurrency(offer)} offer + {formatCurrency(result.pilon)} notice
                  </div>
                )}
              </div>

              <div className="border-l border-[#0B1F3A]/10 pl-3.5 sm:pl-4">
                <div className="text-[12px] font-mono uppercase tracking-wider text-[#525D70] mb-1">
                  Calculated minimum
                </div>
                <div className="font-serif text-[23px] sm:text-[27px] font-bold text-[#0B1F3A] leading-tight tabular-nums">
                  {formatCurrency(result.minimum)}
                </div>
              </div>

              {/* Below lg the summary text sits under the intake card, so the range the verdict
                  refers to is shown here, before anyone is asked for an email address. */}
              <div className="lg:hidden order-first col-span-2 sm:col-span-3 pb-2.5 border-b border-[#0B1F3A]/10">
                <div className="text-[12px] font-mono uppercase tracking-wider text-[#525D70] mb-1">
                  Typical range
                </div>
                <div className="font-serif text-[23px] sm:text-[27px] font-bold text-[#0B1F3A] leading-tight tabular-nums">
                  {typicalRangeText}
                </div>
                <div className="text-[12px] text-[#525D70] mt-0.5 leading-snug">
                  Illustrative formula, not actual settlements.
                </div>
              </div>

              <div className="col-span-2 sm:col-span-1 pt-2.5 sm:pt-0 border-t sm:border-t-0 sm:border-l border-[#0B1F3A]/10 sm:pl-4">
                <div className="text-[12px] font-mono uppercase tracking-wider text-[#525D70] mb-1">
                  What you keep (est.)
                </div>
                <div className="font-serif text-[23px] sm:text-[27px] font-bold text-[#C24D29] leading-tight tabular-nums">
                  {formatCurrency(result.estimatedNet)}
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <div className="text-[12px] font-mono uppercase tracking-wider text-[#525D70] mb-1">
                  Calculated minimum
                </div>
                <div className="font-serif text-[23px] sm:text-[27px] font-bold text-[#0B1F3A] leading-tight tabular-nums">
                  {formatCurrency(result.minimum)}
                </div>
              </div>

              <div className="border-l border-[#0B1F3A]/10 pl-3.5 sm:pl-4">
                <div className="text-[12px] font-mono uppercase tracking-wider text-[#525D70] mb-1">
                  Notice pay ({result.noticeWeeksUsed} wk{result.noticeWeeksUsed !== 1 ? 's' : ''})
                </div>
                <div className="font-serif text-[23px] sm:text-[27px] font-bold text-[#0B1F3A] leading-tight tabular-nums">
                  {formatCurrency(result.pilon)}
                </div>
              </div>

              <div className="col-span-2 sm:col-span-1 pt-2.5 sm:pt-0 border-t sm:border-t-0 sm:border-l border-[#0B1F3A]/10 sm:pl-4">
                <div className="text-[12px] font-mono uppercase tracking-wider text-[#525D70] mb-1">
                  Typical range
                </div>
                <div className="font-serif text-[21px] sm:text-[24px] font-bold text-[#0B1F3A] leading-tight tabular-nums">
                  {typicalRangeText}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Desktop: explanatory text stays in the hero. Mobile: it renders below the
            intake card (VerdictDetailsMobile) so the card's first field sits higher. */}
        <div className="hidden lg:block">
          <VerdictDetails result={result} offer={offer} summary={summary} />
        </div>
      </div>
    </section>
  )
}

/* ── 1b. Verdict explanatory text (summary, ACAS note, contextual flags) ── */

function VerdictDetails({
  result,
  offer,
  summary,
}: {
  result: VerdictResult
  offer: number
  summary: string
}) {
  const hasAlerts =
    result.taxableTermination > 0 ||
    result.discriminationAsterisk ||
    (result.collectiveRedundancy && result.protectiveAwardMax > 0)

  return (
    <>
        <p className="text-body text-[#243247] max-w-[65ch] m-0">{summary}</p>

        {offer > 0 && (
          <p className="text-[13.5px] text-[#525D70] leading-[1.5] max-w-[65ch] m-0 mt-2.5">
            ACAS guidance recommends 10 calendar days to consider a written offer, though employers can set shorter deadlines.
          </p>
        )}

        {/* Contextual 1-Line High-Value Flags (only when triggered) */}
        {hasAlerts && (
          <div className="mt-3 pt-3 border-t border-[#0B1F3A]/10 space-y-2 text-[14px] text-[#0B1F3A] leading-[1.5]">
            {result.taxableTermination > 0 && (
              <p className="m-0">
                <strong>Above £30,000 tax-free threshold:</strong> {formatCurrency(result.taxableTermination)} of your termination payment is taxable. Ask a solicitor whether redirecting part into a pension (ITEPA 2003 s.408) can reduce your tax bill before signing.
              </p>
            )}
            {result.discriminationAsterisk && (
              <p className="m-0">
                <strong>Discrimination element:</strong> Established Equality Act 2010 claims are uncapped and include Injury to Feelings awards (Vento bands).
              </p>
            )}
            {result.collectiveRedundancy && result.protectiveAwardMax > 0 && (
              <p className="m-0">
                <strong>Collective redundancy (20+):</strong> Failure to consult can carry a separate Protective Award claim of up to{' '}
                <strong>{formatCurrency(result.protectiveAwardMax)}</strong> (TULRCA 1992 s.189: up to 180 days of pay, or 90 days if dismissals took effect before 6 April 2026).
              </p>
            )}
          </div>
        )}
    </>
  )
}

function VerdictDetailsMobile({
  result,
  offer,
  yearsNum,
}: {
  result: VerdictResult
  offer: number
  yearsNum: number
}) {
  const { summary } = getVerdictCopy(result, offer, yearsNum)
  return (
    <section
      aria-label="What your figures mean"
      className="bg-white border border-[#E2DCCE] rounded-xl p-4 shadow-sm"
    >
      <VerdictDetails result={result} offer={offer} summary={summary} />
    </section>
  )
}

/* ── 2. Detailed Breakdown & Legislation Card ───────────────────── */

function BreakdownCard({
  result,
  offer,
}: {
  result: VerdictResult
  offer: number
}) {
  const [detailsOpen, setDetailsOpen] = useState(false)

  const taxRatePct = Math.round(result.taxRate * 100)
  const srpLabel = result.redundancy > 0 ? 'Statutory redundancy pay' : 'Basic award (unfair dismissal)'
  const srpValue = result.redundancy > 0 ? result.redundancy : result.basicAward

  const totalBar = Math.max(result.effectiveOffer, result.pilon + result.taxFreeAmount + result.taxableTermination) || 1
  const taxFreePct = Math.min(100, Math.max(0, (result.taxFreeAmount / totalBar) * 100))
  const taxablePct = Math.min(100, Math.max(0, (result.taxableTermination / totalBar) * 100))
  const pilonPct = Math.min(100, Math.max(0, (result.pilon / totalBar) * 100))
  const exGratiaAmount = offer > 0 ? Math.max(0, result.effectiveOffer - result.minimum) : 0

  return (
    <section
      aria-label="Your settlement breakdown"
      className="bg-white border border-[#E2DCCE] rounded-xl overflow-hidden shadow-sm"
    >
      <div>
        <div className="px-5 sm:px-6 py-3.5 border-b border-[#EFEAE0] flex items-center justify-between gap-2">
          <h2 className="font-serif text-[20px] font-bold text-[#0B1F3A] m-0">
            How do these numbers break down?
          </h2>
          {offer > 0 && (
            <span className="text-[13px] font-mono text-[#525D70] shrink-0">
              Est. {taxRatePct}% tax band
            </span>
          )}
        </div>

        <div className="divide-y divide-[#EFEAE0] text-[16px]">
          {srpValue > 0 && (
            <div className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3">
              <div>
                <span className="text-[#0B1F3A] block">{srpLabel}</span>
                <span className="text-[14px] text-[#525D70]">Usually tax-free up to £30,000</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[12px] font-semibold px-2.5 py-0.5 rounded-full bg-[#0B1F3A]/8 text-[#0B1F3A]">
                  Tax-free
                </span>
                <span className="font-mono font-semibold text-[#0B1F3A] tabular-nums">{formatCurrency(srpValue)}</span>
              </div>
            </div>
          )}

          <div className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3">
            <div>
              <span className="text-[#0B1F3A] block">
                Notice pay ({result.noticeWeeksUsed} week{result.noticeWeeksUsed !== 1 ? 's' : ''})
              </span>
              <span className="text-[14px] text-[#525D70]">
                {result.offerIncludesNotice ? 'Included in offer · taxed like normal wages' : 'Paid on top of offer · taxed like normal wages'}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[12px] font-semibold px-2.5 py-0.5 rounded-full bg-[#A8341F]/10 text-[#A8341F]">
                Taxable
              </span>
              <span className="font-mono font-semibold text-[#0B1F3A] tabular-nums">{formatCurrency(result.pilon)}</span>
            </div>
          </div>

          <div className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3 bg-[#FAF8F5]">
            <div>
              <span className="font-semibold text-[#0B1F3A] block">Your calculated minimum</span>
              <span className="text-[14px] text-[#525D70]">Notice pay plus statutory redundancy before any extra compensation</span>
            </div>
            <span className="font-mono font-bold text-[#0B1F3A] shrink-0 tabular-nums">{formatCurrency(result.minimum)}</span>
          </div>

          {offer > 0 && exGratiaAmount > 0 && (
            <div className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3">
              <div>
                <span className="text-[#0B1F3A] block">Extra compensation (ex-gratia)</span>
                <span className="text-[14px] text-[#525D70]">
                  {result.taxableTermination > 0
                    ? 'First £30,000 tax-free; excess taxed'
                    : 'Usually tax-free within the £30,000 limit'}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`text-[12px] font-semibold px-2.5 py-0.5 rounded-full ${
                    result.taxableTermination > 0
                      ? 'bg-[#9A6B16]/12 text-[#9A6B16]'
                      : 'bg-[#0B1F3A]/8 text-[#0B1F3A]'
                  }`}
                >
                  {result.taxableTermination > 0 ? 'Partly taxable' : 'Tax-free'}
                </span>
                <span className="font-mono font-semibold text-[#0B1F3A] tabular-nums">{formatCurrency(exGratiaAmount)}</span>
              </div>
            </div>
          )}

          {offer > 0 && (
            <>
              <div className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3 bg-[#FAF8F5]">
                <div>
                  <span className="font-semibold text-[#0B1F3A] block">
                    {result.offerIncludesNotice ? 'Total offer evaluated' : 'Total package (offer + notice)'}
                  </span>
                </div>
                <span className="font-mono font-bold text-[#0B1F3A] shrink-0 tabular-nums">{formatCurrency(result.effectiveOffer)}</span>
              </div>

              <div className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3">
                <span className="text-[#525D70]">Estimated income tax on taxable parts ({taxRatePct}%)</span>
                <span className="font-mono font-semibold text-[#A8341F] shrink-0 tabular-nums">-{formatCurrency(result.estimatedTax)}</span>
              </div>

              <div className="px-5 sm:px-6 py-4 flex items-center justify-between gap-3 bg-[#F7F4EE]">
                <div>
                  <span className="font-bold text-[#0B1F3A] block">What you actually keep (estimated)</span>
                  <span className="text-[14px] text-[#525D70]">Estimated take-home cash after income tax</span>
                </div>
                <span className="font-serif text-[24px] font-bold text-[#0B1F3A] shrink-0 tabular-nums">{formatCurrency(result.estimatedNet)}</span>
              </div>
            </>
          )}
        </div>

        {/* Compact Visual Tax Split Bar */}
        {offer > 0 && (
          <div className="px-5 sm:px-6 py-4 border-t border-[#EFEAE0]">
            <div className="flex w-full h-3 rounded-full overflow-hidden bg-[#EFEAE0] mb-2.5">
              {taxFreePct > 0 && (
                <div
                  style={{ width: `${taxFreePct}%` }}
                  className="bg-[#0B1F3A]"
                  title={`Tax-free termination payment: ${formatCurrency(result.taxFreeAmount)}`}
                />
              )}
              {taxablePct > 0 && (
                <div
                  style={{ width: `${taxablePct}%` }}
                  className="bg-[#E0CB94]"
                  title={`Amount over £30,000 (taxed): ${formatCurrency(result.taxableTermination)}`}
                />
              )}
              {pilonPct > 0 && (
                <div
                  style={{ width: `${pilonPct}%` }}
                  className="bg-[#D9603B]"
                  title={`Notice pay: ${formatCurrency(result.pilon)}`}
                />
              )}
            </div>

            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[14px] text-[#525D70] tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#0B1F3A] inline-block" aria-hidden="true" />
                Tax-free: <strong className="text-[#0B1F3A]">{formatCurrency(result.taxFreeAmount)}</strong> ({Math.round(taxFreePct)}%)
              </span>
              {result.taxableTermination > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#E0CB94] inline-block" aria-hidden="true" />
                  Over £30k (taxed): <strong className="text-[#0B1F3A]">{formatCurrency(result.taxableTermination)}</strong> ({Math.round(taxablePct)}%)
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#D9603B] inline-block" aria-hidden="true" />
                Notice pay (taxed): <strong className="text-[#0B1F3A]">{formatCurrency(result.pilon)}</strong> ({Math.round(pilonPct)}%)
              </span>
            </div>
          </div>
        )}

        {/* Collapsible Method & Legislation Drawer */}
        <div className="border-t border-[#EFEAE0] no-print">
          <button
            type="button"
            aria-expanded={detailsOpen}
            onClick={() => setDetailsOpen((o) => !o)}
            className="w-full min-h-[48px] px-5 sm:px-6 py-3.5 text-left flex items-center justify-between text-[14px] font-medium text-[#525D70] hover:text-[#0B1F3A] bg-[#FAF8F5] border-0 cursor-pointer"
          >
            <span>How are these figures calculated and taxed?</span>
            <span aria-hidden="true" style={{ transform: detailsOpen ? 'rotate(180deg)' : 'none', transition: 'transform 180ms' }}>▾</span>
          </button>

          {detailsOpen && (
            <div className="px-5 sm:px-6 py-4 bg-[#FAF8F5] border-t border-[#EFEAE0] text-[14px] text-[#525D70] leading-[1.65] space-y-2.5">
              <p className="m-0">
                <strong>Method:</strong> The calculated minimum combines notice pay (your contractual notice or the statutory minimum, whichever is longer) and statutory redundancy pay, subject to eligibility. In Great Britain these come from ERA 1996 ss.86, 141, and 162. In Northern Ireland the Employment Rights (Northern Ireland) Order 1996 applies. Typical ranges add an illustrative negotiation allowance based on UK settlement practice. Actual outcomes depend on your contract and facts.
              </p>
              <p className="m-0">
                <strong>Legal sign-off:</strong> Under{' '}
                <a href="https://www.legislation.gov.uk/ukpga/1996/18/section/203" target="_blank" rel="noopener noreferrer" className="underline text-[#0B1F3A]">
                  ERA 1996 s.203(3)
                </a>
                , a settlement agreement is only legally binding once you have had advice from a relevant independent adviser, such as a solicitor.
              </p>
              <p className="m-0">
                <strong>Tax treatment:</strong> The first £30,000 of genuine termination payments is exempt under{' '}
                <a href="https://www.legislation.gov.uk/ukpga/2003/1/section/403" target="_blank" rel="noopener noreferrer" className="underline text-[#0B1F3A]">
                  ITEPA 2003 s.403
                </a>
                . Notice pay (PILON) within the PENP rules is taxable under{' '}
                <a href="https://www.legislation.gov.uk/ukpga/2003/1/section/402D" target="_blank" rel="noopener noreferrer" className="underline text-[#0B1F3A]">
                  ITEPA 2003 s.402D
                </a>
                . Accrued untaken holiday pay is paid separately under Working Time Regulations 1998 reg. 14.
                {result.isScottishNote ? ' Scottish taxpayers have different income tax bands.' : ''}
              </p>
              <p className="m-0">
                <strong>2026/27 statutory caps:</strong>{' '}
                <a href="https://www.legislation.gov.uk/ukpga/1996/18/sections/162-163" target="_blank" rel="noopener noreferrer" className="underline text-[#0B1F3A]">
                  ERA 1996 ss.162-163
                </a>{' '}
                (redundancy),{' '}
                <a href="https://www.legislation.gov.uk/ukpga/1996/18/section/86" target="_blank" rel="noopener noreferrer" className="underline text-[#0B1F3A]">
                  s.86
                </a>{' '}
                (notice),{' '}
                <a href="https://www.legislation.gov.uk/ukpga/1996/18/section/227" target="_blank" rel="noopener noreferrer" className="underline text-[#0B1F3A]">
                  s.227
                </a>{' '}
                (£{WEEKLY_CAP_GB} GB / £{WEEKLY_CAP_NI} NI weekly cap).
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="hidden print:block px-5 sm:px-6 py-3 border-t border-[#EFEAE0] text-[12px] text-[#525D70]">
        Calculated via SettlementCheck.co.uk · April 2026 UK statutory rates
      </div>
    </section>
  )
}

/* ── Compact 3-Step "What Happens Next" Strip ───────────────────── */

function WhatHappensNextStrip({ hasOffer }: { hasOffer: boolean }) {
  const steps = [
    {
      num: '1',
      title: '1 solicitor match',
      desc: 'SRA-regulated firms see your figures, not your name. One SRA-regulated solicitor takes it on.',
    },
    {
      num: '2',
      title: 'Plain-English check',
      desc: 'They check your pay, tax-free split, reference, and job restrictions.',
    },
    {
      num: '3',
      title: hasOffer ? 'Sign off or negotiate' : 'Prepare before terms arrive',
      desc: hasOffer
        ? 'You decide whether to sign, after advice on the terms.'
        : 'Know your baseline and options before you respond.',
    },
  ]

  return (
    <section
      aria-label="What happens next"
      className="bg-white border border-[#E2DCCE] rounded-xl p-5 shadow-sm no-print"
    >
      <h2 className="font-serif text-[20px] font-bold text-[#0B1F3A] m-0 mb-3.5">
        What happens next
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {steps.map((s) => (
          <div key={s.num} className="flex items-start gap-2.5 sm:block">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#0B1F3A] text-white text-[13px] font-mono font-bold shrink-0 sm:mb-2">
              {s.num}
            </span>
            <div>
              <div className="text-[16px] font-bold text-[#0B1F3A] mb-1">{s.title}</div>
              <p className="text-[14px] text-[#525D70] leading-[1.55] m-0">{s.desc}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

/* ── Smart Mobile Sticky Bar (Hides when any primary CTA is visible) ── */

function SmartMobileStickyBar({
  onScrollToIntake,
  ctaLabel,
}: {
  onScrollToIntake: () => void
  ctaLabel: string
}) {
  const [show, setShow] = useState(false)
  const [overFooter, setOverFooter] = useState(false)
  const [keyboardOpen, setKeyboardOpen] = useState(false)
  const [consentResolved, setConsentResolved] = useState(false)

  useEffect(() => {
    setConsentResolved(Boolean(readConsentCookie()))
    const onConsentChange = () => {
      setConsentResolved(Boolean(readConsentCookie()))
    }
    window.addEventListener(CONSENT_CHANGED_EVENT, onConsentChange)
    return () => window.removeEventListener(CONSENT_CHANGED_EVENT, onConsentChange)
  }, [])

  useEffect(() => {
    const intakeSectionEl =
      document.getElementById('solicitor-intake-section') ??
      document.getElementById('solicitor-intake-card')
    if (!intakeSectionEl || typeof IntersectionObserver === 'undefined') return

    let intakeCardVisible = false
    let intakeAboveViewport = false

    const updateVisibility = () => {
      setShow(!intakeCardVisible && (intakeAboveViewport || window.scrollY > 220))
    }

    const intakeObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (!entry) return
        intakeCardVisible = entry.isIntersecting
        intakeAboveViewport = !entry.isIntersecting && entry.boundingClientRect.top < 56
        updateVisibility()
      },
      { rootMargin: '-56px 0px 0px 0px', threshold: 0.05 }
    )
    intakeObserver.observe(intakeSectionEl)

    const footerEl = document.querySelector('footer')
    let footerObserver: IntersectionObserver | null = null
    if (footerEl) {
      footerObserver = new IntersectionObserver(
        (entries) => {
          setOverFooter(!!entries[0]?.isIntersecting)
        },
        { threshold: 0.05 }
      )
      footerObserver.observe(footerEl)
    }

    const vv = window.visualViewport
    const onVpResize = () => {
      if (!vv) return
      setKeyboardOpen(window.innerHeight - vv.height > 150)
    }
    vv?.addEventListener('resize', onVpResize)
    window.addEventListener('scroll', updateVisibility, { passive: true })

    return () => {
      intakeObserver.disconnect()
      footerObserver?.disconnect()
      vv?.removeEventListener('resize', onVpResize)
      window.removeEventListener('scroll', updateVisibility)
    }
  }, [])

  const visible = consentResolved && show && !keyboardOpen

  return (
    <div
      role="region"
      aria-label="Request solicitor review"
      aria-hidden={!visible}
      className={`lg:hidden fixed inset-x-0 bottom-0 z-40 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition-[transform,opacity] duration-[200ms] ease-[cubic-bezier(0.23,1,0.32,1)] no-print ${
        visible
          ? 'translate-y-0 opacity-100 pointer-events-auto'
          : 'translate-y-full opacity-0 pointer-events-none'
      } ${
        overFooter
          ? 'bg-white border-t-2 border-[#D9603B] shadow-[0_-8px_24px_rgba(0,0,0,0.28)]'
          : 'bg-[#F7F4EE] border-t border-[#E2DCCE] shadow-[0_-4px_20px_rgba(11,31,58,0.12)]'
      }`}
    >
      <div className="flex items-center justify-between gap-2.5 max-w-lg mx-auto">
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-bold text-[#0B1F3A] leading-snug m-0 truncate">
            Private Solicitor Review
          </p>
          <p className="text-[12px] text-[#525D70] leading-tight m-0 mt-0.5 truncate">
            100% private · Capped employer fee contribution
          </p>
        </div>
        <button
          type="button"
          tabIndex={visible ? 0 : -1}
          onClick={onScrollToIntake}
          className="inline-flex items-center justify-center min-h-[44px] px-4 py-2.5 text-[14px] font-bold text-white bg-[#C24D29] hover:bg-[#A83E1E] rounded-lg border-0 cursor-pointer flex-shrink-0 whitespace-nowrap shadow-sm transition-[background-color,transform] duration-[150ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97]"
        >
          {ctaLabel}
        </button>
      </div>
    </div>
  )
}

/* ── Main Results Page ──────────────────────────────────────────── */

function ResultsContent() {
  const searchParams = useSearchParams()
  const router = useRouter()

  const [inputs, setInputs] = useState<EditableInputs>({
    salary: searchParams.get('salary') ?? '0',
    yearsNum: searchParams.get('yearsNum') ?? searchParams.get('years') ?? '0',
    monthsNum: searchParams.get('monthsNum') ?? searchParams.get('months') ?? '0',
    age: searchParams.get('age') ?? '0',
    offer: searchParams.get('offer') ?? '0',
    offerIncludesNotice: searchParams.get('offerIncludesNotice') ?? 'true',
    reason: searchParams.get('reason') ?? '',
    discrimination: searchParams.get('discrimination') ?? 'no',
    contractualNotice: searchParams.get('contractualNotice') ?? '0',
  })

  const [jurisdiction, setJurisdiction] = useState<'GB' | 'NI'>(() =>
    searchParams.get('jurisdiction') === 'NI' ? 'NI' : 'GB'
  )

  function syncResultsUrl(nextInputs: EditableInputs, nextJurisdiction: 'GB' | 'NI') {
    const qs = new URLSearchParams({
      salary: nextInputs.salary,
      yearsNum: nextInputs.yearsNum,
      monthsNum: nextInputs.monthsNum,
      age: nextInputs.age,
      offer: nextInputs.offer,
      offerIncludesNotice: nextInputs.offerIncludesNotice,
      reason: nextInputs.reason,
      discrimination: nextInputs.discrimination,
      contractualNotice: nextInputs.contractualNotice,
      jurisdiction: nextJurisdiction,
    })
    for (const key of ['email', 'canary', 'sourceGuide', 'variant'] as const) {
      const val = searchParams.get(key)
      if (val) qs.set(key, val)
    }
    router.replace(`/results/?${qs.toString()}`, { scroll: false })
  }

  function handleUpdateInputs(nextInputs: EditableInputs) {
    setInputs(nextInputs)
    syncResultsUrl(nextInputs, jurisdiction)
  }

  function handleJurisdictionChange(nextJurisdiction: 'GB' | 'NI') {
    setJurisdiction(nextJurisdiction)
    syncResultsUrl(inputs, nextJurisdiction)
  }
  const initialEmail = searchParams.get('email') ?? ''
  const focusIntake = searchParams.get('focus') === 'intake'

  const [revisitCreds, setRevisitCreds] = useState<{ lid: string; ltok: string } | null>(null)
  const [revisitState, setRevisitState] = useState<{
    firstName: string
    saved: { salary: number; offer: number; yearsNum: number; monthsNum: number; verdict: string; calcInputs?: LeadCalcInputs | null }
  } | null>(null)
  const [revisitUpdating, setRevisitUpdating] = useState(false)
  const [revisitUpdated, setRevisitUpdated] = useState(false)
  const [revisitError, setRevisitError] = useState<string | null>(null)

  useEffect(() => {
    const lid = searchParams.get('lid')
    const ltok = searchParams.get('ltok')
    if (!lid || !ltok) return

    setRevisitCreds({ lid, ltok })

    // Strip signed token from URL bar immediately to prevent history/Referer leakage
    try {
      const cleanUrl = new URL(window.location.href)
      cleanUrl.searchParams.delete('lid')
      cleanUrl.searchParams.delete('ltok')
      window.history.replaceState({}, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash)
    } catch {}

    let cancelled = false
    fetch(`/api/lead/update-calculation/?lid=${encodeURIComponent(lid)}&ltok=${encodeURIComponent(ltok)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.valid && data?.saved) {
          setRevisitState({
            firstName: data.firstName || '',
            saved: data.saved,
          })
        }
      })
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [searchParams])

  const salary = parseFloat(inputs.salary)
  const yearsNum = parseFloat(inputs.yearsNum)
  const monthsNum = parseFloat(inputs.monthsNum)
  const totalMonths = yearsNum * 12 + monthsNum
  const age = parseInt(inputs.age, 10)
  const offer = parseFloat(inputs.offer)
  const offerIncludesNotice = inputs.offerIncludesNotice !== 'false'
  const reason = inputs.reason
  const discrimination = inputs.discrimination
  const contractualNotice = isNaN(parseInt(inputs.contractualNotice, 10)) ? 0 : parseInt(inputs.contractualNotice, 10)

  const valid = salary > 0 && age > 0 && offer >= 0 && reason !== ''
  const result: VerdictResult | null = valid
    ? getVerdict(salary, totalMonths, age, offer, reason, discrimination, contractualNotice, jurisdiction, offerIncludesNotice)
    : null

  const resultsTrackedRef = React.useRef(false)
  useEffect(() => {
    if (result && !resultsTrackedRef.current) {
      resultsTrackedRef.current = true
      trackClientEvent('results_viewed', {
        verdict: result.verdict,
        has_offer: offer > 0,
      })
    }
  }, [result, offer])

  useEffect(() => {
    if (!result) return
    if (focusIntake || window.location.hash === '#solicitor-intake-card') {
      const el = document.getElementById('solicitor-intake-card')
      if (el) {
        setTimeout(() => {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' })
          getVisibleIntakeInput()?.focus({ preventScroll: true })
        }, 120)
      }
    }
  }, [result, focusIntake])

  const saveParams = {
    salary,
    yearsNum,
    monthsNum,
    age,
    offer,
    offerIncludesNotice: String(offerIncludesNotice),
    reason,
    discrimination,
    contractualNotice,
    jurisdiction,
  }

  const hasRecalcChanges = Boolean(
    revisitState &&
      result &&
      (salary !== revisitState.saved.salary ||
        offer !== revisitState.saved.offer ||
        Math.floor(yearsNum) !== revisitState.saved.yearsNum ||
        Math.floor(monthsNum) !== revisitState.saved.monthsNum ||
        result.verdict !== revisitState.saved.verdict ||
        calcInputsChanged(revisitState.saved.calcInputs ?? null, parseCalcInputs(saveParams)))
  )

  async function handleConfirmRecalcUpdate() {
    if (!revisitCreds || !result || !hasRecalcChanges) return
    setRevisitUpdating(true)
    setRevisitError(null)
    setRevisitUpdated(false)
    try {
      const res = await fetch('/api/lead/update-calculation/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lid: revisitCreds.lid,
          ltok: revisitCreds.ltok,
          salary,
          offer,
          yearsNum: Math.floor(yearsNum),
          monthsNum: Math.floor(monthsNum),
          verdict: result.verdict,
          reason,
          discrimination,
          calcInputs: saveParams,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Could not update your figures right now.')
      }
      setRevisitState((prev) =>
        prev ? { ...prev, saved: data.updated } : prev
      )
      setRevisitUpdated(true)
    } catch (err: unknown) {
      setRevisitError(
        err instanceof Error ? err.message : 'Could not update your figures right now.'
      )
    } finally {
      setRevisitUpdating(false)
    }
  }

  function handleScrollToIntake() {
    if (!result) return
    trackSolicitorMatchClick('results_mobile_sticky_cta', { verdict: result.verdict, offer, salary })
    const el = document.getElementById('solicitor-intake-card') || document.getElementById('solicitor-intake-section')
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      requestAnimationFrame(() => {
        setTimeout(() => {
          getVisibleIntakeInput()?.focus({ preventScroll: true })
        }, 450)
      })
    }
  }

  return (
    <>
      <Nav />
      <style
        dangerouslySetInnerHTML={{
          __html: `
        @media print {
          @page { size: A4 portrait; margin: 14mm; }
          nav, footer, .no-print { display: none !important; }
          body, main { background: #ffffff !important; padding: 0 !important; margin: 0 !important; }
        }
      `,
        }}
      />

      <main id="main-content" className="bg-paper-2 min-h-screen pb-20">
        <div className="sc-container pt-4 md:pt-8" style={{ maxWidth: 1120 }}>
          <div className="no-print">
            <InputsSummaryPanel
              inputs={inputs}
              jurisdiction={jurisdiction}
              onJurisdictionChange={handleJurisdictionChange}
              onUpdate={handleUpdateInputs}
            />
          </div>

          {!valid && (
            <div className="bg-[#FEFBF0] border border-[#E0CB94] rounded-xl p-6 mb-6">
              <p className="text-[#9A6B16] font-semibold m-0">
                Missing calculation details. Please complete the calculator to view your estimate.
              </p>
              <Link href="/calculator/" className="mt-3 inline-block text-[14px] font-semibold text-[#0B1F3A] underline underline-offset-4">
                Calculate my estimate →
              </Link>
            </div>
          )}

          {result && (
            /* Single-DOM CSS Grid:
               - Mobile: Verdict Hero -> Solicitor Intake -> Breakdown -> What Happens Next -> Compliance Footer
               - Desktop (lg): Left 7 cols (Verdict Hero, Breakdown, What Happens Next, Compliance Footer) | Right 5 cols Sticky (Solicitor Intake) */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">
              {/* 1. Verdict Hero Summary (Top-Left on Desktop, 1st on Mobile) */}
              <div className="lg:col-span-7 lg:col-start-1">
                <VerdictHeroCard
                  result={result}
                  offer={offer}
                  yearsNum={Math.floor(yearsNum)}
                />
              </div>

              {/* 2. Primary Solicitor Intake (Sticky Top-Right on Desktop, 2nd on Mobile directly below Verdict Hero) */}
              <div
                id="solicitor-intake-section"
                className="lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:row-span-4 lg:sticky lg:top-[96px] lg:max-h-[calc(100vh-112px)] lg:overflow-y-auto scroll-mt-[72px] lg:scroll-mt-[104px] no-print"
              >
                {revisitState ? (
                  <div
                    id="solicitor-intake-card"
                    className="bg-white border border-[#E2DCCE] rounded-xl overflow-hidden shadow-md scroll-mt-[72px] lg:scroll-mt-[104px]"
                  >
                    <div className="h-1.5 bg-[#0B1F3A]" />
                    <div className="p-5 sm:p-6">
                      <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-[#C24D29] mb-1.5">
                        Enquiry Active &bull; Private
                      </span>
                      <h2 className="font-serif text-[22px] sm:text-[24px] font-bold text-[#0B1F3A] m-0 mb-2 leading-[1.22]">
                        {revisitState.firstName
                          ? `Welcome back, ${revisitState.firstName}`
                          : 'Welcome back'}
                      </h2>
                      <p className="text-[14px] text-[#525D70] leading-[1.55] m-0 mb-4">
                        Your details are already with an independent SRA-regulated employment solicitor.
                      </p>

                      {revisitUpdated && !hasRecalcChanges && (
                        <div className="p-3.5 rounded-xl bg-[#F7F4EE] border border-[#E2DCCE] text-[14px] text-[#0B1F3A] mb-3">
                          <strong>Updated figures sent.</strong> Your solicitor has the latest numbers, and a confirmation email is on its way to you.
                        </div>
                      )}

                      {hasRecalcChanges ? (
                        <div className="space-y-3">
                          <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#E2DCCE] text-[13px] text-[#0B1F3A] space-y-1.5 tabular-nums">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-[#C24D29]">
                              Confirm Updated Figures
                            </div>
                            {salary !== revisitState.saved.salary && (
                              <div className="flex justify-between">
                                <span className="text-[#525D70]">Annual salary</span>
                                <span className="font-semibold">
                                  £{Math.round(revisitState.saved.salary).toLocaleString('en-GB')} &rarr; £{Math.round(salary).toLocaleString('en-GB')}
                                </span>
                              </div>
                            )}
                            {offer !== revisitState.saved.offer && (
                              <div className="flex justify-between">
                                <span className="text-[#525D70]">Offer amount</span>
                                <span className="font-semibold">
                                  £{Math.round(revisitState.saved.offer).toLocaleString('en-GB')} &rarr; £{Math.round(offer).toLocaleString('en-GB')}
                                </span>
                              </div>
                            )}
                            {(Math.floor(yearsNum) !== revisitState.saved.yearsNum ||
                              Math.floor(monthsNum) !== revisitState.saved.monthsNum) && (
                              <div className="flex justify-between">
                                <span className="text-[#525D70]">Service length</span>
                                <span className="font-semibold">
                                  {revisitState.saved.yearsNum}y {revisitState.saved.monthsNum}m &rarr; {Math.floor(yearsNum)}y {Math.floor(monthsNum)}m
                                </span>
                              </div>
                            )}
                          </div>

                          {revisitError && (
                            <div role="alert" className="p-3 bg-[#FBF0EE] border border-[#D9A99E] rounded-xl text-[13px] font-medium text-[#A8341F]">
                              {revisitError}
                            </div>
                          )}

                          <button
                            type="button"
                            disabled={revisitUpdating}
                            onClick={handleConfirmRecalcUpdate}
                            className={`w-full min-h-[48px] py-3 px-4 rounded-xl text-white font-bold text-[15px] cursor-pointer border-0 transition ${
                              revisitUpdating
                                ? 'bg-[#E2DCCE] text-[#525D70] cursor-not-allowed'
                                : 'bg-[#C24D29] hover:bg-[#A83E1E] shadow-[0_4px_16px_rgba(194,77,41,0.28)]'
                            }`}
                          >
                            {revisitUpdating
                              ? 'Sending updated figures'
                              : 'Confirm & send updated figures →'}
                          </button>
                        </div>
                      ) : (
                        <p className="text-[13px] text-[#525D70] leading-[1.5] m-0">
                          Edit any figure on the left if your employer updates your offer or salary, then confirm here to send the revised numbers to your solicitor.
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <InlineSolicitorIntakeCard
                    verdict={result.verdict}
                    offer={offer}
                    salary={salary}
                    years={yearsNum}
                    months={monthsNum}
                    disputeReason={reason}
                    disputeReasonLabel={REASON_LABELS[reason] ?? ''}
                    sourceUrl="/results/"
                    initialEmail={initialEmail}
                    hideEmailCapture={focusIntake && !!initialEmail}
                    isCanary={searchParams.get('canary') === '1'}
                    saveParams={saveParams}
                    resultSummary={{
                      minimum: result.minimum,
                      effectiveOffer: result.effectiveOffer,
                      typicalLow: result.typicalLow,
                      typicalHigh: result.typicalHigh,
                      typicalHighUncapped: result.typicalHighUncapped,
                      estimatedNet: result.estimatedNet,
                    }}
                  />
                )}
              </div>

              {/* 2b. Mobile only: verdict explanation sits below the intake card so the
                  card's first field is reached sooner (desktop keeps it in the hero). */}
              <div className="lg:hidden">
                <VerdictDetailsMobile
                  result={result}
                  offer={offer}
                  yearsNum={Math.floor(yearsNum)}
                />
              </div>

              {/* 3. Detailed Breakdown & Legislation (Left on Desktop, 3rd on Mobile) */}
              <div className="lg:col-span-7 lg:col-start-1">
                <BreakdownCard result={result} offer={offer} />
              </div>

              {/* 4. What Happens Next (Left on Desktop, 4th on Mobile) */}
              <div className="lg:col-span-7 lg:col-start-1">
                <WhatHappensNextStrip hasOffer={offer > 0} />
              </div>

              {/* 5. Quiet Compliance Disclosure */}
              <div className="lg:col-span-7 lg:col-start-1 pt-1 text-[13px] text-muted leading-[1.55] no-print">
                <p className="m-0 max-w-[54ch]">
                  Estimates use 2026/27 UK statutory rates (£{WEEKLY_CAP_GB} GB / £{WEEKLY_CAP_NI} NI weekly cap) as a general guide, not legal or tax advice. Standard capped employer contributions (£350 to £500+ plus VAT) apply on completion; extra or abortive work depends on your solicitor&apos;s terms.
                </p>
              </div>
            </div>
          )}
        </div>
      </main>

      {result && (
        <SmartMobileStickyBar
          onScrollToIntake={handleScrollToIntake}
          ctaLabel={
            offer <= 0
              ? 'Check my position →'
              : result.verdict === 'BELOW_MINIMUM'
              ? 'Check this gap →'
              : result.verdict === 'BELOW_TYPICAL'
              ? 'Check my options →'
              : 'Check & sign off →'
          }
        />
      )}
      <Footer />
    </>
  )
}

export default function ResultsClient() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-paper-2 flex items-center justify-center">
          <p className="text-[#525D70] text-[15px]">Calculating your estimate</p>
        </div>
      }
    >
      <ResultsContent />
    </Suspense>
  )
}
