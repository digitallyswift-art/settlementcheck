'use client'

import Link from 'next/link'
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
  const rawYears = params.get('yearsNum') ?? params.get('years') ?? params.get('tenure')
  const rawMonths = params.get('monthsNum') ?? params.get('months')
  const parsedYears = rawYears !== null && rawYears !== '' ? parseFloat(rawYears) : NaN
  const parsedMonths = rawMonths !== null && rawMonths !== '' ? parseFloat(rawMonths) : NaN

  let years = ''
  let months = ''
  if (!Number.isNaN(parsedYears) && parsedYears >= 0) {
    years = String(Math.floor(parsedYears))
    if (!Number.isNaN(parsedMonths) && parsedMonths >= 0) {
      months = String(Math.min(11, Math.floor(parsedMonths)))
    }
  } else if (!Number.isNaN(parsedMonths) && parsedMonths > 0) {
    years = String(Math.floor(parsedMonths / 12))
    months = String(Math.round(parsedMonths % 12))
  }

  const disputeReason = params.get('reason') ?? ''
  const disputeReasonLabel = REASON_LABELS[disputeReason] ?? ''
  const initialEmail = params.get('email') ?? ''
  const discrimination = params.get('discrimination') ?? (disputeReason === 'discrimination' ? 'yes' : 'no')
  const isCanary = params.get('canary') === '1'

  function handleBack() {
    if (typeof window !== 'undefined' && window.history.length > 1 && document.referrer) {
      try {
        if (new URL(document.referrer).origin === window.location.origin) {
          router.back()
          return
        }
      } catch {
        // Fall through to calculator route
      }
    }
    router.push('/calculator/')
  }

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
            <span style={{ color: '#A64120' }}>Settlement</span>
            <span style={{ color: '#0B1F3A' }}>Check</span>
          </span>
        </button>

        <button
          type="button"
          onClick={handleBack}
          style={{
            background: 'none',
            border: 'none',
            color: '#525D70',
            fontSize: 14,
            fontFamily: SANS,
            cursor: 'pointer',
            minHeight: 44,
            minWidth: 44,
            padding: '8px 12px',
            display: 'inline-flex',
            alignItems: 'center',
            borderRadius: 6,
          }}
        >
          ← Back
        </button>
      </header>

      {/* Centered Unified 2-Step Solicitor Intake */}
      <main
        id="main-content"
        style={{
          minHeight: '100dvh',
          display: 'flex',
          flexDirection: 'column',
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
            months={months}
            disputeReason={disputeReason}
            disputeReasonLabel={disputeReasonLabel}
            sourceUrl="/get-matched/"
            initialEmail={initialEmail}
            isCanary={isCanary}
            saveParams={{
              salary,
              yearsNum: years,
              monthsNum: months,
              offer,
              reason: disputeReason,
              // Only what the visitor told us: a default is not an answer
              discrimination: params.get('discrimination') ?? '',
            }}
          />
          <footer
            style={{
              marginTop: 16,
              textAlign: 'center',
              fontSize: 12,
              color: '#525D70',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '4px 10px',
            }}
          >
            <span>Confidential · Private enquiry</span>
            <span aria-hidden="true">·</span>
            <Link
              href="/privacy/"
              style={{ color: '#0B1F3A', textDecoration: 'underline', textUnderlineOffset: '2px', minHeight: 44, display: 'inline-flex', alignItems: 'center' }}
            >
              Privacy Policy
            </Link>
            <span aria-hidden="true">·</span>
            <Link
              href="/disclaimer/"
              style={{ color: '#0B1F3A', textDecoration: 'underline', textUnderlineOffset: '2px', minHeight: 44, display: 'inline-flex', alignItems: 'center' }}
            >
              Disclaimer
            </Link>
          </footer>
        </div>
      </main>
    </div>
  )
}
