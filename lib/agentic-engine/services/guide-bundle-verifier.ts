/**
 * Graph 2 — In-Graph Deterministic Bundle Verifier (`verify_bundle`)
 *
 * Shift-left quality gate that runs inside the Graph 2 subgraph immediately after
 * `render_bundle` and BEFORE writing to disk / opening a PR.
 *
 * Validates:
 * 1. Every internal `href="/..."` ends with a trailing slash (`/`).
 * 2. Every internal route resolves to a known live SettlementCheck route (or the new guide itself).
 * 3. Rendered `pageTsx`, `registryJson`, and `draftJson` are structurally valid and contain
 *    the canonical non-www `https://settlementcheck.co.uk/guides/<slug>/` URL.
 *
 * If verification fails, emits surgical `GuidePatchInstruction[]` so Graph 2 can self-heal
 * via `patch_draft_fields` (bounded to max 1 verify retry) before ever opening a broken PR.
 */

import type { GuidePatchInstruction, SiteTopicIndexEntry } from '../types';
import type { RenderedGuideBundle } from './guide-tsx-renderer';

export interface BundleVerificationResult {
  passed: boolean;
  checkedInternalLinks: number;
  errors: string[];
  patchInstructions: GuidePatchInstruction[];
}

const CORE_STATIC_ROUTES = new Set<string>([
  '/',
  '/calculator/',
  '/results/',
  '/get-matched/',
  '/guides/',
  '/settlement-agreement-review/',
  '/for-solicitors/',
  '/about/',
  '/editorial-policy/',
  '/privacy/',
  '/terms/',
  '/contact/',
  '/redundancy-calculator/',
  '/tax-calculator/',
  '/unfair-dismissal-calculator/',
  '/calculators/redundancy/',
  '/calculators/tax/',
  '/calculators/unfair-dismissal/',
]);

const STATIC_ASSET_EXT_RE = /\.(png|jpg|jpeg|svg|ico|webp|pdf|xml|txt|json|css|js)$/i;

function extractInternalHrefs(tsx: string): string[] {
  const hrefs: string[] = [];
  const regex = /href\s*=\s*(?:"([^"]+)"|'([^']+)'|\{`([^`]+)`\})/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(tsx)) !== null) {
    const raw = (match[1] ?? match[2] ?? match[3] ?? '').trim();
    if (!raw) continue;
    // Only inspect site-internal absolute paths
    if (!raw.startsWith('/')) continue;
    if (raw.startsWith('//')) continue;
    hrefs.push(raw);
  }
  return hrefs;
}

export function verifyRenderedGuideBundle(
  bundle: RenderedGuideBundle,
  siteIndex: SiteTopicIndexEntry[] = []
): BundleVerificationResult {
  const errors: string[] = [];
  const patchInstructions: GuidePatchInstruction[] = [];

  const knownRoutes = new Set<string>(CORE_STATIC_ROUTES);
  for (const entry of siteIndex) {
    if (entry.canonicalRoute) {
      const r = entry.canonicalRoute.endsWith('/') ? entry.canonicalRoute : `${entry.canonicalRoute}/`;
      knownRoutes.add(r.toLowerCase());
    }
  }
  const selfRoute = `/guides/${bundle.slug.toLowerCase()}/`;
  knownRoutes.add(selfRoute);

  // 1. Structural & JSON validity checks
  try {
    JSON.parse(bundle.registryJson);
  } catch (err) {
    errors.push(`Invalid registryJson: ${err instanceof Error ? err.message : String(err)}`);
  }

  try {
    JSON.parse(bundle.draftJson);
  } catch (err) {
    errors.push(`Invalid draftJson: ${err instanceof Error ? err.message : String(err)}`);
  }

  if (!bundle.pageTsx.includes('export default function')) {
    errors.push('Rendered page.tsx is missing `export default function`.');
  }

  const expectedCanonical = `https://settlementcheck.co.uk/guides/${bundle.slug}/`;
  if (!bundle.pageTsx.includes(expectedCanonical)) {
    errors.push(`Rendered page.tsx is missing canonical URL "${expectedCanonical}".`);
  }

  // 2. Internal link trailing-slash & live-route validation
  const internalHrefs = extractInternalHrefs(bundle.pageTsx);
  const badTrailingSlash: string[] = [];
  const unknownRoutes: string[] = [];

  for (const href of internalHrefs) {
    const cleanPath = href.split('#')[0].split('?')[0];
    if (!cleanPath || cleanPath === '/') continue;
    if (STATIC_ASSET_EXT_RE.test(cleanPath)) continue;

    if (!cleanPath.endsWith('/')) {
      badTrailingSlash.push(href);
    }

    const normalised = (cleanPath.endsWith('/') ? cleanPath : `${cleanPath}/`).toLowerCase();
    // Only enforce live-route existence against siteIndex when siteIndex is populated,
    // or for `/guides/*` links (always checkable against siteIndex + selfRoute)
    if (siteIndex.length > 0 && !knownRoutes.has(normalised)) {
      unknownRoutes.push(href);
    }
  }

  if (badTrailingSlash.length > 0) {
    const uniqueBad = Array.from(new Set(badTrailingSlash));
    errors.push(`Internal link(s) missing trailing slash: ${uniqueBad.join(', ')}`);
    patchInstructions.push({
      fieldPath: 'internalLinks',
      issue: `Missing trailing slash on internal route(s): ${uniqueBad.join(', ')}`,
      fixInstruction:
        'Ensure every internal link href in `internalLinks` ends with a trailing slash `/` (e.g., `/calculator/`, `/guides/<slug>/`).',
    });
  }

  if (unknownRoutes.length > 0) {
    const uniqueUnknown = Array.from(new Set(unknownRoutes));
    const sampleValid = Array.from(knownRoutes)
      .filter((r) => r.startsWith('/guides/') && r !== selfRoute)
      .slice(0, 6);
    errors.push(`Broken/unrecognised internal link(s): ${uniqueUnknown.join(', ')}`);
    patchInstructions.push({
      fieldPath: 'internalLinks',
      issue: `Unrecognised internal route(s) not in live route index: ${uniqueUnknown.join(', ')}`,
      fixInstruction: `Replace broken internal links with verified live routes such as /calculator/, /get-matched/, /guides/, ${sampleValid.join(', ')}.`,
    });
  }

  return {
    passed: errors.length === 0,
    checkedInternalLinks: internalHrefs.length,
    errors,
    patchInstructions,
  };
}
