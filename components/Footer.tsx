import Link from 'next/link'
import CookieSettingsButton from '@/components/CookieSettingsButton'

export default function Footer() {
  return (
    <footer className="bg-ink text-white/[0.78]">
      <div className="sc-container pt-20 pb-10">
        <div className="grid grid-cols-[1.4fr_1fr_1fr_1fr_1fr] gap-8 max-[900px]:grid-cols-3 max-[520px]:grid-cols-1">
          {/* Brand */}
          <div>
            <div className="font-serif text-[22px] font-420 tracking-[-0.01em] mb-3">
              <span className="text-coral-onDark">Settlement</span>
              <span className="text-white">Check</span>
            </div>
            <p className="text-[14px] leading-[1.6] max-w-[34ch]">
              Independent settlement agreement calculator and solicitor matching for UK employees. Standard employer fee contributions apply upon agreement completion.
            </p>
            <p className="text-[12px] text-white/55 mt-6 max-w-[38ch] leading-[1.6]">
              SettlementCheck is an independent technology platform and introducer, not a law firm, and is not affiliated with ACAS or GOV.UK. We do not provide legal or tax advice. Legal fee contributions are a commercial standard, capped, and conditional on completion. Panel solicitors are independently SRA-regulated.{' '}
              <Link href="/disclaimer/" className="underline hover:text-white transition-colors">
                Full legal disclaimer
              </Link>
              .
            </p>
          </div>

          {/* Calculators */}
          <div>
            <h4 className="text-white text-[12px] font-sans font-medium tracking-[0.14em] uppercase mb-4">Calculators</h4>
            <ul className="flex flex-col gap-2.5 text-[14px]">
              {[
                { href: '/calculators/', label: 'All calculators' },
                { href: '/calculator/', label: 'Settlement Agreement Calculator' },
                { href: '/redundancy-calculator/', label: 'Redundancy Calculator' },
                { href: '/unfair-dismissal-calculator/', label: 'Unfair Dismissal Calculator' },
                { href: '/constructive-dismissal-calculator/', label: 'Constructive Dismissal Calculator' },
                { href: '/settlement-agreement-tax-calculator/', label: 'Settlement Tax Calculator' },
                { href: '/settlement-agreement-review/', label: 'Settlement Agreement Review' },
                { href: '/protective-award-calculator/', label: 'Protective Award Calculator' },
                { href: '/pip-settlement-calculator/', label: 'PIP Settlement Calculator' },
                { href: '/penp-calculator/', label: 'PENP Tax Calculator' },
                { href: '/tribunal-backlog-tracker/', label: 'Tribunal Backlog Tracker' },
              ].map(l => (
                <li key={l.href}>
                  <Link href={l.href} className="hover:text-white transition-colors duration-[160ms]">{l.label}</Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Guides */}
          <div>
            <h4 className="text-white text-[12px] font-sans font-medium tracking-[0.14em] uppercase mb-4">Guides</h4>
            <ul className="flex flex-col gap-2.5 text-[14px]">
              {[
                { href: '/guides/', label: 'All guides' },
                { href: '/guides/how-to-negotiate-a-settlement-agreement/', label: 'How to negotiate a settlement' },
                { href: '/guides/employer-recommended-solicitor/', label: "Do I have to use my employer's solicitor?" },
                { href: '/guides/pressured-to-sign/', label: 'Pressured to sign quickly?' },
                { href: '/redundancy/', label: 'Sector Redundancy Hub' },
                { href: '/statutory-rates-history/', label: 'Statutory Rates History (2000-2026)' },
                { href: '/reports/uk-settlement-index-2026/', label: 'UK Settlement Index 2026' },
                { href: '/how-it-works/', label: 'How it works' },
              ].map(l => (
                <li key={l.href}>
                  <Link href={l.href} className="hover:text-white transition-colors duration-[160ms]">{l.label}</Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Solicitors & Partners */}
          <div>
            <h4 className="text-white text-[12px] font-sans font-medium tracking-[0.14em] uppercase mb-4">Solicitors &amp; Partners</h4>
            <ul className="flex flex-col gap-2.5 text-[14px]">
              {[
                { href: '/get-matched/', label: 'Find a solicitor' },
                { href: '/for-solicitors/', label: 'For solicitors' },
                { href: '/for-employers/', label: 'For employers' },
                { href: '/for-solicitors/#how-it-works', label: 'How it works for firms' },
                { href: '/portal/', label: 'Partner portal', nofollow: true },
                { href: '/for-solicitors/#contact', label: 'Contact us' },
              ].map(l => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    rel={'nofollow' in l && l.nofollow ? 'nofollow' : undefined}
                    className="hover:text-white transition-colors duration-[160ms]"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Legal */}
          <div>
            <h4 className="text-white text-[12px] font-sans font-medium tracking-[0.14em] uppercase mb-4">Legal</h4>
            <ul className="flex flex-col gap-2.5 text-[14px]">
              {[
                { href: '/regulatory-framework/', label: 'Regulatory Framework' },
                { href: '/privacy/', label: 'Privacy policy' },
                { href: '/terms/', label: 'Terms of use' },
                { href: '/disclaimer/', label: 'Disclaimer' },
                { href: '/sitemap/', label: 'HTML Sitemap' },
                { href: '/sitemap.xml', label: 'XML Sitemap' },
              ].map(l => (
                <li key={l.href}>
                  <Link href={l.href} className="hover:text-white transition-colors duration-[160ms]">{l.label}</Link>
                </li>
              ))}
              <li>
                <CookieSettingsButton />
              </li>
            </ul>
          </div>
        </div>

        {/* Rule */}
        <hr className="border-0 border-t border-white/10 my-12" />

        {/* Bottom bar */}
        <div className="flex items-center justify-between gap-4 text-[12px] text-white/55 flex-wrap">
          <span>
            © 2026 SettlementCheck.co.uk · Operated by{' '}
            <a
              href="https://digitallyswift.com"
              target="_blank"
              rel="noopener"
              className="text-white/70 hover:text-white underline underline-offset-2 transition-colors duration-[160ms]"
            >
              Digitally Swift
            </a>
          </span>
          <span>settlementcheck.co.uk</span>
        </div>
        <p className="mt-4 text-[12px] leading-relaxed text-white/55">
          SettlementCheck is a trading name of Digitally Swift Ltd. Registered in England and Wales, company number 16673186.
          Registered office: Suite A, 82 James Carter Road, Bury St. Edmunds, IP28 7DE.
        </p>
      </div>
    </footer>
  )
}
