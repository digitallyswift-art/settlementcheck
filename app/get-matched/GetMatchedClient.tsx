'use client'

import { useSearchParams, useRouter } from 'next/navigation'
import InlineSolicitorIntakeCard from '@/components/InlineSolicitorIntakeCard'

const SANS = "var(--font-sans, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif)"
const SERIF = "var(--font-serif, Georgia, 'Times New Roman', serif)"

const REASON_LABELS: Record<string, string> = {
  redundancy: 'Redundancy',
  redundancy_individual: 'Redundancy',
  redundancy_collective: 'Collective redundancy',
  dismissal: 'Dismissal / performance',
  performance: 'Performance / capability',
  pip: 'PIP exit',
  constructive: 'Constructive dismissal',
  discrimination: 'Discrimination / grievance',
  executive: 'Executive exit',
  mutual: 'Mutual agreement',
  resignation: 'Resignation',
  unsure: 'Settlement offer review',
}

export default function GetMatchedClient() {
  const router = useRouter()
  const params = useSearchParams()

  const verdict = params.get('verdict') ?? ''
  const offer = params.get('offer') ?? ''
  const salary = params.get('salary') ?? ''
  const monthsParam = parseFloat(params.get('months') ?? '')
  const tenureParam = parseFloat(params.get('tenure') ?? params.get('years') ?? '')
  const years = !Number.isNaN(tenureParam)
    ? String(tenureParam)
    : !Number.isNaN(monthsParam) && monthsParam > 0
      ? String(Math.round((monthsParam / 12) * 10) / 10)
      : ''
  const disputeReason = params.get('reason') ?? 'redundancy'
  const disputeReasonLabel = REASON_LABELS[disputeReason] ?? ''
  const initialEmail = params.get('email') ?? ''
  const discrimination = params.get('discrimination') ?? (disputeReason === 'discrimination' ? 'yes' : 'no')

  return (
    <div
      style={{
        background: '#F7F4EE',
        minHeight: '100dvh',
        fontFamily: SANS,
        WebkitFontSmoothing: 'antialiased',
        overflowX: 'hidden',
      }}
    >
      {/* Fixed Minimal Header */}
      <header
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          height: 64,
          background: 'rgba(247,244,238,0.92)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          borderBottom: '1px solid #E2DCCE',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 24px',
          zIndex: 40,
        }}
      >
        <button
          type="button"
          onClick={() => router.push('/')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            padding: 0,
          }}
          aria-label="SettlementCheck home"
        >
          <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
            <rect x="1" y="1" width="20" height="20" rx="4" stroke="#D9603B" strokeWidth="1.5" />
            <path d="M6 11.5L9.5 15L16 7.5" stroke="#D9603B" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span style={{ fontFamily: SERIF, fontSize: 20, letterSpacing: '-0.01em', lineHeight: 1 }}>
            <span style={{ color: '#D9603B' }}>Settlement</span>
            <span style={{ color: '#0B1F3A' }}>Check</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => router.back()}
          style={{
            background: 'none',
            border: 'none',
            color: '#5B6577',
            fontSize: 13,
            fontFamily: SANS,
            cursor: 'pointer',
            padding: '6px 10px',
            borderRadius: 6,
          }}
        >
          ← Back
        </button>
      </header>

      {/* Centered Unified 2-Step Solicitor Intake */}
      <main
        style={{
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '92px 20px 48px',
        }}
      >
        <div style={{ width: '100%', maxWidth: 520 }}>
          <InlineSolicitorIntakeCard
            verdict={verdict}
            offer={offer}
            salary={salary}
            years={years}
            disputeReason={disputeReason}
            disputeReasonLabel={disputeReasonLabel}
            sourceUrl="/get-matched/"
            initialEmail={initialEmail}
            saveParams={{
              salary,
              yearsNum: years,
              offer,
              reason: disputeReason,
              discrimination,
            }}
          />
        </div>
      </main>
    </div>
  )
}
