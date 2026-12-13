/**
 * Live Page Reader Skill
 * Deterministically reads Next.js App Router `page.tsx` files under `app/`
 * and extracts live metadata, headings, existing FAQ questions, noindex status,
 * and a concise body copy summary so SEO agents never repeat existing FAQs
 * or contradict live page content.
 */

import fs from 'fs';
import path from 'path';
import { AIToolDefinition } from '@/lib/ai/types';
import { loadPublishedGuideRegistryEntries } from '@/lib/guides-registry';
import { normalizeCanonicalPath } from '../guardrails/seo-blast-radius-guard';
import { LivePageSnapshot, SiteTopicIndexEntry } from '../types';

function decodeHtmlAndJsxEntities(input: string): string {
  return input
    .replace(/\\'/g, "'")
    .replace(/\\"/g, '"')
    .replace(/\\`/g, '`')
    .replace(/\\n/g, ' ')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&quot;|&#34;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&pound;/g, '£')
    .replace(/&nbsp;/g, ' ')
    .replace(/\{' '\}|\{" "\}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripJsxToText(raw: string): string {
  const withoutComments = raw.replace(/\{\/\*[\s\S]*?\*\/\}/g, ' ');
  const withoutTags = withoutComments.replace(/<[^>]+>/g, ' ');
  // Strip common JSX expression wrappers while preserving quoted string literals inside them
  const withoutSimpleExpr = withoutTags.replace(/\{\s*(['"`])((?:\\.|(?!\1)[\s\S])*?)\1\s*\}/g, '$2');
  const withoutRemainingExpr = withoutSimpleExpr.replace(/\{[^{}]*\}/g, ' ');
  return decodeHtmlAndJsxEntities(withoutRemainingExpr);
}

function extractMetadataBlock(source: string): string {
  const staticMatch = source.match(
    /(?:const\s+STATIC_METADATA|export\s+const\s+metadata)\s*(?::\s*Metadata)?\s*=\s*\{([\s\S]*?)\n\}/
  );
  if (staticMatch) {
    // Exclude nested openGraph / twitter sub-blocks when scanning top-level title/description
    return staticMatch[1].split(/\b(?:openGraph|twitter)\s*:/)[0];
  }
  return source.split(/\b(?:openGraph|twitter|JSON_LD)\b/)[0];
}

function extractMetadataTitle(metadataBlock: string): string | null {
  const nestedMatch = metadataBlock.match(
    /title\s*:\s*\{\s*(?:absolute|default)\s*:\s*(['"`])((?:\\.|(?!\1)[\s\S])*?)\1/
  );
  if (nestedMatch?.[2]) {
    return decodeHtmlAndJsxEntities(nestedMatch[2]);
  }
  const directMatch = metadataBlock.match(
    /\btitle\s*:\s*(['"`])((?:\\.|(?!\1)[\s\S])*?)\1/
  );
  if (directMatch?.[2]) {
    return decodeHtmlAndJsxEntities(directMatch[2]);
  }
  return null;
}

function extractMetadataDescription(metadataBlock: string): string | null {
  const match = metadataBlock.match(
    /\bdescription\s*:\s*(['"`])((?:\\.|(?!\1)[\s\S])*?)\1/
  );
  return match?.[2] ? decodeHtmlAndJsxEntities(match[2]) : null;
}

function detectNoIndex(source: string): boolean {
  const robotsObjectNoIndex = /robots\s*:\s*\{[^}]*index\s*:\s*false/i.test(source);
  const robotsStringNoIndex = /robots\s*:\s*['"][^'"]*noindex[^'"]*['"]/i.test(source);
  return robotsObjectNoIndex || robotsStringNoIndex;
}

function extractH1(source: string): string | null {
  const match = source.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  if (!match?.[1]) return null;
  const cleaned = stripJsxToText(match[1]);
  return cleaned || null;
}

function extractH2Headings(source: string): string[] {
  const seen = new Set<string>();
  const headings: string[] = [];
  const regex = /<h2\b[^>]*>([\s\S]*?)<\/h2>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(source)) !== null) {
    const cleaned = stripJsxToText(match[1]);
    if (cleaned) {
      const key = cleaned.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        headings.push(cleaned);
      }
    }
  }
  return headings;
}

function extractFaqQuestions(source: string): string[] {
  const seen = new Set<string>();
  const questions: string[] = [];

  const addQuestion = (raw: string): void => {
    const cleaned = decodeHtmlAndJsxEntities(raw);
    if (cleaned.length < 8) return;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      questions.push(cleaned);
    }
  };

  // 1. FAQS / faq array objects: { q: '...', a: '...' } or { question: '...', answer: '...' }
  const propRegex = /(?:^|[{,\s])(?:q|question)\s*:\s*(['"`])((?:\\.|(?!\1)[\s\S])*?)\1/gm;
  let match: RegExpExecArray | null;
  while ((match = propRegex.exec(source)) !== null) {
    addQuestion(match[2]);
  }

  // 2. JSON-LD Question blocks: '@type': 'Question', name: '...'
  const jsonLdQuestionRegex =
    /['"]@type['"]\s*:\s*['"]Question['"][\s\S]{0,200}?\bname\s*:\s*(['"`])((?:\\.|(?!\1)[\s\S])*?)\1/g;
  while ((match = jsonLdQuestionRegex.exec(source)) !== null) {
    addQuestion(match[2]);
  }

  // 3. Native HTML <summary>...</summary> FAQ accordions
  const summaryRegex = /<summary\b[^>]*>([\s\S]*?)<\/summary>/gi;
  while ((match = summaryRegex.exec(source)) !== null) {
    const text = stripJsxToText(match[1]);
    if (text) addQuestion(text);
  }

  return questions;
}

function extractBodyCopySummary(source: string): { summary: string; wordCount: number } {
  const paragraphs: string[] = [];
  const pRegex = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
  let match: RegExpExecArray | null;

  while ((match = pRegex.exec(source)) !== null) {
    const cleaned = stripJsxToText(match[1]);
    if (cleaned.length >= 25) {
      paragraphs.push(cleaned);
    }
  }

  const fullBody = paragraphs.join(' ').replace(/\s+/g, ' ').trim();
  const words = fullBody ? fullBody.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;

  if (!fullBody) {
    return { summary: '', wordCount: 0 };
  }

  const maxChars = 600;
  if (fullBody.length <= maxChars) {
    return { summary: fullBody, wordCount };
  }

  const truncated = fullBody.slice(0, maxChars);
  const lastSpace = truncated.lastIndexOf(' ');
  const summary = (lastSpace > 400 ? truncated.slice(0, lastSpace) : truncated).trim() + '...';
  return { summary, wordCount };
}

function buildMissingSnapshot(canonicalRoute: string, filePath: string): LivePageSnapshot {
  return {
    canonicalRoute,
    filePath,
    exists: false,
    isNoIndex: false,
    title: null,
    description: null,
    h1: null,
    h2Headings: [],
    existingFaqQuestions: [],
    bodyCopySummary: '',
    extractedWordCount: 0,
  };
}

/**
 * Safely reads a Next.js App Router `page.tsx` file for a canonical route or full URL
 * and extracts live metadata, headings, FAQ questions, and body copy summary.
 */
export function readLivePage(
  urlOrRoute: string,
  options?: { appRoot?: string }
): LivePageSnapshot {
  const appRoot = path.resolve(options?.appRoot || path.resolve(process.cwd(), 'app'));
  const rawInput = (urlOrRoute || '').trim();

  // Reject path-traversal attempts before normalization
  if (
    !rawInput ||
    rawInput.includes('..') ||
    rawInput.includes('\\') ||
    rawInput.includes('\0')
  ) {
    const fallbackRoute = rawInput.startsWith('/') ? rawInput : '/';
    return buildMissingSnapshot(fallbackRoute, path.join(appRoot, 'page.tsx'));
  }

  let pathnamePart = rawInput;
  if (rawInput.startsWith('http://') || rawInput.startsWith('https://')) {
    try {
      pathnamePart = new URL(rawInput).pathname;
    } catch {
      return buildMissingSnapshot('/', path.join(appRoot, 'page.tsx'));
    }
  }

  if (pathnamePart.includes('..') || pathnamePart.includes('\\') || pathnamePart.includes('\0')) {
    return buildMissingSnapshot('/', path.join(appRoot, 'page.tsx'));
  }

  const canonicalRoute = normalizeCanonicalPath(pathnamePart);
  const segments = canonicalRoute.split('/').filter(Boolean);
  if (segments.some(seg => seg === '.' || seg === '..' || seg.includes('\\'))) {
    return buildMissingSnapshot(canonicalRoute, path.join(appRoot, 'page.tsx'));
  }

  const targetFilePath =
    segments.length === 0
      ? path.join(appRoot, 'page.tsx')
      : path.join(appRoot, ...segments, 'page.tsx');

  const resolvedTarget = path.resolve(targetFilePath);
  const resolvedRootPrefix = appRoot.endsWith(path.sep) ? appRoot : `${appRoot}${path.sep}`;
  if (!resolvedTarget.startsWith(resolvedRootPrefix)) {
    return buildMissingSnapshot(canonicalRoute, resolvedTarget);
  }

  if (!fs.existsSync(resolvedTarget)) {
    return buildMissingSnapshot(canonicalRoute, resolvedTarget);
  }

  try {
    const source = fs.readFileSync(resolvedTarget, 'utf-8');
    const metadataBlock = extractMetadataBlock(source);
    const { summary, wordCount } = extractBodyCopySummary(source);

    return {
      canonicalRoute,
      filePath: resolvedTarget,
      exists: true,
      isNoIndex: detectNoIndex(source),
      title: extractMetadataTitle(metadataBlock),
      description: extractMetadataDescription(metadataBlock),
      h1: extractH1(source),
      h2Headings: extractH2Headings(source),
      existingFaqQuestions: extractFaqQuestions(source),
      bodyCopySummary: summary,
      extractedWordCount: wordCount,
    };
  } catch {
    return buildMissingSnapshot(canonicalRoute, resolvedTarget);
  }
}

export const livePageReaderTool: AIToolDefinition = {
  name: 'read_live_page',
  description:
    'Safely reads a live Next.js App Router page.tsx under app/ and extracts its existing title, description, H1, H2 headings, FAQ questions, noindex status, and body copy summary.',
  parameters: {
    type: 'object',
    properties: {
      urlOrRoute: {
        type: 'string',
        description: 'Canonical route or full URL (e.g. "/calculator/" or "https://settlementcheck.co.uk/guides/tax-free-settlement-30000/")',
      },
    },
    required: ['urlOrRoute'],
  },
  execute: async (args) => {
    const snapshot = readLivePage(String(args.urlOrRoute || '/'));
    return snapshot as unknown as Record<string, unknown>;
  },
};

const IGNORED_APP_SEGMENTS = new Set(['api', 'admin', 'partner', 'preview', 'test']);

/**
 * Bundled canonical route fallback for Vercel serverless functions where `app/`
 * TSX source files are compiled into `.next/` and not readable via `fs.readdirSync`.
 */
const SERVERLESS_ROUTE_FALLBACK: string[] = [
  '/',
  '/calculators/',
  '/calculator/',
  '/settlement-agreement-review/',
  '/redundancy/',
  '/redundancy-calculator/',
  '/unfair-dismissal-calculator/',
  '/constructive-dismissal-calculator/',
  '/settlement-agreement-tax-calculator/',
  '/protective-award-calculator/',
  '/pip-settlement-calculator/',
  '/penp-calculator/',
  '/nhs-mars-calculator/',
  '/tupe-redundancy-calculator/',
  '/ill-health-dismissal-calculator/',
  '/executive-settlement-calculator/',
  '/harassment-discrimination-calculator/',
  '/negotiate-settlement-calculator/',
  '/statutory-rates-history/',
  '/tribunal-backlog-tracker/',
  '/how-it-works/',
  '/guides/',
  '/guides/acas-statutory-timeline/',
  '/guides/home-insurance-legal-cover-settlement-agreement/',
  '/guides/settlement-agreement-after-grievance/',
  '/guides/settlement-agreement-time-limits/',
  '/guides/how-long-does-a-settlement-agreement-take/',
  '/guides/settlement-agreement-reference/',
  '/guides/settlement-agreement-restrictive-covenants/',
  '/guides/settlement-agreement-how-much/',
  '/guides/compromise-agreement-calculator-uk/',
  '/guides/protected-conversations-without-prejudice/',
  '/guides/settlement-agreement-sick-leave/',
  '/guides/settlement-agreement-instead-of-pip/',
  '/guides/unfair-dismissal-settlement-agreements/',
  '/guides/whistleblowing-settlement-agreements/',
  '/guides/maternity-redundancy-settlement-agreement/',
  '/guides/discrimination-settlement-agreements/',
  '/guides/constructive-dismissal-settlement-agreements/',
  '/guides/nhs-settlement-agreements/',
  '/guides/settlement-agreement-vs-tribunal-claim/',
  '/guides/average-settlement-agreement-payout-uk/',
  '/guides/how-to-negotiate-a-settlement-agreement/',
  '/guides/employer-recommended-solicitor/',
  '/guides/pressured-to-sign/',
  '/guides/what-happens-if-you-do-not-sign/',
  '/guides/can-an-employer-withdraw-a-settlement-agreement/',
  '/guides/tax-free-settlement-30000/',
  '/guides/redundancy-pay-cap-2026/',
  '/guides/pilon-tax-treatment-2026/',
  '/guides/settlement-agreement-acas-calculations/',
  '/guides/fair-work-agency/',
  '/guides/executive-settlement-agreements/',
  '/guides/hmrc-tax-return-declaration/',
  '/guides/redundancy-vs-settlement-agreement/',
  '/guides/acas-early-conciliation-timeline/',
  '/guides/is-my-settlement-offer-fair/',
  '/guides/what-is-a-fair-settlement-agreement/',
  '/guides/protective-award/',
  '/guides/employment-tribunal-average-awards-uk/',
  '/reports/uk-settlement-index-2026/',
  '/for-solicitors/',
  '/for-employers/',
  '/regulatory-framework/',
  '/privacy/',
  '/terms/',
  '/disclaimer/',
  '/sitemap/',
];

function getServerlessFallbackRoutes(): string[] {
  const dynamicRoutes = loadPublishedGuideRegistryEntries().map((g) => normalizeCanonicalPath(g.href));
  return Array.from(new Set([...SERVERLESS_ROUTE_FALLBACK, ...dynamicRoutes])).sort();
}

/**
 * Recursively discovers all public Next.js App Router routes under `app/`
 * (excluding API routes, dynamic `[param]` segments, and private/admin folders).
 * Falls back to bundled canonical routes on serverless runtimes where `app/` is compiled.
 */
export function listAllLiveRoutes(options?: { appRoot?: string }): string[] {
  const appRoot = path.resolve(options?.appRoot || path.resolve(process.cwd(), 'app'));
  if (!fs.existsSync(appRoot)) {
    return options?.appRoot ? [] : getServerlessFallbackRoutes();
  }

  const routes: string[] = [];

  const walk = (dir: string, segments: string[]): void => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isFile() && entry.name === 'page.tsx') {
        const route = segments.length === 0 ? '/' : `/${segments.join('/')}/`;
        routes.push(normalizeCanonicalPath(route));
      } else if (entry.isDirectory()) {
        const name = entry.name;
        if (
          name.startsWith('_') ||
          name.startsWith('(') ||
          name.startsWith('[') ||
          IGNORED_APP_SEGMENTS.has(name)
        ) {
          continue;
        }
        walk(path.join(dir, name), [...segments, name]);
      }
    }
  };

  walk(appRoot, []);
  if (routes.length === 0 && !options?.appRoot) {
    return getServerlessFallbackRoutes();
  }
  return routes.sort();
}

function classifyRouteCategory(route: string): SiteTopicIndexEntry['category'] {
  if (route.startsWith('/guides/') && route !== '/guides/') return 'guide';
  if (route.includes('calculator')) return 'calculator';
  if (route === '/' || route === '/guides/' || route === '/settlement-agreement-review/') {
    return 'core';
  }
  return 'other';
}

/**
 * Builds a deterministic index of every live public page on SettlementCheck
 * for Graph 2 duplicate/cannibalisation prevention and Graph 1 route-fit scoring.
 */
export function buildSiteTopicIndex(options?: { appRoot?: string }): SiteTopicIndexEntry[] {
  const routes = listAllLiveRoutes(options);
  const index: SiteTopicIndexEntry[] = [];
  const dynamicByRoute = new Map(
    loadPublishedGuideRegistryEntries().map((g) => [normalizeCanonicalPath(g.href), g])
  );

  for (const route of routes) {
    const snap = readLivePage(route, options);
    const segments = route.split('/').filter(Boolean);
    const slug = segments[segments.length - 1] || 'home';

    if (snap.exists) {
      index.push({
        canonicalRoute: snap.canonicalRoute,
        slug,
        category: classifyRouteCategory(snap.canonicalRoute),
        title: snap.title,
        h1: snap.h1,
        h2Headings: snap.h2Headings,
        existingFaqQuestions: snap.existingFaqQuestions,
        isNoIndex: snap.isNoIndex,
      });
    } else if (!options?.appRoot) {
      // Serverless fallback: synthesise lightweight metadata from slug + dynamic registry
      const reg = dynamicByRoute.get(route);
      const readableTitle =
        reg?.title ||
        slug
          .split('-')
          .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
          .join(' ');
      index.push({
        canonicalRoute: route,
        slug,
        category: classifyRouteCategory(route),
        title: readableTitle,
        h1: readableTitle,
        h2Headings: [],
        existingFaqQuestions: [],
        isNoIndex: false,
      });
    }
  }

  return index;
}
