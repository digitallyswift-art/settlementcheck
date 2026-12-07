'use client'

import { Suspense, useMemo } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import SteppedCalculator, { CalcPayload, InitialCalcValues } from '@/components/SteppedCalculator'
import { hasAnalyticsConsent } from '@/lib/consent'

const REASON_ALLOWLIST: Record<string, string> = {
  redundancy: 'redundancy_individual',
  redundancy_individual: 'redundancy_individual',
  redundancy_collective: 'redundancy_collective',
  performance: 'performance',
  dismissal: 'performance',
  unfair_dismissal: 'performance',
  disciplinary_pip: 'performance',
  ill_health: 'performance',
  constructive: 'constructive',
  constructive_dismissal: 'constructive',
  mutual: 'mutual',
  executive_severance: 'mutual',
  protected_conversation: 'mutual',
  nhs_settlement: 'mutual',
  unsure: 'unsure',
  other: 'unsure',
}

function CalculatorInner() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const initialValues: InitialCalcValues = useMemo(() => {
    const rawReason = searchParams.get('reason') || searchParams.get('dispute') || ''
    const rawDiscrimination = searchParams.get('discrimination')
    const discrimination = rawDiscrimination
      ? rawDiscrimination
      : rawReason === 'discrimination' || rawReason === 'maternity' || rawReason === 'whistleblowing'
        ? 'yes'
        : ''

    return {
      salary:            searchParams.get('salary') || '',
      yearsNum:          searchParams.get('yearsNum') || searchParams.get('years') || searchParams.get('tenure') || '',
      monthsNum:         searchParams.get('monthsNum') || searchParams.get('months') || '',
      age:               searchParams.get('age') || '',
      offer:             searchParams.get('offer') || '',
      offerIncludesNotice: searchParams.get('offerIncludesNotice') ?? undefined,
      reason:            REASON_ALLOWLIST[rawReason] || '',
      discrimination,
      contractualNotice: searchParams.get('contractualNotice') || searchParams.get('notice') || '',
      jurisdiction: (searchParams.get('jurisdiction') === 'NI' ? 'NI' : 'GB') as 'GB' | 'NI',
    }
  }, [searchParams])

  function handleCalculate(payload: CalcPayload) {
    if (hasAnalyticsConsent()) {
      fetch('/api/telemetry/experiment-event/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          experiment_id: 'calc_ux_v2',
          variant: 'sequential',
          event_type: 'completed',
          stage_number: 7,
        }),
      }).catch(() => {})
    }

    const p = new URLSearchParams({
      salary:            payload.inputs.salary,
      yearsNum:          payload.inputs.yearsNum,
      monthsNum:         payload.inputs.monthsNum,
      age:               payload.inputs.age,
      offer:             payload.inputs.offer,
      offerIncludesNotice: payload.inputs.offerIncludesNotice || 'true',
      reason:            payload.inputs.reason,
      discrimination:    payload.inputs.discrimination,
      contractualNotice: payload.inputs.contractualNotice,
      jurisdiction:      payload.inputs.jurisdiction || searchParams.get('jurisdiction') || 'GB',
      variant:           'sequential',
    })
    const sourceGuide = searchParams.get('sourceGuide')
    if (sourceGuide) {
      p.set('sourceGuide', sourceGuide)
    }
    if (searchParams.get('canary') === '1') {
      p.set('canary', '1')
      try { sessionStorage.setItem('sc_canary_mode', '1') } catch {}
    }
    router.push(`/results/?${p.toString()}`)
  }

  return <SteppedCalculator onCalculate={handleCalculate} initialValues={initialValues} />
}

export default function CalculatorClient() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-paper-2 flex items-center justify-center">
          <p className="text-[#5B6577] text-[15px]">Loading calculator</p>
        </div>
      }
    >
      <CalculatorInner />
    </Suspense>
  )
}
