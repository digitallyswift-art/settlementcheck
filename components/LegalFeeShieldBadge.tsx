import React from 'react'
import Link from 'next/link'

/**
 * SettlementCheck Employer-Funded Legal Fee Protection Component
 * Addresses SC-E-COM-001 / SC-B-012 (Legal Fee Reassurance)
 * 
 * Under Section 203(3) Employment Rights Act 1996, independent legal advice is a statutory
 * condition for a valid waiver. Employers customarily contribute £350 to £750 + VAT
 * directly to the employee's chosen solicitor.
 */

export function LegalFeeAnnouncementBar() {
  return (
    <div className="bg-[#0B1F3A] text-[#F7F4EE] border-b border-[#0B1F3A] py-2 text-[12px] sm:text-[13px] leading-[1.4] font-sans">
      <div className="sc-container px-4 sm:px-6 xl:px-8 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex items-center justify-center w-4 h-4 rounded-full bg-[#D9603B]/20 text-[#D9603B] flex-shrink-0" aria-hidden="true">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            </svg>
          </span>
          <span>
            <span className="sm:hidden">
              <strong className="text-white font-semibold">Employer usually contributes</strong>{' '}
              <span className="text-[#F7F4EE]/90">to solicitor fees on completion</span>
            </span>
            <span className="hidden sm:inline">
              <strong className="text-white font-semibold">Legal Fee Coverage:</strong>{' '}
              <span className="text-[#F7F4EE]/90">
                Employers standardly contribute £350 to £500 + VAT or higher upon completion (s.203(3) ERA 1996).
              </span>
            </span>
          </span>
        </div>
        <Link
          href="/guides/employer-recommended-solicitor/"
          className="text-coral-onDark hover:text-white font-medium underline underline-offset-2 transition-colors flex-shrink-0 hidden sm:inline-block"
        >
          How fee coverage works →
        </Link>
      </div>
    </div>
  )
}

export function LegalFeeShieldBadge({ className = '' }: { className?: string }) {
  return (
    <div className={`inline-flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg bg-[#0B1F3A]/5 border border-[#0B1F3A]/10 text-[#0B1F3A] text-[14px] leading-[1.45] font-medium ${className}`}>
      <span className="text-[#C24D29] flex-shrink-0 mt-0.5" aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
          <path d="m9 12 2 2 4-4"/>
        </svg>
      </span>
      <span>
        <strong>Employer fee contribution:</strong> Employers standardly contribute £350 to £500+ plus VAT toward your solicitor&apos;s fee upon completion (extra or abortive work depends on solicitor terms).
      </span>
    </div>
  )
}

export function LegalFeeInlineCard({ className = '' }: { className?: string }) {
  return (
    <div className={`bg-white border border-[#E2DCCE] rounded-xl p-5 shadow-sm ${className}`}>
      <div className="flex items-start gap-3.5">
        <div className="w-9 h-9 rounded-lg bg-[#D9603B]/10 text-[#D9603B] flex items-center justify-center flex-shrink-0 mt-0.5">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            <path d="m9 12 2 2 4-4"/>
          </svg>
        </div>
        <div>
          <h3 className="sc-h3 text-[18px] sm:text-[19px] font-semibold text-ink m-0 mb-1.5">
            Independent Legal Advice Fee Contribution
          </h3>
          <p className="text-[15px] text-[#0B1F3A]/80 leading-[1.58] m-0 mb-3">
            For a settlement agreement to legally waive employment tribunal claims, Section 203(3) requires you to receive independent legal advice. Employers standardly provide a capped commercial contribution (typically £350 to £500+ plus VAT) directly to your solicitor upon agreement completion. If negotiations abort or legal work exceeds the agreed cap, liability depends on your solicitor&apos;s terms of engagement.
          </p>
          <div className="flex flex-wrap items-center gap-3 text-[13px] text-[#5B6577]">
            <span className="flex items-center gap-1.5 font-medium text-[#0B1F3A]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#D9603B]" />
              Independent matching service
            </span>
            <span className="flex items-center gap-1.5 font-medium text-[#0B1F3A]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#D9603B]" />
              Capped employer fee contribution upon completion
            </span>
            <span className="flex items-center gap-1.5 font-medium text-[#0B1F3A]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#D9603B]" />
              SRA-regulated solicitors only
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
