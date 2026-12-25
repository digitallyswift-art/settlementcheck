import Link from 'next/link'

interface Props {
  jurisdiction?: 'GB' | 'NI'
  headingLevel?: 'h1' | 'h2'
}

const DIRECTORIES = [
  { region: 'England and Wales', name: 'The Law Society', href: 'https://solicitors.lawsociety.org.uk/' },
  { region: 'Scotland', name: 'Law Society of Scotland', href: 'https://www.lawscot.org.uk/find-a-solicitor/' },
  {
    region: 'Northern Ireland',
    name: 'Law Society of Northern Ireland',
    href: 'https://lawsoc-ni.org/using-a-solicitor/find-a-solicitor',
  },
]

/** Points to the official solicitor directories. Collects nothing and recommends no firm. */
export default function FindSolicitorCard({ jurisdiction = 'GB', headingLevel: Heading = 'h2' }: Props) {
  const directories =
    jurisdiction === 'NI' ? [DIRECTORIES[2], DIRECTORIES[0], DIRECTORIES[1]] : DIRECTORIES

  return (
    <section
      id="find-solicitor-card"
      className="bg-white border border-rule rounded-xl overflow-hidden shadow-md scroll-mt-[72px] lg:scroll-mt-[104px]"
    >
      <div className="h-1.5 bg-ink" />
      <div className="p-5 sm:p-6">
        <Heading className="font-serif text-[22px] sm:text-[24px] font-bold text-ink m-0 mb-2 leading-[1.22]">
          Find an employment solicitor
        </Heading>
        <p className="text-[15px] text-muted leading-[1.55] m-0 mb-4">
          You can choose any independent solicitor. These official directories let you search by area and specialism.
        </p>

        <ul className="list-none p-0 m-0 space-y-2.5">
          {directories.map((d) => (
            <li key={d.href}>
              <a
                href={d.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 min-h-[56px] px-4 py-3 rounded-lg border border-rule bg-paper hover:border-coral text-ink no-underline transition-colors"
              >
                <span>
                  <span className="block text-[15px] font-semibold leading-snug">{d.region}</span>
                  <span className="block text-[13px] text-muted leading-snug">{d.name}</span>
                </span>
                <span aria-hidden="true" className="text-coral-ink font-semibold">→</span>
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </li>
          ))}
        </ul>

        <div className="mt-4 p-4 rounded-lg bg-paper border border-rule text-[14px] text-ink leading-[1.55]">
          <strong>Have a signing deadline?</strong> A solicitor can tell you what it means for your offer. Employers can
          set deadlines and withdraw offers before they are accepted.
        </div>

        <p className="text-[14px] text-muted leading-[1.55] mt-4 mb-0">
          For free, impartial information, contact{' '}
          {jurisdiction === 'NI' ? (
            <a href="https://www.lra.org.uk/" target="_blank" rel="noopener noreferrer" className="text-ink underline underline-offset-2">
              the Labour Relations Agency
            </a>
          ) : (
            <a href="https://www.acas.org.uk/contact" target="_blank" rel="noopener noreferrer" className="text-ink underline underline-offset-2">
              Acas
            </a>
          )}
          . You can also read{' '}
          <Link href="/guides/employer-recommended-solicitor/" className="text-ink underline underline-offset-2">
            whether you have to use your employer&apos;s solicitor
          </Link>
          .
        </p>

        <p className="text-[13px] text-muted leading-[1.55] mt-4 pt-4 mb-0 border-t border-rule">
          SettlementCheck is not a law firm. We do not introduce you to a solicitor, recommend a firm, or receive a fee
          if you choose one from these directories.
        </p>
      </div>
    </section>
  )
}
