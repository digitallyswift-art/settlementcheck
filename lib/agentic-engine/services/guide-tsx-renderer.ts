/**
 * Deterministic TSX & File-Per-Guide Registry Renderer
 *
 * Converts a validated `GuideDraftDocument` JSON into:
 * 1. `app/guides/<slug>/page.tsx` — matching SettlementCheck's editorial layout,
 *    Article + FAQPage JSON-LD, Navy/Coral/Off-white design tokens, and trailing-slash links.
 * 2. `data/guides/<slug>.json` — zero-merge-conflict registry entry consumed by
 *    `app/guides/page.tsx` and `app/sitemap.ts`.
 *
 * Zero LLM involvement in TSX syntax generation: eliminates syntax errors,
 * broken imports, or hallucinated Tailwind classes.
 */

import path from 'path';
import type { PublishedGuideRegistryEntry } from '@/lib/guides-registry';
import { SafeFs } from './safe-fs';
import type { GuideDraftDocument } from '../types';

export interface RenderedGuideBundle {
  slug: string;
  canonicalUrl: string;
  pageRelativePath: string;
  registryRelativePath: string;
  draftRelativePath: string;
  pageTsx: string;
  registryJson: string;
  draftJson: string;
  registryEntry: PublishedGuideRegistryEntry;
}

function toPascalComponentName(slug: string): string {
  const pascal = slug
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1).toLowerCase())
    .join('');
  return `${pascal || 'Settlement'}GuidePage`;
}

function escapeLiteral(value: string): string {
  return JSON.stringify(value);
}

function mapEmbeddedToolToDisputeType(
  tool: GuideDraftDocument['embeddedTool'],
  slug = '',
  primaryQuery = ''
): string | undefined {
  switch (tool) {
    case 'redundancy':
      return 'redundancy';
    case 'unfair_dismissal':
      return 'unfair_dismissal';
    default: {
      const hay = `${slug} ${primaryQuery}`.toLowerCase();
      if (hay.includes('redundancy') && !hay.includes('settlement-agreement') && !hay.includes('settlement agreement')) {
        return 'redundancy';
      }
      return undefined;
    }
  }
}

function resolveCalculatorCopy(draft: GuideDraftDocument, disputeType?: string): {
  badge: string;
  title: string;
  subtitle: string;
  ctaText: string;
} {
  if (draft.calculatorCopy?.title && draft.calculatorCopy?.subtitle && draft.calculatorCopy?.ctaText) {
    return {
      badge: draft.calculatorCopy.badge || (disputeType === 'redundancy' ? '2026 Statutory Redundancy Benchmark' : '2026 Statutory Benchmark'),
      title: draft.calculatorCopy.title,
      subtitle: draft.calculatorCopy.subtitle,
      ctaText: draft.calculatorCopy.ctaText,
    };
  }

  if (draft.embeddedTool === 'redundancy' || disputeType === 'redundancy') {
    return {
      badge: '2026 Statutory Redundancy Benchmark',
      title: 'Calculate your 2026 UK statutory redundancy pay',
      subtitle:
        'Check your age-based multiplier against the April 2026 £751/week cap, notice pay tax rules, and the £30,000 tax-free threshold.',
      ctaText: 'Calculate full redundancy & tax breakdown →',
    };
  }

  if (draft.embeddedTool === 'tax') {
    return {
      badge: '2026 UK Termination Tax Check',
      title: 'Estimate your tax-free vs taxable payout under ITEPA 2003',
      subtitle:
        'Separate your £30,000 tax-free termination allowance (s.403) from taxable PILON and notice pay (s.402D).',
      ctaText: 'Run full termination tax calculation →',
    };
  }

  return {
    badge: '2026 Statutory Benchmark',
    title: 'Check your settlement offer against April 2026 UK caps',
    subtitle:
      "Compare your employer's offer against the £751/week statutory cap, notice pay rules, and the £30,000 tax-free threshold.",
    ctaText: 'Run full settlement calculation →',
  };
}

export class GuideTsxRenderer {
  public static readonly SITE_BASE = 'https://settlementcheck.co.uk';

