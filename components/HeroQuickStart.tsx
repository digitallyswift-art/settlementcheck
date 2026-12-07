'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

export interface HeroQuickStartProps {
  ctaLabel?: string
  ctaHref?: string
}

function cleanNumeric(value: string): string {
  return value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '')
}

function formatWithCommas(digits: string): string {
  if (!digits) return ''
  const num = parseInt(digits, 10)
  return Number.isNaN(num) ? '' : num.toLocaleString('en-GB')
}

export default function HeroQuickStart({
  ctaLabel = 'Calculate my estimate →',
  ctaHref = '/calculator/',
}: HeroQuickStartProps) {
  const router = useRouter()
  const [salary, setSalary] = useState('')
  const [years, setYears] = useState('')
  const [offer, setOffer] = useState('')

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()

    const [rawPathname, rawSearch = ''] = ctaHref.split('?')
    const pathname = rawPathname || '/calculator/'
    const params = new URLSearchParams(rawSearch)

    const salaryNum = parseInt(salary, 10)
    if (salary && !Number.isNaN(salaryNum) && salaryNum > 0) {
      params.set('salary', String(salaryNum))
    }

    const yearsNum = parseInt(years, 10)
    if (years && !Number.isNaN(yearsNum) && yearsNum > 0) {
      params.set('yearsNum', String(Math.min(60, yearsNum)))
    }

    const offerNum = parseInt(offer, 10)
    if (offer && !Number.isNaN(offerNum) && offerNum > 0) {
      params.set('offer', String(offerNum))
    }

    const query = params.toString()
    router.push(query ? `${pathname}?${query}` : pathname)
  }

  return (
    <div className="bg-card border border-rule-strong rounded-xl p-5 sm:p-7">
      <h2 className="font-serif text-[21px] sm:text-[23px] font-semibold text-ink leading-[1.24] tracking-[-0.015em] m-0">
        Check your figures in 60 seconds
      </h2>
      <p className="text-[14px] text-muted mt-1.5 mb-5 leading-snug">
        No email required. Figures stay in your browser.
      </p>

      <form onSubmit={handleSubmit} noValidate>
        <div className="space-y-3.5">
          <div>
            <label htmlFor="hero-salary" className="block text-[13px] font-semibold text-ink mb-1.5">
              Annual basic salary
            </label>
            <div className="relative">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-[15px] font-medium text-muted"
              >
                £
              </span>
              <input
                id="hero-salary"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder="45,000"
                value={formatWithCommas(salary)}
                onChange={(e) => setSalary(cleanNumeric(e.target.value))}
                className="w-full min-h-[46px] pl-8 pr-3.5 py-2.5 bg-paper border border-rule-strong rounded-lg text-[16px] font-medium text-ink placeholder-[#647084] tabular-nums focus:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0B1F3A] focus-visible:outline-offset-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="hero-years" className="block text-[13px] font-semibold text-ink mb-1.5">
                Years of service
              </label>
              <input
                id="hero-years"
                type="text"
                inputMode="numeric"
                maxLength={2}
                autoComplete="off"
                placeholder="4"
                value={years}
                onChange={(e) => setYears(cleanNumeric(e.target.value).slice(0, 2))}
                className="w-full min-h-[46px] px-3.5 py-2.5 bg-paper border border-rule-strong rounded-lg text-[16px] font-medium text-ink placeholder-[#647084] tabular-nums focus:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0B1F3A] focus-visible:outline-offset-2"
              />
            </div>

            <div>
              <label htmlFor="hero-offer" className="block text-[13px] font-semibold text-ink mb-1.5">
                Settlement offer
              </label>
              <div className="relative">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-[15px] font-medium text-muted"
                >
                  £
                </span>
                <input
                  id="hero-offer"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="15,000"
                  value={formatWithCommas(offer)}
                  onChange={(e) => setOffer(cleanNumeric(e.target.value))}
                  className="w-full min-h-[46px] pl-8 pr-3.5 py-2.5 bg-paper border border-rule-strong rounded-lg text-[16px] font-medium text-ink placeholder-[#647084] tabular-nums focus:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0B1F3A] focus-visible:outline-offset-2"
                />
              </div>
              <p className="text-[12px] text-muted mt-1 mb-0">
                Leave blank if no offer yet
              </p>
            </div>
          </div>
        </div>

        <button
          id="hero-primary-cta"
          type="submit"
          className="btn-accent w-full min-h-[50px] py-3.5 px-6 rounded-[8px] text-[16px] font-semibold mt-5 cursor-pointer"
        >
          {ctaLabel}
        </button>
      </form>

      <div className="mt-4 pt-3.5 border-t border-rule text-center">
        <span className="text-[14px] text-muted mr-1.5">
          Have a written draft?
        </span>
        <Link
          href="/settlement-agreement-review/"
          className="inline-flex items-center min-h-[44px] sm:min-h-0 text-[14px] font-semibold text-coral-ink hover:text-ink underline underline-offset-2 transition-colors"
        >
          60-second clause checklist →
        </Link>
      </div>
    </div>
  )
}
