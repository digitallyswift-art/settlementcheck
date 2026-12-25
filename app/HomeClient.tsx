import Link from 'next/link'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import FaqAccordion, { type FaqItem } from '@/components/FaqAccordion'
import HeroQuickStart from '@/components/HeroQuickStart'
import { LATEST_QUARTER, OPEN_CLAIMS_ANNUAL_CHANGE_PCT, TRIBUNAL_RELEASE, WEEKS_TO_CLOSE } from '@/lib/tribunal-statistics'

/* ── Data ────────────────────────────────────────────────────────── */
const STATS = [
  { n: '10 days', l: 'Time to consider an offer (ACAS guidance)' },
  { n: '£751',    l: 'Most a week counts towards redundancy (2026/27)' },
  { n: '£0',      l: 'To check what you are owed' },
  { n: 'Net pay', l: 'See what is taxed and what you keep' },
]

const STEPS = [
  {
    n: '01',
    t: 'Is the offer fair?',
    d: 'Enter your salary, years of service, and the offer. See the redundancy pay and notice pay you are owed, and how your offer compares with others like it.',
  },
  {
    n: '02',
    t: 'What do you actually keep?',
    d: 'See how much of the money is tax-free (up to £30,000) and how much the taxman takes. We also flag clauses, like non-competes, that could affect your next job.',
  },
  {
    n: '03',
    t: 'Who pays for the solicitor?',
    d: (
      <>
        A settlement agreement only becomes binding once you have had advice from a relevant independent adviser, such as a solicitor. Employers standardly pay towards that advice on completion. For a standard review the contribution often covers the fee.{' '}
        <Link href="/get-matched/" className="underline hover:text-coral transition-colors font-medium">
          Connect with an SRA-regulated specialist
        </Link>{' '}
        to review your terms.
        <span className="block mt-2.5 text-[12.5px] leading-[1.5] text-muted">
          Independent advice is a validity condition under Section 203(3) ERA 1996, not a payment you are owed. The contribution is capped, typically £350 to £500 + VAT or higher. Work beyond the cap, or if you do not sign, depends on your solicitor&apos;s terms.
        </span>
      </>
    ),
  },
]

const TRUST: { t: string; d: React.ReactNode }[] = [
  {
    t: 'Genuinely independent',
    d: 'Every other settlement calculator online was built by a firm that wants your case. This one was not. There is no law firm behind this result. What you see is what the numbers say.',
  },
  {
    t: 'Built on UK statute',
    d: (
      <>
        The calculator applies the statutory weekly cap of £751 under{' '}
        <a
          href="https://www.legislation.gov.uk/uksi/2026/310/contents/made"
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-coral transition-colors"
        >
          SI 2026/310
        </a>
        , notice pay rules, and the £30,000 tax-free threshold under{' '}
        <a
          href="https://www.legislation.gov.uk/ukpga/2003/1/section/403"
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-coral transition-colors"
        >
          Section 403 of ITEPA 2003
        </a>
        .
      </>
    ),
  },
  {
    t: 'Clear tax separation',
    d: 'We separate statutory redundancy and ex-gratia compensation from Payment in Lieu of Notice (PILON), so you see your estimated net take-home figure after tax.',
  },
  {
    t: 'The employer usually contributes to the advice',
    d: (
      <>
        A settlement agreement only becomes binding once you have had advice from a relevant independent adviser, such as a solicitor. Employers standardly pay towards that advice on completion. For a standard review the contribution often covers the fee.
        <span className="block mt-2 text-[12.5px] leading-[1.5] text-muted">
          Independent advice is a validity condition under Section 203(3) ERA 1996, not a payment you are owed. The contribution is capped, typically £350 to £500 + VAT or higher. Work beyond the cap, or if you do not sign, depends on your solicitor&apos;s terms.
        </span>
      </>
    ),
  },
  {
    t: 'An independent, SRA-regulated solicitor',
    d: 'When you ask, we connect you with an employment solicitor who is independent of your employer and authorised and regulated by the Solicitors Regulation Authority (SRA). We check a firm is SRA-regulated before we pass your enquiry on.',
  },
]

function Check() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path d="M2 7.5L6 11L12 3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  )
}

