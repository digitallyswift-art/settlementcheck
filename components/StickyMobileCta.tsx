'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { CONSENT_CHANGED_EVENT, readConsentCookie } from '@/lib/consent'

interface StickyCtaConfig {
  href: string
  heading: string
  subtext: string
  ctaLabel: string
}

function getGuideStickyCta(pathname: string | null): StickyCtaConfig {
  const parts = (pathname || '').split('/').filter(Boolean)
  const slug = parts[0] === 'guides' && parts[1] ? parts[1] : ''

  switch (slug) {
    case 'settlement-agreement-instead-of-pip':
      return {
        href: '/calculator/?reason=performance&sourceGuide=pip',
        heading: 'Offered a settlement instead of a PIP?',
        subtext: 'Check notice pay, statutory baseline & tax split',
        ctaLabel: 'Check my offer now →',
      }
    case 'protective-award':
      return {
        href: '/calculator/?reason=redundancy_collective&sourceGuide=protective-award',
        heading: 'Collective redundancy (20+ staff)?',
        subtext: 'Check 180-day protective award & statutory baseline',
        ctaLabel: 'Check my offer now →',
      }
    case 'redundancy-vs-settlement-agreement':
    case 'redundancy-pay-cap-2026':
      return {
        href: `/calculator/?reason=redundancy_individual&sourceGuide=${slug}`,
        heading: 'Redundancy settlement offer?',
        subtext: 'Check April 2026 (£751/wk cap) baseline in 60s',
        ctaLabel: 'Check my offer now →',
      }
    case 'constructive-dismissal-settlement-agreements':
      return {
        href: '/calculator/?reason=constructive&sourceGuide=constructive-dismissal',
        heading: 'Considering an exit or settlement?',
        subtext: 'Check your statutory baseline before resigning',
        ctaLabel: 'Check my offer now →',
      }
    case 'unfair-dismissal-settlement-agreements':
      return {
        href: '/calculator/?reason=performance&sourceGuide=unfair-dismissal',
        heading: 'Facing dismissal or an exit offer?',
        subtext: 'Compare against April 2026 statutory rates',
        ctaLabel: 'Check my offer now →',
      }
    case 'discrimination-settlement-agreements':
    case 'maternity-redundancy-settlement-agreement':
    case 'whistleblowing-settlement-agreements':
      return {
        href: `/calculator/?discrimination=yes&sourceGuide=${slug}`,
        heading: 'Exit involving protected rights?',
        subtext: 'Check statutory baseline & tax-free split in 60s',
        ctaLabel: 'Check my offer now →',
      }
    case 'tax-free-settlement-30000':
    case 'pilon-tax-treatment-2026':
    case 'hmrc-tax-return-declaration':
      return {
        href: `/calculator/?sourceGuide=${slug}`,
        heading: 'Check your £30k tax-free split',
        subtext: 'Separate taxable PILON from tax-free pay in 60s',
        ctaLabel: 'Calculate my take-home →',
      }
    case 'nhs-settlement-agreements':
      return {
        href: '/calculator/?reason=mutual&sourceGuide=nhs-settlement',
        heading: 'NHS redundancy or MARS offer?',
        subtext: 'Check statutory baseline & £30k tax-free split',
        ctaLabel: 'Check my offer now →',
      }
    case 'executive-settlement-agreements':
      return {
        href: '/calculator/?reason=mutual&sourceGuide=executive-settlement',
        heading: 'Reviewing a senior exit package?',
        subtext: 'Model £30k exemption, notice & tax split in 60s',
        ctaLabel: 'Check my offer now →',
      }
    case 'employer-recommended-solicitor':
      return {
        href: '/get-matched/?sourceGuide=employer-recommended-solicitor',
        heading: 'Choose your own SRA solicitor',
        subtext: '1 independent specialist · Standard employer fee contribution',
        ctaLabel: 'Connect with a solicitor →',
      }
    default:
      return {
        href: slug ? `/calculator/?sourceGuide=${slug}` : '/calculator/',
        heading: 'Received a settlement offer?',
        subtext: 'Check your statutory baseline in 60 seconds',
        ctaLabel: 'Check my offer now →',
      }
  }
}

export default function StickyMobileCta() {
  const pathname = usePathname()
  const [isVisible, setIsVisible] = useState(false)
  const [isDismissed, setIsDismissed] = useState(false)
  const [consentResolved, setConsentResolved] = useState(false)

  const cta = getGuideStickyCta(pathname)

  useEffect(() => {
    setConsentResolved(Boolean(readConsentCookie()))
    const handleConsentChange = () => {
      setConsentResolved(Boolean(readConsentCookie()))
    }
    window.addEventListener(CONSENT_CHANGED_EVENT, handleConsentChange)
    return () => window.removeEventListener(CONSENT_CHANGED_EVENT, handleConsentChange)
  }, [])

  useEffect(() => {
    const handleScroll = () => {
      // Show when scrolled down past 280px
      if (window.scrollY > 280) {
        setIsVisible(true)
      } else {
        setIsVisible(false)
      }
    }

    handleScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  if (!consentResolved || isDismissed) {
    return null
  }

  return (
    <div
      role="region"
      aria-label="Settlement offer calculator prompt"
      aria-hidden={!isVisible}
      className={`md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#F7F4EE]/95 backdrop-blur-md border-t border-rule px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgba(11,31,58,0.08)] transition-[transform,opacity] duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
        isVisible ? 'translate-y-0 opacity-100 pointer-events-auto' : 'translate-y-full opacity-0 pointer-events-none'
      }`}
    >
      <div className="flex items-center justify-between gap-3 max-w-md mx-auto">
        <div className="min-w-0 flex-1">
          <p className="text-body font-semibold text-ink leading-tight truncate">
            {cta.heading}
          </p>
          <p className="text-[12px] text-muted leading-tight mt-0.5 truncate">
            {cta.subtext}
          </p>
        </div>

        <div className="flex items-center gap-1 flex-shrink-0">
          <Link
            href={cta.href}
            tabIndex={isVisible ? 0 : -1}
            className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-[13px] font-semibold text-white bg-coral-btn hover:bg-coral-hover rounded-lg shadow-sm transition-[background-color,transform] duration-[150ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] whitespace-nowrap"
          >
            {cta.ctaLabel}
          </Link>
          <button
            type="button"
            tabIndex={isVisible ? 0 : -1}
            onClick={() => setIsDismissed(true)}
            aria-label="Dismiss banner"
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center -mr-2 text-muted hover:text-ink transition-colors rounded"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>
      </div>
    </div>
  )
}
