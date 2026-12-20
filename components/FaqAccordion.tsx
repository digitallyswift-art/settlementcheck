'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'

export interface FaqItem {
  q: string
  a: string
}

/**
 * Safely renders internal Markdown links `[anchor text](/internal-path/)` as Next.js `<Link>`
 * elements without using `dangerouslySetInnerHTML`. Rejects non-relative or external protocols.
 */
function renderFaqAnswerWithLinks(text: string): ReactNode {
  const linkRegex = /\[([^\]]+)\]\((\/[a-z0-9\-\/]+\/?)\)/gi
  const parts: Array<string | { label: string; href: string }> = []
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = linkRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index))
    }
    const label = match[1]
    const rawHref = match[2]
    const href = rawHref === '/' || rawHref.endsWith('/') ? rawHref : `${rawHref}/`
    parts.push({ label, href })
    lastIndex = linkRegex.lastIndex
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex))
  }

  if (parts.length === 1 && typeof parts[0] === 'string') {
    return text
  }

  return parts.map((part, idx) =>
    typeof part === 'string' ? (
      part
    ) : (
      <Link
        key={idx}
        href={part.href}
        className="text-coral hover:underline underline-offset-2 font-medium"
      >
        {part.label}
      </Link>
    )
  )
}

const DEFAULT_FAQS: FaqItem[] = [
  {
    q: 'Does it cost me anything?',
    a: 'For a settlement agreement to be legally binding, you must receive independent legal advice under Section 203(3) ERA 1996. To secure this binding waiver, employers standardly provide a capped fee contribution (typically £350 to £500+ plus VAT) directly to your solicitor upon completion of the agreement. For a standard review within this cap, the employer contribution covers the solicitor\'s fee, and your solicitor will confirm all terms before starting work.',
  },
  {
    q: 'Do I legally need a solicitor?',
    a: 'Yes. Under Section 203 of the Employment Rights Act 1996, a settlement agreement is only legally binding if you have received independent legal advice from a qualified, insured solicitor. You cannot waive your rights without it.',
  },
  {
    q: 'How much tax will I pay on my settlement agreement?',
    a: 'It depends on which part of your payment is being taxed. Statutory redundancy pay and other termination payments up to £30,000 are tax-free under ITEPA 2003 s.403. Payment in lieu of notice (PILON) is always fully taxable as earnings under s.402D, regardless of what it is called in your agreement. The calculator separates these two elements and shows your estimated net take-home figure after tax.',
  },
  {
    q: 'How much should an employee settlement agreement be?',
    a: 'In standard commercial redundancy or capability exits, employers often propose an illustrative ex-gratia starting point of 1 to 3 months of gross salary (an observed commercial negotiation range, not a statutory entitlement) on top of notice pay and accrued holiday. Your total package should also include statutory redundancy pay, capped at £751 per week, with qualifying termination payments up to £30,000 paid tax-free.',
  },
  {
    q: 'Does GOV.UK or ACAS offer an official settlement calculator?',
    a: 'No. Neither GOV.UK nor ACAS provides an interactive settlement agreement calculator. The government only provides a basic statutory redundancy calculator. SettlementCheck is an independent settlement calculator applying UK statutory rates and ACAS Code of Practice guidance that estimates your complete package, including non-statutory compensation, notice pay, and tax exemptions under ITEPA 2003.',
  },
  {
    q: 'How accurate is the calculator?',
    a: "The calculator gives a general estimate based on UK statutory rates and observed UK commercial negotiation benchmarks. It is not legal advice. Your circumstances may justify substantially more or less, and only a solicitor reviewing your contract and reason for leaving can tell you.",
  },
  {
    q: 'How does the solicitor matching service work?',
    a: 'The calculator and solicitor matching service are live and free to use today. When you submit your details and confirm your consent, we introduce your enquiry to an independent SRA-regulated employment solicitor from our panel who acts solely in your best interest.',
  },
  {
    q: 'What if I want to negotiate a higher amount?',
    a: 'Many employees do successfully negotiate more once a solicitor reviews their circumstances. A specialist will assess whether factors like length of service, discrimination, whistleblowing, or contract breaches justify a higher offer.',
  },
  {
    q: 'Is my information shared?',
    a: "Only if you ask to be connected with a solicitor. SRA-regulated firms (on our panel, or contacted by us directly) then see a summary of your case so one can take it on. It includes your figures, age, postcode area, type of issue and employer's name if you gave it, but not your name or contact details. Only the firm that accepts receives your name and contact details. Never shared with your employer, recruiters or unrelated third parties. You can withdraw consent at any point.",
  },
  {
    q: 'Why is your calculator independent when others are not?',
    a: 'Most settlement calculators are built by law firms. The goal of those calculators is to capture your details so that firm can take on your case. Our calculator is run by an independent platform with no firm to promote. The estimate you get reflects your actual situation, not what a firm wants you to believe.',
  },
]

export default function FaqAccordion({ faqs = DEFAULT_FAQS }: { faqs?: FaqItem[] } = {}) {
  const [openIdx, setOpenIdx] = useState<number | null>(null)

  return (
    <div className="border-t border-rule">
      {faqs.map((faq, i) => {
        const isOpen = openIdx === i
        const panelId = `faq-panel-${i}`
        return (
          <div key={i} className="faq-item" data-open={isOpen ? 'true' : undefined}>
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={panelId}
              onClick={() => setOpenIdx(isOpen ? null : i)}
              className="w-full flex items-center justify-between gap-4 py-5 md:py-6 cursor-pointer bg-transparent border-0 text-left font-serif font-460 text-[18px] md:text-[20px] text-ink leading-[1.32] tracking-[-0.008em] select-none"
            >
              <span>{faq.q}</span>
              <span className="faq-icon" aria-hidden="true">+</span>
            </button>
            <div
              id={panelId}
              aria-hidden={!isOpen}
              className={`grid transition-[grid-template-rows,opacity] duration-[200ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
                isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
              }`}
            >
              <div className="overflow-hidden">
                <p className="sc-body text-muted leading-[1.65] pb-6 m-0 max-w-[68ch]">
                  {renderFaqAnswerWithLinks(faq.a)}
                </p>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
