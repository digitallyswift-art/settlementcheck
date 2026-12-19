'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { LegalFeeAnnouncementBar } from '@/components/LegalFeeShieldBadge'

const HERO_CTA_PATHS = new Set([
  '/',
  '/redundancy-calculator/',
  '/unfair-dismissal-calculator/',
  '/constructive-dismissal-calculator/',
  '/settlement-agreement-tax-calculator/',
  '/ill-health-dismissal-calculator/',
  '/tupe-redundancy-calculator/',
])

const CALCULATOR_GROUPS = [
  {
    heading: 'Core Checks',
    items: [
      {
        href: '/calculator/',
        label: 'Settlement Agreement Calculator',
        sub: 'Full evaluation of employer settlement offers',
      },
      {
        href: '/redundancy-calculator/',
        label: 'Redundancy Pay Calculator',
        sub: 'April 2026 statutory rates, age multipliers & cap',
      },
      {
        href: '/settlement-agreement-tax-calculator/',
        label: 'Settlement Agreement Tax Calculator',
        sub: 'Work out the £30k exemption, PILON & net pay',
      },
    ],
  },
  {
    heading: 'Dispute & Exit',
    items: [
      {
        href: '/unfair-dismissal-calculator/',
        label: 'Unfair Dismissal Calculator',
        sub: 'Basic & compensatory award, no cap from 1 Jan 2027',
      },
      {
        href: '/constructive-dismissal-calculator/',
        label: 'Constructive Dismissal Calculator',
        sub: 'Forced to resign? Calculate your exit baseline',
      },
      {
        href: '/pip-settlement-calculator/',
        label: 'PIP Settlement Calculator',
        sub: 'Value exit packages during performance plans',
      },
    ],
  },
  {
    heading: 'Specialist Tools',
    items: [
      {
        href: '/penp-calculator/',
        label: 'PENP Tax Calculator',
        sub: 'HMRC s.402D Post-Employment Notice Pay split',
      },
      {
        href: '/protective-award-calculator/',
        label: 'Protective Award Calculator',
        sub: 'Up to 180 days gross pay for failure to consult',
      },
      {
        href: '/tribunal-backlog-tracker/',
        label: 'Tribunal Backlog Tracker',
        sub: 'MoJ regional hearing delays & employer defence costs',
      },
    ],
  },
]

const ALL_CALCULATOR_HREFS = new Set(
  CALCULATOR_GROUPS.flatMap((g) => g.items.map((item) => item.href))
)

const GUIDES_LINKS = [
  {
    href: '/guides/how-to-negotiate-a-settlement-agreement/',
    label: 'How to Negotiate a Settlement Agreement',
    sub: 'Strategy, counter-offers, and the full process',
  },
  {
    href: '/guides/average-settlement-agreement-payout-uk/',
    label: 'Average Settlement Agreement Payouts',
    sub: 'Typical ranges (£5,000 to £25,000) and statutory rules',
  },
  {
    href: '/guides/employer-recommended-solicitor/',
    label: 'Do You Have to Use Your Employer\'s Solicitor?',
    sub: 'Your right to choose independent legal advice',
  },
  {
    href: '/guides/protective-award/',
    label: 'Protective Award Redundancy Claims',
    sub: 'Up to 180 days gross pay for failure to consult',
  },
  {
    href: '/guides/compromise-agreement-calculator-uk/',
    label: 'Compromise Agreement Calculator',
    sub: 'Legacy ERRA 2013 rules & statutory formulas',
  },
]