export interface StatutoryRow { label: string; y2425: string; y2526: string }
export interface PageLink { href: string; label: string }
export interface StepItem { n: string; t: string; d: React.ReactNode }

export interface HomeProps {
  title?: React.ReactNode;
  lead?: React.ReactNode;
  leadBullets?: { label: string; detail: string }[];
  alertBanner?: React.ReactNode;
  postHeroSlot?: React.ReactNode;
  statutoryRows?: StatutoryRow[];
  pageLinks?: PageLink[];
  faqItems?: FaqItem[];
  steps?: StepItem[];
  ctaLabel?: string;
  ctaHref?: string;
  howItWorksTitle?: string;
  howItWorksLead?: string;
  taxSectionTitle?: string;
  /** Optional page-specific section that replaces the generic tax explainer. Unset on every other page. */
  workedExamples?: React.ReactNode;
}

export default function HomeClient({
  title,
  lead,
  leadBullets,
  alertBanner,
  postHeroSlot,
  statutoryRows = [],
  pageLinks = [],
  faqItems,
  steps,
  ctaLabel = 'Calculate my estimate →',
  ctaHref = '/calculator/',
  howItWorksTitle = 'Three steps. Sixty seconds. Free to check.',
  howItWorksLead = 'From an offer you are not sure about to clear numbers you can trust. Free to check. If a solicitor completes your agreement, the employer standardly covers a capped fee contribution.',
  taxSectionTitle = 'How much tax will you pay on your employment settlement?',
  workedExamples,
}: HomeProps = {}) {
  return (
    <>
      <Nav />
      <main id="main-content">
        <section
          id="calculator"
          className="relative overflow-hidden pt-7 pb-12 sm:pt-9 sm:pb-12 md:py-[72px]"
          style={{ background: '#F7F4EE' }}
        >
          <div className="sc-container relative">
            <div className="hero-grid grid gap-6 sm:gap-8 md:gap-12 lg:gap-14 items-center lg:grid-cols-[1.05fr_1fr]">
              <div className="flex flex-col min-w-0">
                <p className="text-[13px] font-medium text-muted m-0 mb-3">
                  April 2026 UK statutory rates (£751/wk cap) · Independent, SRA-regulated solicitors
                </p>

                <h1 className="sc-h1 max-sm:text-[31px] max-sm:leading-[1.08] mb-4 md:mb-5">
                  {title || (
                    <>
                      How much should your<br />
                      employment settlement be?
                    </>
                  )}
                </h1>

                {lead ? (
                  <p className="sc-lead m-0">{lead}</p>
                ) : leadBullets ? (
                  <ul className="flex flex-col gap-3 pt-1">
                    {leadBullets.map(({ label, detail }, i) => (
                      <li key={i} className="flex items-start gap-3">
                        <span
                          className="mt-1 flex-shrink-0 w-1.5 h-1.5 rounded-full bg-coral"
                        />
                        <span className="flex flex-col gap-0.5">
                          <span className="sc-body font-semibold text-ink leading-snug tracking-[-0.01em]">{label}</span>
                          <span className="sc-body leading-snug">{detail}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <ul className="flex flex-col gap-3.5 pt-1">
                    {[
                      {
                        icon: (
                          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <rect x="2" y="5" width="20" height="14" rx="2"/>
                            <path d="M2 10h20"/>
                            <circle cx="12" cy="15" r="1.5" fill="currentColor" stroke="none"/>
                          </svg>
                        ),
                        label: 'Your actual take-home figure',
                        detail: 'See what lands in your bank after tax, once notice pay and the £30,000 tax-free amount are separated.',
                      },
                      {
                        icon: (
                          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <line x1="18" y1="20" x2="18" y2="10"/>
                            <line x1="12" y1="20" x2="12" y2="4"/>
                            <line x1="6" y1="20" x2="6" y2="14"/>
                            <path d="M3 20h18"/>
                          </svg>
                        ),
                        label: 'Is your offer in range',
                        detail: 'Compare your settlement against UK statutory rates for 2026/27.',
                      },
                      {
                        icon: (
                          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M12 5v14M5 12l7-7 7 7"/>
                          </svg>
                        ),
                        label: 'First offers are negotiable',
                        detail: 'Most employees don\'t realise their offer can be improved.',
                      },
                    ].map(({ icon, label, detail }, i) => (
                      <li key={i} className="flex items-start gap-3">
                        <span
                          className="mt-0.5 flex-shrink-0 flex items-center justify-center rounded-lg text-coral"
                          style={{ background: 'rgba(217,96,59,0.09)', width: 34, height: 34 }}
                        >
                          {icon}
                        </span>
                        <span className="flex flex-col gap-0.5 pt-0.5">
                          <span className="sc-body font-semibold text-ink leading-snug tracking-[-0.01em]">{label}</span>
                          <span className="sc-body leading-snug">{detail}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <HeroQuickStart ctaLabel={ctaLabel} ctaHref={ctaHref} />
              </div>
            </div>
            {alertBanner && (
              <div className="mt-8 md:mt-10">
                {alertBanner}
              </div>
            )}
          </div>
        </section>

        {postHeroSlot && (
          <section className="py-8 md:py-10 bg-paper border-t border-rule">
            <div className="sc-container max-w-4xl">
              {postHeroSlot}
            </div>
          </section>
        )}

        {/* ── STATS BAR ─────────────────────────────────────────── */}
        <section className="bg-paper-2 border-y border-rule py-7 md:py-9">
          <div className="sc-container">
            <div className="grid grid-cols-2 md:grid-cols-4">
              {STATS.map((s, i) => (
                <div
                  key={i}
                  className={`flex flex-col py-4 md:py-2 border-rule ${
                    i % 2 !== 0 ? 'border-l pl-4 pr-0' : 'pl-0 pr-4'
                  } ${
                    i === 0
                      ? 'md:pl-0 md:pr-6'
                      : i === STATS.length - 1
                        ? 'md:pl-6 md:pr-0'
                        : 'md:px-6'
                  } ${i >= 2 ? 'border-t md:border-t-0' : ''} md:border-l-0 ${i > 0 ? 'md:border-l' : ''}`}
                >
                  <span
                    className="font-serif text-ink text-[28px] sm:text-[34px] md:text-[34px] leading-none tracking-[-0.02em]"
                    style={{ fontWeight: 600 }}
                  >
                    {s.n}
                  </span>
                  <span className="text-[14px] text-muted mt-2 leading-snug">{s.l}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── TRUST STRIP (early reassurance for a suspicious reader) ── */}
        <section className="bg-paper border-b border-rule py-7 md:py-9">
          <div className="sc-container">
            <div className="max-w-[760px] flex flex-col gap-2.5">
              <p className="sc-body text-ink font-semibold text-balance">
                Every other settlement calculator was built by a law firm that wants your case. This one was not.
              </p>
              <p className="sc-body">
                There is no firm behind your result, so the figures reflect your situation, not what someone wants you to believe. Free to check, and we never ask for your email to show you the numbers.
              </p>
            </div>
            <div className="mt-6 pt-5 border-t border-rule flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
              <span className="text-[12px] font-semibold text-muted uppercase tracking-wider shrink-0">
                The figures come from UK law and official data:
              </span>
              <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 list-none p-0 m-0">
                {[
                  'April 2026 rates (SI 2026/310)',
                  'Tax rules (ITEPA 2003)',
                  'Redundancy (ERA 1996)',
                  'Tribunal data (MoJ and HMCTS)',
                ].map((label) => (
                  <li key={label} className="text-[13px] font-medium text-ink whitespace-nowrap">
                    {label}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ── HOW IT WORKS ──────────────────────────────────────── */}
        <section id="how" className="py-section bg-paper">
          <div className="sc-container">
            <div className="flex flex-col gap-3.5 max-w-[640px]">
              <h2 className="sc-section-h2 text-balance">{howItWorksTitle}</h2>
              <p className="sc-lead">{howItWorksLead}</p>
            </div>

            <div className="grid grid-cols-3 gap-5 md:gap-6 mt-10 md:mt-14 max-[900px]:grid-cols-1">
              {(steps || STEPS).map((s, i) => (
                <article
                  key={i}
                  className="bg-card border border-rule rounded-xl p-5 sm:p-6 md:p-8 hover:border-rule-strong transition-colors duration-[160ms]"
                >
                  <div className="text-[13px] font-mono font-semibold text-coral-ink tabular-nums">
                    Step {s.n}
                  </div>
                  <h3 className="sc-h3 mt-2.5">{s.t}</h3>
                  <p className="sc-body mt-3">{s.d}</p>
                </article>
              ))}
            </div>
            <div className="mt-8 md:mt-10 flex justify-center">
              <Link href={ctaHref} className="btn-accent w-full sm:w-auto min-h-[48px]">{ctaLabel}</Link>
            </div>
          </div>
        </section>

        {/* ── TAX EXPLANATION ───────────────────────────────────── */}
        {workedExamples ?? (
        <section className="py-section bg-paper-2 border-y border-rule">
          <div className="sc-container">
            <div className="grid grid-cols-1 gap-10 md:gap-20 lg:grid-cols-[1fr_1.2fr]">
              <div className="flex flex-col gap-5">
                <h2 className="sc-section-h2">{taxSectionTitle}</h2>
                <p className="sc-lead">The headline figure on your draft is rarely what lands in your bank. Checking the tax split shows you what is actually yours.</p>
                <p className="sc-body">A £20,000 offer does not mean £20,000 in your bank if notice pay is bundled in. Split taxable PILON from your £30,000 tax-free allowance before payday.</p>
                <div className="border-l-2 border-coral pl-4 mt-1">
                  <p className="sc-h3 mb-1.5">What is PILON?</p>
                  <p className="sc-body">PILON stands for <em>Payment in Lieu of Notice</em>. It is the lump sum your employer pays instead of letting you work out your notice period. Unlike redundancy pay, PILON is always taxed as normal income.</p>
                </div>
              </div>
              <div className="flex flex-col gap-6">
                <div className="bg-card border border-rule rounded-xl divide-y divide-rule">
                  <div className="p-5 sm:p-6">
                    <div className="sc-h3 mb-2">PILON is always taxed like wages</div>
                    <p className="sc-body">Under ITEPA 2003 s.402D, notice pay is taxed as normal earnings with income tax and National Insurance, whatever your draft calls it.</p>
                  </div>
                  <div className="p-5 sm:p-6">
                    <div className="sc-h3 mb-2">The first £30,000 of termination pay is tax-free</div>
                    <p className="sc-body">Statutory redundancy and ex-gratia compensation up to £30,000 are tax-free under ITEPA 2003 s.403. Anything above £30,000 is taxed at your marginal rate.</p>
                  </div>
                  <div className="p-5 sm:p-6">
                    <div className="sc-h3 mb-2">See what actually lands in your bank</div>
                    <p className="sc-body">Most calculators show one gross figure. This one splits taxable notice pay from your £30,000 allowance so you see your estimated net take-home.</p>
                  </div>
                </div>
                <Link href={ctaHref} className="btn-accent w-full sm:w-auto sm:self-start min-h-[48px]">See my net take-home →</Link>
              </div>
            </div>
          </div>
        </section>
        )}

        {/* ── UK EMPLOYMENT TRIBUNAL BACKLOG TRACKER ─────────── */}
        <section className="py-section bg-paper border-b border-rule">
          <div className="sc-container">
            <div className="max-w-[720px] mb-10">
              <h2 className="sc-section-h2 m-0">
                How busy are employment tribunals?
              </h2>
              <p className="sc-lead mt-3">
                Time is one thing to weigh when you have an offer. See the latest Ministry of Justice figures before you talk to a solicitor.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-0 md:divide-x divide-rule border-y border-rule py-6 mb-8">
              <div className="md:pr-7 flex flex-col justify-between">
                <div>
                  <h3 className="sc-h3 mb-2">{LATEST_QUARTER.open.toLocaleString('en-GB')} claims open</h3>
                  <p className="sc-body">
                    Single claims open at employment tribunals in Great Britain at {TRIBUNAL_RELEASE.asAt}. That is up {OPEN_CLAIMS_ANNUAL_CHANGE_PCT}% in a year.
                  </p>
                </div>
                <div className="mt-4 text-[12px] font-sans font-medium text-muted">
                  Source: MoJ Tribunal Statistics Quarterly
                </div>
              </div>

              <div className="md:px-7 flex flex-col justify-between">
                <div>
                  <h3 className="sc-h3 mb-2">{WEEKS_TO_CLOSE.latest.median} weeks: median age when closed</h3>
                  <p className="sc-body">
                    Half of single claims closed in {WEEKS_TO_CLOSE.latest.period} had been open this long or less. It was {WEEKS_TO_CLOSE.yearEarlier.median} weeks a year earlier. This includes claims settled or withdrawn before a hearing. The Ministry of Justice advises caution when comparing periods.
                  </p>
                </div>
                <div className="mt-4 text-[12px] font-sans font-medium text-muted">
                  Source: MoJ Tribunal Statistics Quarterly
                </div>
              </div>

              <div className="md:pl-7 flex flex-col justify-between">
                <div>
                  <h3 className="sc-h3 mb-2">New claims in your region</h3>
                  <p className="sc-body">
                    See how many new single claims each region of Great Britain received in the latest quarter. Covers claims on the newer case system only.
                  </p>
                </div>
                <div className="mt-4 text-[12px] font-sans font-medium text-muted">
                  Source: HMCTS management information
                </div>
              </div>
            </div>

            <div className="bg-paper-2 border border-rule rounded-xl p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
              <div className="flex flex-col gap-1.5 text-center sm:text-left">
                <span className="sc-h3">
                  See the full tribunal backlog figures
                </span>
                <span className="text-[14px] leading-relaxed text-muted">
                  Free tracker using published MoJ data. No login or email required.
                </span>
              </div>
              <Link
                href="/tribunal-backlog-tracker/"
                className="btn-ghost whitespace-nowrap w-full sm:w-auto px-6 py-3 min-h-[44px]"
              >
                Open Tribunal Backlog Tracker →
              </Link>
            </div>
          </div>
        </section>

        {/* ── TRUST ─────────────────────────────────────────────── */}
        <section id="about" className="py-section bg-card border-b border-rule">
          <div className="sc-container">
            <div className="grid grid-cols-1 gap-10 md:gap-20 lg:grid-cols-[1fr_1.05fr]">
              <div className="flex flex-col gap-3.5">
                <h2 className="sc-section-h2">Built for the employee. Not the employer.</h2>
                <p className="sc-lead">
                  Most settlement calculators online are built by one law firm trying to win your case. Ours is independent. Firms we work with pay a fixed introducer fee to receive your case summary when you ask for a callback, in line with SRA Rule 5.1. Every solicitor we connect you with is independent and SRA-regulated.
                </p>
              </div>

              <div className="flex flex-col">
                {TRUST.map((it, i) => (
                  <div
                    key={i}
                    className="grid gap-4 py-5 border-b border-rule items-start"
                    style={{ gridTemplateColumns: '28px 1fr' }}
                  >
                    <div className="w-7 h-7 rounded-full bg-ink flex items-center justify-center text-white flex-shrink-0 mt-0.5">
                      <Check />
                    </div>
                    <div>
                      <div className="sc-h3">{it.t}</div>
                      <div className="sc-body mt-1">{it.d}</div>
                    </div>
                  </div>
                ))}
                <div className="pt-7">
                  <Link href={ctaHref} className="btn-accent w-full sm:w-auto sm:self-start min-h-[48px]">{ctaLabel}</Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── FAQ ───────────────────────────────────────────────── */}
        <section className="py-section bg-paper">
          <div className="sc-container">
            <div className="grid grid-cols-1 gap-10 md:gap-20 lg:grid-cols-[1fr_1.4fr]">
              <div className="flex flex-col gap-3.5">
                <h2 className="sc-section-h2">What you may want to check first.</h2>
                <p className="sc-lead">Clear answers before you calculate your estimate.</p>

                <div className="mt-4 p-6 rounded-xl border border-rule bg-card flex flex-col gap-3">
                  <div className="sc-h3">
                    Need guidance on your specific situation?
                  </div>
                  <p className="sc-body">
                    Every settlement agreement is unique. Explore our in-depth guides on negotiation, ACAS codes, and redundancy, or have your draft clauses reviewed by an independent specialist.
                  </p>
                  <div className="pt-1 flex flex-col gap-1">
                    <Link
                      href="/guides/"
                      className="inline-flex items-center min-h-[44px] py-2 text-[15px] font-semibold text-coral-ink hover:text-ink underline underline-offset-2 transition-colors"
                    >
                      Browse settlement agreement guides →
                    </Link>
                    <Link
                      href="/settlement-agreement-review/"
                      className="inline-flex items-center min-h-[44px] py-2 text-[15px] font-semibold text-coral-ink hover:text-ink underline underline-offset-2 transition-colors"
                    >
                      Review draft agreement clauses →
                    </Link>
                  </div>
                </div>
              </div>
              <FaqAccordion faqs={faqItems} />
            </div>
          </div>
        </section>

        {/* ── STATUTORY RATES TABLE ─────────────────────────────── */}
        {statutoryRows.length > 0 && (
          <section className="py-section bg-paper-2 border-y border-rule">
            <div className="sc-container">
              <div className="flex flex-col gap-3.5 max-w-[640px] mb-10">
                <h2 className="sc-section-h2">UK redundancy pay cap: 2025/26 vs 2026/27</h2>
                <p className="sc-lead">Updated every April. The calculator always uses the current rates.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <caption className="sr-only">UK statutory redundancy and settlement figures compared across 2025/26 and 2026/27 tax years</caption>
                  <thead>
                    <tr className="border-b border-rule">
                      <th className="text-left py-3 pr-3 sm:pr-6 font-medium text-ink text-[13px]">Figure</th>
                      <th className="text-right py-3 px-2 sm:px-4 font-medium text-muted text-[13px] whitespace-nowrap">2025/26</th>
                      <th className="text-right py-3 pl-2 sm:pl-4 font-medium text-ink text-[13px] whitespace-nowrap">2026/27</th>
                    </tr>
                  </thead>
                  <tbody>
                    {statutoryRows.map((row, i) => (
                      <tr key={i} className="border-b border-rule last:border-0">
                        <td className="py-3 pr-3 sm:pr-6 text-ink text-[14px] leading-snug">{row.label}</td>
                        <td className="py-3 px-2 sm:px-4 text-right text-muted tabular-nums text-[14px] whitespace-nowrap">{row.y2425}</td>
                        <td className="py-3 pl-2 sm:pl-4 text-right font-medium text-ink tabular-nums text-[14px] whitespace-nowrap">{row.y2526}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[14px] leading-[1.55] text-muted mt-5">
                Sources:{' '}
                <a
                  href="https://www.legislation.gov.uk/ukpga/1996/18/section/227"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-coral transition-colors"
                >
                  ERA 1996 s.227
                </a>{' '}
                (GB cap), ERO(NI) 1996 (NI cap),{' '}
                <a
                  href="https://www.legislation.gov.uk/ukpga/2003/1/section/403"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-coral transition-colors"
                >
                  ITEPA 2003 s.403
                </a>{' '}
                (£30,000 threshold). Figures effective 6 April 2026.
              </p>
              <p className="text-[14px] leading-[1.55] text-muted-2 mt-1.5">
                Figures reflect the{' '}
                <a
                  href="https://www.legislation.gov.uk/uksi/2026/310/contents/made"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-coral transition-colors"
                >
                  Employment Rights (Increase of Limits) Order 2026 (SI 2026/310)
                </a>{' '}
                and Employment Rights (Increase of Limits) Order (Northern Ireland) 2026 (SR 2026/57), in force from 6 April 2026. Last reviewed: May 2026.
              </p>

              {/* Explore statutory tools strip */}
              <div className="mt-8 pt-6 border-t border-rule flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <span className="text-[14px] font-semibold text-ink uppercase tracking-wider">
                  Explore statutory compensation tools:
                </span>
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-1 sm:gap-3">
                  <Link
                    href="/redundancy-calculator/"
                    className="inline-flex items-center min-h-[44px] sm:min-h-0 py-2 sm:py-0 text-[15px] sm:text-[14px] text-coral-ink hover:underline font-medium"
                  >
                    Redundancy Calculator →
                  </Link>
                  <span className="text-muted/40 hidden sm:inline">·</span>
                  <Link
                    href="/unfair-dismissal-calculator/"
                    className="inline-flex items-center min-h-[44px] sm:min-h-0 py-2 sm:py-0 text-[15px] sm:text-[14px] text-coral-ink hover:underline font-medium"
                  >
                    Unfair Dismissal Calculator →
                  </Link>
                  <span className="text-muted/40 hidden sm:inline">·</span>
                  <Link
                    href="/tribunal-backlog-tracker/"
                    className="inline-flex items-center min-h-[44px] sm:min-h-0 py-2 sm:py-0 text-[15px] sm:text-[14px] text-coral-ink hover:underline font-medium"
                  >
                    Tribunal Backlog Tracker →
                  </Link>
                  <span className="text-muted/40 hidden sm:inline">·</span>
                  <Link
                    href="/get-matched/"
                    className="inline-flex items-center min-h-[44px] sm:min-h-0 py-2 sm:py-0 text-[15px] sm:text-[14px] text-coral-ink hover:underline font-medium"
                  >
                    Find a Solicitor →
                  </Link>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ── RELATED GUIDES (per-page contextual internal links) ── */}
        {pageLinks.length > 0 && (
          <section className="py-10 bg-paper border-y border-rule">
            <div className="sc-container">
              <h2 className="font-serif text-[20px] font-semibold text-ink m-0 mb-4">Calculators and guides</h2>

              {/* Mobile: compact 5-row scannable list + progressive disclosure for remaining links */}
              <div className="sm:hidden">
                <ul className="divide-y divide-rule border-y border-rule">
                  {pageLinks.slice(0, 5).map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        className="flex items-center justify-between gap-3 min-h-[48px] py-3 text-[15px] font-medium text-ink hover:text-coral transition-colors no-underline"
                      >
                        <span>{link.label}</span>
                        <span className="text-coral shrink-0" aria-hidden="true">→</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                {pageLinks.length > 5 && (
                  <details className="group mt-3">
                    <summary className="list-none cursor-pointer inline-flex items-center gap-2 min-h-[44px] py-2 text-[14px] font-semibold text-coral-ink select-none">
                      <span>Show all {pageLinks.length} calculators &amp; guides</span>
                      <span className="transition-transform duration-150 group-open:rotate-180" aria-hidden="true">▾</span>
                    </summary>
                    <ul className="divide-y divide-rule border-t border-rule mt-1">
                      {pageLinks.slice(5).map((link) => (
                        <li key={link.href}>
                          <Link
                            href={link.href}
                            className="flex items-center justify-between gap-3 min-h-[48px] py-3 text-[15px] font-medium text-ink hover:text-coral transition-colors no-underline"
                          >
                            <span>{link.label}</span>
                            <span className="text-coral shrink-0" aria-hidden="true">→</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>

              {/* Desktop / Tablet: 3-column editorial directory */}
              <ul className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8 list-none p-0 m-0">
                {pageLinks.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="flex items-center justify-between gap-2 border-b border-rule py-3 text-[14px] font-medium text-ink hover:text-coral-ink transition-colors duration-[160ms] no-underline"
                    >
                      <span>{link.label}</span>
                      <span className="text-coral-ink shrink-0" aria-hidden="true">→</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {/* ── CTA BANNER ────────────────────────────────────────── */}
        <section
          className="relative overflow-hidden py-16 md:py-[88px]"
          style={{ background: '#0B1F3A' }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background: 'radial-gradient(ellipse 36% 80% at 90% 50%, rgba(217,96,59,0.18) 0%, transparent 70%)',
            }}
          />
          <div className="sc-container relative">
            <div className="flex flex-col gap-8 md:flex-row md:items-center md:justify-between md:gap-10">
              <div>
                <h2 className="sc-section-h2 text-white" style={{ maxWidth: '20ch' }}>Check where your opening offer stands.</h2>
                <p className="sc-lead mt-3" style={{ color: 'rgba(247,244,238,0.78)', maxWidth: '46ch' }}>
                  Check your offer against the UK rules and see what you keep after tax, in about 60 seconds. No email required.
                </p>
              </div>
              <Link href={ctaHref} className="btn-accent whitespace-nowrap w-full sm:w-auto sm:self-start md:self-auto min-h-[48px]">
                {ctaLabel}
              </Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}