  /**
   * Renders deterministic TSX and registry JSON strings in memory (pure, side-effect free).
   */
  public static renderBundle(draft: GuideDraftDocument): RenderedGuideBundle {
    const cleanSlug = draft.slug.replace(/^\/+|\/+$/g, '');
    const href = `/guides/${cleanSlug}/`;
    const canonicalUrl = `${this.SITE_BASE}${href}`;
    const componentName = toPascalComponentName(cleanSlug);
    const disputeType = mapEmbeddedToolToDisputeType(draft.embeddedTool, cleanSlug, draft.primaryQuery);
    const calcCopy = resolveCalculatorCopy(draft, disputeType);

    const registryEntry: PublishedGuideRegistryEntry = {
      slug: cleanSlug,
      href,
      eyebrow: draft.eyebrow,
      title: draft.title,
      description: draft.metaDescription,
      readTime: draft.readTime,
      datePublished: draft.datePublished,
      archetype: draft.archetype,
      primaryQuery: draft.primaryQuery,
    };

    const relatedItems = draft.internalLinks.map((link) => ({
      href: link.href.endsWith('/') ? link.href : `${link.href}/`,
      title: link.label,
      description: link.context,
      tag: link.href.includes('calculator') ? 'Calculator' : 'UK Guide',
    }));

    const pageTsx = `import type { Metadata } from 'next'
import Link from 'next/link'
import Nav from '@/components/Nav'
import Footer from '@/components/Footer'
import FaqAccordion from '@/components/FaqAccordion'
import EmbeddedCalculatorCard from '@/components/EmbeddedCalculatorCard'
import RelatedArticles from '@/components/RelatedArticles'
import { safeJsonLdStringify } from '@/lib/seo/safe-json-ld'

export const metadata: Metadata = {
  metadataBase: new URL('https://settlementcheck.co.uk'),
  title: ${escapeLiteral(draft.title)},
  description: ${escapeLiteral(draft.metaDescription)},
  alternates: {
    canonical: ${escapeLiteral(canonicalUrl)},
  },
  openGraph: {
    title: ${escapeLiteral(draft.title)},
    description: ${escapeLiteral(draft.metaDescription)},
    url: ${escapeLiteral(canonicalUrl)},
    type: 'article',
    locale: 'en_GB',
    images: [{ url: '/og-image.png', width: 1200, height: 630 }],
  },
  twitter: {
    card: 'summary_large_image',
    title: ${escapeLiteral(draft.title)},
    description: ${escapeLiteral(draft.metaDescription)},
  },
}

const KEY_TAKEAWAYS: string[] = ${JSON.stringify(draft.keyTakeaways, null, 2)}

const SECTIONS: Array<{
  id: string
  heading: string
  paragraphs: string[]
  bullets?: string[]
  calloutTitle?: string
  calloutBody?: string
}> = ${JSON.stringify(draft.sections, null, 2)}

const FAQS: Array<{ q: string; a: string }> = ${JSON.stringify(draft.faqs, null, 2)}

const RELATED_ITEMS = ${JSON.stringify(relatedItems, null, 2)}

const STATUTORY_CITATIONS: Array<{ label: string; url: string }> = ${JSON.stringify(
      draft.statutoryCitations,
      null,
      2
    )}

const faqSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQS.map(({ q, a }) => ({
    '@type': 'Question',
    name: q,
    acceptedAnswer: {
      '@type': 'Answer',
      text: a.replace(/\\[([^\\]]+)\\]\\(\\/[a-z0-9\\-\\/]+\\/?\\)/gi, '$1'),
    },
  })),
}

const articleSchema = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: ${escapeLiteral(draft.h1)},
  url: ${escapeLiteral(canonicalUrl)},
  image: ['https://settlementcheck.co.uk/og-image.png'],
  datePublished: ${escapeLiteral(draft.datePublished)},
  dateModified: ${escapeLiteral(draft.datePublished)},
  author: {
    '@type': 'Organization',
    name: 'SettlementCheck',
    url: 'https://settlementcheck.co.uk',
  },
  publisher: {
    '@type': 'Organization',
    name: 'SettlementCheck',
    url: 'https://settlementcheck.co.uk',
    logo: {
      '@type': 'ImageObject',
      url: 'https://settlementcheck.co.uk/logo.png',
    },
  },
  mainEntityOfPage: {
    '@type': 'WebPage',
    '@id': ${escapeLiteral(canonicalUrl)},
  },
}

function labelFromInternalPath(href: string): string {
  const clean = href.replace(/^\\/+|\\/+$/g, '')
  if (!clean) return 'SettlementCheck'
  if (clean === 'calculator') return 'settlement agreement calculator'
  if (clean === 'calculators') return 'UK settlement calculators'
  const slug = clean.split('/').pop() || clean
  const words = slug.replace(/-/g, ' ')
  return clean.startsWith('guides/') ? words + ' guide' : words
}

function renderProseWithLinks(text: string) {
  const tokenRegex = /\\[([^\\]]+)\\]\\((\\/[a-z0-9\\-/]+\\/?)\\)|(?<![a-zA-Z0-9])(\\/(?:guides\\/[a-z0-9-]+|calculators?|[a-z0-9-]+-calculator|settlement-agreement-review|redundancy|how-it-works)\\/)/g
  const parts: Array<string | { label: string; href: string }> = []
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index))
    }
    if (match[1] && match[2]) {
      const href = match[2].endsWith('/') ? match[2] : match[2] + '/'
      parts.push({ label: match[1], href })
    } else if (match[3]) {
      const href = match[3].endsWith('/') ? match[3] : match[3] + '/'
      parts.push({ label: labelFromInternalPath(href), href })
    }
    lastIndex = tokenRegex.lastIndex
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex))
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

export default function ${componentName}() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(faqSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(articleSchema) }}
      />
      <Nav />
      <main>
        {/* HERO SECTION */}
        <section className="bg-paper pt-14 pb-12 border-b border-rule">
          <div className="max-w-2xl mx-auto px-5">
            <div className="flex items-center gap-2 mb-6">
              <Link
                href="/guides/"
                className="text-xs font-medium text-muted hover:text-ink transition-colors tracking-wide uppercase"
              >
                Guides
              </Link>
              <span className="text-muted text-xs">/</span>
              <span className="text-xs text-ink truncate">{${escapeLiteral(draft.breadcrumbLabel)}}</span>
            </div>
            <p className="sc-eyebrow mb-4" style={{ letterSpacing: '0.10em' }}>
              {${escapeLiteral(draft.eyebrow)}}
            </p>
            <h1 className="sc-h1 mb-4">{${escapeLiteral(draft.h1)}}</h1>
            <p className="sc-lead mb-6">{renderProseWithLinks(${escapeLiteral(draft.answerFirstSummary)})}</p>
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
              <span>${draft.readTime}</span>
              <span>·</span>
              <span>April 2026 UK Statutory Rates</span>
              <span>·</span>
              <span>Updated ${draft.datePublished}</span>
            </div>
          </div>
        </section>

        {/* BODY CONTENT */}
        <article className="bg-white py-12">
          <div className="max-w-2xl mx-auto px-5 space-y-10">
            {/* Key Takeaways Box */}
            <div className="rounded-xl bg-paper border border-rule p-6 space-y-3">
              <h2 className="font-serif text-lg font-medium text-ink">Key UK Legal Takeaways</h2>
              <ul className="space-y-2.5 text-[15px] text-ink/90 leading-relaxed list-disc pl-5">
                {KEY_TAKEAWAYS.map((point, idx) => (
                  <li key={idx}>{renderProseWithLinks(point)}</li>
                ))}
              </ul>
            </div>

            {/* Structured Guide Sections */}
            {SECTIONS.map((section) => (
              <section key={section.id} id={section.id} className="space-y-4">
                <h2 className="sc-section-h2">{section.heading}</h2>
                {section.paragraphs.map((para, pIdx) => (
                  <p key={pIdx} className="sc-body leading-relaxed">
                    {renderProseWithLinks(para)}
                  </p>
                ))}
                {section.bullets && section.bullets.length > 0 && (
                  <ul className="space-y-2 text-[15px] text-ink/90 leading-relaxed list-disc pl-5">
                    {section.bullets.map((bullet, bIdx) => (
                      <li key={bIdx}>{renderProseWithLinks(bullet)}</li>
                    ))}
                  </ul>
                )}
                {section.calloutTitle && section.calloutBody && (
                  <div className="rounded-xl bg-paper border-l-4 border-coral p-5 space-y-1.5">
                    <p className="font-serif text-[16px] font-medium text-ink">
                      {section.calloutTitle}
                    </p>
                    <p className="text-[14px] text-muted leading-relaxed">
                      {renderProseWithLinks(section.calloutBody)}
                    </p>
                  </div>
                )}
              </section>
            ))}

            {/* Embedded Statutory Calculator */}
            ${
              draft.embeddedTool !== 'none'
                ? `<div className="pt-2">
              <EmbeddedCalculatorCard
                badge={${escapeLiteral(calcCopy.badge)}}
                title={${escapeLiteral(calcCopy.title)}}
                subtitle={${escapeLiteral(calcCopy.subtitle)}}
                ${disputeType ? `disputeType={${escapeLiteral(disputeType)}}` : ''}
                ctaText={${escapeLiteral(calcCopy.ctaText)}}
              />
            </div>`
                : ''
            }

            {/* FAQ Section */}
            <section id="faqs" className="space-y-4 pt-4">
              <h2 className="sc-section-h2">Frequently Asked Questions</h2>
              <FaqAccordion faqs={FAQS} />
            </section>

            {/* Statutory Citations */}
            {STATUTORY_CITATIONS.length > 0 && (
              <section className="rounded-xl bg-paper border border-rule p-5 space-y-2.5">
                <h3 className="font-serif text-[16px] font-medium text-ink">
                  UK Statutory &amp; Official Sources
                </h3>
                <ul className="space-y-1.5 text-[13px] text-muted">
                  {STATUTORY_CITATIONS.map((cite, idx) => (
                    <li key={idx}>
                      <a
                        href={cite.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-ink hover:text-coral underline underline-offset-2"
                      >
                        {cite.label}
                      </a>
                    </li>
                  ))}
                </ul>
                <p className="text-[12px] text-muted pt-1 leading-relaxed">
                  General UK employment information only, not regulated legal advice. Under Section
                  203(3) Employment Rights Act 1996, a settlement agreement is only binding once
                  reviewed and certified by an independent relevant adviser.
                </p>
              </section>
            )}

            {/* Related Guides & Calculators */}
            <RelatedArticles items={RELATED_ITEMS} />
          </div>
        </article>
      </main>
      <Footer />
    </>
  )
}
`;

    return {
      slug: cleanSlug,
      canonicalUrl,
      pageRelativePath: `app/guides/${cleanSlug}/page.tsx`,
      registryRelativePath: `data/guides/${cleanSlug}.json`,
      draftRelativePath: `data/guides/${cleanSlug}.draft.json`,
      pageTsx,
      registryJson: JSON.stringify(registryEntry, null, 2) + '\n',
      draftJson: JSON.stringify(draft, null, 2) + '\n',
      registryEntry,
    };
  }

  /**
   * Writes `app/guides/<slug>/page.tsx`, `data/guides/<slug>.json`, and canonical
   * `data/guides/<slug>.draft.json` to disk so future Cockpit revisions never need TSX regex scraping.
   */
  public static writeBundleToDisk(bundle: RenderedGuideBundle, repoRoot: string = process.cwd()): void {
    const pageAbs = path.resolve(repoRoot, bundle.pageRelativePath);
    const registryAbs = path.resolve(repoRoot, bundle.registryRelativePath);
    const draftAbs = path.resolve(repoRoot, bundle.draftRelativePath);
    SafeFs.writeFileSyncSafe(pageAbs, bundle.pageTsx, 'utf-8');
    SafeFs.writeFileSyncSafe(registryAbs, bundle.registryJson, 'utf-8');
    SafeFs.writeFileSyncSafe(draftAbs, bundle.draftJson, 'utf-8');
  }
}