export default function Nav() {
  const pathname = usePathname()
  const isResultsPage = pathname?.startsWith('/results')
  const isGuidesRoute = pathname?.startsWith('/guides')
  const hasHeroPrimaryCta = HERO_CTA_PATHS.has(pathname || '')
  const isCalculatorsActive = pathname === '/calculators/' || ALL_CALCULATOR_HREFS.has(pathname || '')
  const isTrackerActive = pathname === '/tribunal-backlog-tracker/'
  const isGuidesActive = Boolean(isGuidesRoute)
  const isHowItWorksActive = pathname === '/how-it-works/'
  const isForSolicitorsActive = pathname === '/for-solicitors/'

  const [mobileOpen, setMobileOpen] = useState(false)
  const [calculatorsOpen, setCalculatorsOpen] = useState(false)
  const [guidesOpen, setGuidesOpen] = useState(false)
  const [mobileCalculatorsOpen, setMobileCalculatorsOpen] = useState(false)
  const [mobileGuidesOpen, setMobileGuidesOpen] = useState(false)
  const [showMobileHeaderCta, setShowMobileHeaderCta] = useState(!hasHeroPrimaryCta)

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMobileOpen(false)
        setCalculatorsOpen(false)
        setGuidesOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  useEffect(() => {
    if (!hasHeroPrimaryCta) {
      setShowMobileHeaderCta(true)
      return
    }
    const target = document.getElementById('hero-primary-cta')
    if (!target) {
      setShowMobileHeaderCta(true)
      return
    }
    setShowMobileHeaderCta(false)
    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowMobileHeaderCta(!entry.isIntersecting)
      },
      { threshold: 0.1 }
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [hasHeroPrimaryCta, pathname])

  return (
    <>
      {!isResultsPage && <LegalFeeAnnouncementBar />}
      <header
        className="sticky top-0 z-50 border-b border-rule"
        style={{ background: 'rgba(247,244,238,0.92)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}
      >
        <div className="sc-container px-4 sm:px-6 xl:px-8 flex items-center justify-between gap-4 xl:gap-8 h-[56px] lg:h-[68px]">

        {/* Logo */}
        <Link href="/" className="flex items-center gap-2 flex-shrink-0" aria-label="SettlementCheck home">
          <span className="text-coral" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
              <rect x="1" y="1" width="20" height="20" rx="4" stroke="currentColor" strokeWidth="1.5"/>
              <path d="M6 11.5L9.5 15L16 7.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </span>
          <span className="font-serif text-[20px] font-420 tracking-[-0.01em]">
            <span className="text-coral-ink">Settlement</span><span className="text-ink">Check</span>
          </span>
        </Link>

        {/* Desktop nav */}
        <nav className="hidden lg:flex items-center gap-6 xl:gap-8 flex-nowrap" aria-label="Primary">
          {/* Calculators dropdown */}
          <div
            className="relative"
            onMouseEnter={() => setCalculatorsOpen(true)}
            onMouseLeave={() => setCalculatorsOpen(false)}
            onFocus={() => setCalculatorsOpen(true)}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setCalculatorsOpen(false)
              }
            }}
          >
            <Link
              href="/calculators/"
              aria-haspopup="true"
              aria-expanded={calculatorsOpen}
              aria-current={pathname === '/calculators/' ? 'page' : undefined}
              className={`flex items-center gap-1 text-[14px] transition-colors duration-[160ms] whitespace-nowrap py-1 ${
                isCalculatorsActive
                  ? 'font-semibold text-ink underline underline-offset-4 decoration-coral-ink'
                  : 'font-medium text-muted hover:text-ink'
              }`}
            >
              Calculators
              <svg
                width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"
                className={`transition-transform duration-150 text-muted/70 ${calculatorsOpen ? 'rotate-180' : ''}`}
              >
                <path d="M2 4l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </Link>

            <div
              className={`absolute top-full left-1/2 -translate-x-1/2 pt-2.5 z-50 origin-top transition-[opacity,transform,visibility] duration-[180ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
                calculatorsOpen
                  ? 'opacity-100 visible scale-100 translate-y-0 pointer-events-auto'
                  : 'opacity-0 invisible scale-[0.97] -translate-y-1 pointer-events-none'
              }`}
              style={{ width: 380 }}
              aria-hidden={!calculatorsOpen}
            >
              <div
                className="bg-card border border-rule rounded-xl overflow-hidden"
                style={{ boxShadow: '0 12px 40px -8px rgba(11,31,58,0.18)' }}
              >
                <div className="absolute top-[3px] left-1/2 -translate-x-1/2 w-3 h-3 bg-card border-l border-t border-rule rotate-45" />
                <div className="p-2 relative z-10 bg-card max-h-[75vh] overflow-y-auto">
                  {CALCULATOR_GROUPS.map((group, gIdx) => (
                    <div key={group.heading} className={gIdx > 0 ? 'mt-1 pt-1 border-t border-rule' : ''}>
                      <div className="px-4 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
                        {group.heading}
                      </div>
                      {group.items.map((c) => {
                        const isItemActive = pathname === c.href
                        return (
                          <Link
                            key={c.href}
                            href={c.href}
                            tabIndex={calculatorsOpen ? 0 : -1}
                            aria-current={isItemActive ? 'page' : undefined}
                            className={`flex flex-col gap-0.5 px-4 py-2 rounded-lg hover:bg-paper transition-colors duration-[120ms] group ${
                              isItemActive ? 'bg-paper' : ''
                            }`}
                            onClick={() => setCalculatorsOpen(false)}
                          >
                            <span className={`text-[14px] leading-snug group-hover:text-coral-ink transition-colors duration-[120ms] ${
                              isItemActive ? 'font-semibold text-coral-ink' : 'font-medium text-ink'
                            }`}>
                              {c.label}
                            </span>
                            <span className="text-[12px] text-muted leading-snug">{c.sub}</span>
                          </Link>
                        )
                      })}
                    </div>
                  ))}
                  <div className="border-t border-rule mt-1 pt-1">
                    <Link
                      href="/calculators/"
                      tabIndex={calculatorsOpen ? 0 : -1}
                      className="flex items-center gap-1 px-4 py-2 text-[13px] text-coral-ink font-medium hover:underline underline-offset-2"
                      onClick={() => setCalculatorsOpen(false)}
                    >
                      View all calculators hub →
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* UK Employment Tribunal Backlog Tracker */}
          <Link
            href="/tribunal-backlog-tracker/"
            aria-current={isTrackerActive ? 'page' : undefined}
            className={`text-[14px] transition-colors duration-[160ms] whitespace-nowrap py-1 ${
              isTrackerActive
                ? 'font-semibold text-ink underline underline-offset-4 decoration-coral-ink'
                : 'font-medium text-muted hover:text-ink'
            }`}
          >
            Tribunal Tracker
          </Link>

          {/* Guides dropdown */}
          <div
            className="relative"
            onMouseEnter={() => setGuidesOpen(true)}
            onMouseLeave={() => setGuidesOpen(false)}
            onFocus={() => setGuidesOpen(true)}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setGuidesOpen(false)
              }
            }}
          >
            <Link
              href="/guides/"
              aria-haspopup="true"
              aria-expanded={guidesOpen}
              aria-current={pathname === '/guides/' ? 'page' : undefined}
              className={`flex items-center gap-1 text-[14px] transition-colors duration-[160ms] whitespace-nowrap py-1 ${
                isGuidesActive
                  ? 'font-semibold text-ink underline underline-offset-4 decoration-coral-ink'
                  : 'font-medium text-muted hover:text-ink'
              }`}
            >
              Guides
              <svg
                width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"
                className={`transition-transform duration-150 text-muted/70 ${guidesOpen ? 'rotate-180' : ''}`}
              >
                <path d="M2 4l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </Link>

            <div
              className={`absolute top-full left-1/2 -translate-x-1/2 pt-2.5 z-50 origin-top transition-[opacity,transform,visibility] duration-[180ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
                guidesOpen
                  ? 'opacity-100 visible scale-100 translate-y-0 pointer-events-auto'
                  : 'opacity-0 invisible scale-[0.97] -translate-y-1 pointer-events-none'
              }`}
              style={{ width: 340 }}
              aria-hidden={!guidesOpen}
            >
              <div
                className="bg-card border border-rule rounded-xl overflow-hidden"
                style={{ boxShadow: '0 12px 40px -8px rgba(11,31,58,0.18)' }}
              >
                <div className="absolute top-[3px] left-1/2 -translate-x-1/2 w-3 h-3 bg-card border-l border-t border-rule rotate-45" />
                <div className="p-2 relative z-10 bg-card">
                  {GUIDES_LINKS.map((g) => {
                    const isGuideActive = pathname === g.href
                    return (
                      <Link
                        key={g.href}
                        href={g.href}
                        tabIndex={guidesOpen ? 0 : -1}
                        aria-current={isGuideActive ? 'page' : undefined}
                        className={`flex flex-col gap-0.5 px-4 py-2.5 rounded-lg hover:bg-paper transition-colors duration-[120ms] group ${
                          isGuideActive ? 'bg-paper' : ''
                        }`}
                        onClick={() => setGuidesOpen(false)}
                      >
                        <span className={`text-[14px] leading-snug group-hover:text-coral-ink transition-colors duration-[120ms] ${
                          isGuideActive ? 'font-semibold text-coral-ink' : 'font-medium text-ink'
                        }`}>
                          {g.label}
                        </span>
                        <span className="text-[12px] text-muted leading-snug">{g.sub}</span>
                      </Link>
                    )
                  })}
                  <div className="border-t border-rule mt-1 pt-1">
                    <Link
                      href="/guides/"
                      tabIndex={guidesOpen ? 0 : -1}
                      className="flex items-center gap-1 px-4 py-2 text-[13px] text-coral-ink font-medium hover:underline underline-offset-2"
                      onClick={() => setGuidesOpen(false)}
                    >
                      View all guides →
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <Link
            href="/how-it-works/"
            aria-current={isHowItWorksActive ? 'page' : undefined}
            className={`text-[14px] transition-colors duration-[160ms] whitespace-nowrap py-1 ${
              isHowItWorksActive
                ? 'font-semibold text-ink underline underline-offset-4 decoration-coral-ink'
                : 'font-medium text-muted hover:text-ink'
            }`}
          >
            How it works
          </Link>

          <Link
            href="/for-solicitors/"
            aria-current={isForSolicitorsActive ? 'page' : undefined}
            className={`text-[14px] transition-colors duration-[160ms] whitespace-nowrap py-1 ${
              isForSolicitorsActive
                ? 'font-semibold text-ink underline underline-offset-4 decoration-coral-ink'
                : 'font-medium text-muted hover:text-ink'
            }`}
          >
            For Solicitors
          </Link>
        </nav>

        {/* Desktop Primary CTA */}
        <div className="hidden lg:flex items-center flex-nowrap shrink-0">
          {isResultsPage ? (
            <a
              href="#solicitor-intake-card"
              className="btn-ghost text-[14px] px-4 py-2 font-semibold whitespace-nowrap shrink-0"
            >
              Solicitor review ↓
            </a>
          ) : (
            <Link
              href="/calculator/"
              className="btn-primary text-[14px] px-4 py-2.5 xl:px-5 rounded-[8px] font-semibold whitespace-nowrap shrink-0"
            >
              Check my offer →
            </Link>
          )}
        </div>

        {/* Mobile / Tablet Header Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 lg:hidden shrink-0">
          {!isResultsPage && !isGuidesRoute && (
            <Link
              href="/calculator/"
              aria-hidden={!showMobileHeaderCta}
              tabIndex={showMobileHeaderCta ? 0 : -1}
              className={`btn-accent min-h-[44px] text-[12.5px] sm:text-[14px] px-3 sm:px-4 py-2 whitespace-nowrap font-bold transition-opacity duration-200 ${
                showMobileHeaderCta ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
              }`}
            >
              Check my offer →
            </Link>
          )}
          <button
            type="button"
            className="flex flex-col justify-center items-center gap-[5px] w-11 h-11 p-2 rounded-md hover:bg-black/5 transition-colors shrink-0"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(!mobileOpen)}
          >
            <span className={`block h-[1.5px] w-5 bg-ink transition-[transform,opacity] duration-[180ms] ease-[cubic-bezier(0.23,1,0.32,1)] origin-center ${mobileOpen ? 'rotate-45 translate-y-[6.5px]' : ''}`} />
            <span className={`block h-[1.5px] w-5 bg-ink transition-[transform,opacity] duration-[180ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${mobileOpen ? 'opacity-0' : ''}`} />
            <span className={`block h-[1.5px] w-5 bg-ink transition-[transform,opacity] duration-[180ms] ease-[cubic-bezier(0.23,1,0.32,1)] origin-center ${mobileOpen ? '-rotate-45 -translate-y-[6.5px]' : ''}`} />
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 top-[56px] bg-ink/25 z-40 lg:hidden"
          />
          <div className="relative z-50 lg:hidden border-t border-rule bg-paper/95 backdrop-blur-md px-5 py-4 flex flex-col gap-1 max-h-[85vh] overflow-y-auto">
          {/* Calculators expandable */}
          <div>
            <button
              type="button"
              className="w-full min-h-[44px] flex items-center justify-between text-[16px] font-medium text-ink py-2.5 bg-transparent border-0 p-0 cursor-pointer"
              aria-expanded={mobileCalculatorsOpen}
              onClick={() => setMobileCalculatorsOpen(!mobileCalculatorsOpen)}
            >
              <span>Calculators</span>
              <svg
                width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"
                className={`transition-transform duration-150 ${mobileCalculatorsOpen ? 'rotate-180' : ''}`}
              >
                <path d="M2 4l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
            {mobileCalculatorsOpen && (
              <div className="flex flex-col gap-0 pl-3 border-l border-rule ml-1 mb-2">
                {CALCULATOR_GROUPS.map((group, gIdx) => (
                  <div key={group.heading} className={gIdx > 0 ? 'mt-2 pt-2 border-t border-rule/60' : ''}>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted py-1">
                      {group.heading}
                    </div>
                    {group.items.map((c) => {
                      const isItemActive = pathname === c.href
                      return (
                        <Link
                          key={c.href}
                          href={c.href}
                          aria-current={isItemActive ? 'page' : undefined}
                          className={`min-h-[44px] flex items-center text-[15px] py-2 leading-snug hover:text-ink ${
                            isItemActive ? 'font-semibold text-coral-ink' : 'text-muted'
                          }`}
                          onClick={() => { setMobileOpen(false); setMobileCalculatorsOpen(false) }}
                        >
                          {c.label}
                        </Link>
                      )
                    })}
                  </div>
                ))}
                <Link
                  href="/calculators/"
                  className="min-h-[44px] flex items-center text-[14px] text-coral-ink font-medium py-2"
                  onClick={() => { setMobileOpen(false); setMobileCalculatorsOpen(false) }}
                >
                  View all calculators hub →
                </Link>
              </div>
            )}
          </div>

          <Link
            href="/tribunal-backlog-tracker/"
            aria-current={isTrackerActive ? 'page' : undefined}
            className={`min-h-[44px] text-[16px] py-2.5 flex items-center justify-between hover:text-coral-ink transition-colors ${
              isTrackerActive ? 'font-semibold text-coral-ink' : 'font-medium text-ink'
            }`}
            onClick={() => setMobileOpen(false)}
          >
            <span>Tribunal Tracker</span>
          </Link>

          {/* Guides expandable */}
          <div>
            <button
              type="button"
              className="w-full min-h-[44px] flex items-center justify-between text-[16px] font-medium text-ink py-2.5 bg-transparent border-0 p-0 cursor-pointer"
              aria-expanded={mobileGuidesOpen}
              onClick={() => setMobileGuidesOpen(!mobileGuidesOpen)}
            >
              <span>Guides</span>
              <svg
                width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"
                className={`transition-transform duration-150 ${mobileGuidesOpen ? 'rotate-180' : ''}`}
              >
                <path d="M2 4l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
            {mobileGuidesOpen && (
              <div className="flex flex-col gap-0 pl-3 border-l border-rule ml-1 mb-2">
                {GUIDES_LINKS.map((g) => {
                  const isGuideActive = pathname === g.href
                  return (
                    <Link
                      key={g.href}
                      href={g.href}
                      aria-current={isGuideActive ? 'page' : undefined}
                      className={`min-h-[44px] flex items-center text-[15px] py-2 leading-snug hover:text-ink ${
                        isGuideActive ? 'font-semibold text-coral-ink' : 'text-muted'
                      }`}
                      onClick={() => { setMobileOpen(false); setMobileGuidesOpen(false) }}
                    >
                      {g.label}
                    </Link>
                  )
                })}
                <Link
                  href="/guides/"
                  className="min-h-[44px] flex items-center text-[14px] text-coral-ink font-medium py-2"
                  onClick={() => { setMobileOpen(false); setMobileGuidesOpen(false) }}
                >
                  View all guides →
                </Link>
              </div>
            )}
          </div>

          <Link
            href="/how-it-works/"
            aria-current={isHowItWorksActive ? 'page' : undefined}
            className={`min-h-[44px] flex items-center text-[16px] py-2.5 ${
              isHowItWorksActive ? 'font-semibold text-coral-ink' : 'text-muted'
            }`}
            onClick={() => setMobileOpen(false)}
          >
            How it works
          </Link>
          <Link
            href="/calculator/"
            className="btn-accent min-h-[48px] text-center mt-3"
            onClick={() => setMobileOpen(false)}
          >
            Check my offer →
          </Link>
          <Link
            href="/for-solicitors/"
            aria-current={isForSolicitorsActive ? 'page' : undefined}
            className={`min-h-[44px] flex items-center justify-center text-[14px] hover:text-ink py-2 mt-1 border-t border-rule/60 ${
              isForSolicitorsActive ? 'font-semibold text-coral-ink' : 'text-muted'
            }`}
            onClick={() => setMobileOpen(false)}
          >
            For Solicitors
          </Link>
        </div>
        </>
      )}
      </header>
    </>
  )
}
