'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { CONSENT_CHANGED_EVENT, readConsentCookie } from '@/lib/consent'

export default function StickyMobileCta() {
  const [isVisible, setIsVisible] = useState(false)
  const [isDismissed, setIsDismissed] = useState(false)
  const [consentResolved, setConsentResolved] = useState(false)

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
            Received a settlement offer?
          </p>
          <p className="text-[12px] text-muted leading-tight mt-0.5">
            Check your statutory baseline in 60 seconds
          </p>
        </div>

        <div className="flex items-center gap-1 flex-shrink-0">
          <Link
            href="/calculator/"
            tabIndex={isVisible ? 0 : -1}
            className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-[13px] font-semibold text-white bg-coral-btn hover:bg-coral-hover rounded-lg shadow-sm transition-[background-color,transform] duration-[150ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97]"
          >
            Check my offer now →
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
