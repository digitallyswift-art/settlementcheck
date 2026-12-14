/**
 * File-Per-Guide Registry Loader (`data/guides/*.json`)
 *
 * Allows Graph 2 (Research & New Page Publisher) to register newly published guides
 * by adding a single `data/guides/<slug>.json` file alongside `app/guides/<slug>/page.tsx`.
 * Consumed by `app/guides/page.tsx` and `app/sitemap.ts` so concurrent Graph 2 PRs
 * never conflict on shared arrays.
 */

import fs from 'fs';
import path from 'path';

export interface PublishedGuideRegistryEntry {
  slug: string;
  href: string;
  eyebrow: string;
  title: string;
  description: string;
  readTime: string;
  datePublished: string;
  archetype?: string;
  primaryQuery?: string;
}

const REGISTRY_DIR = path.resolve(process.cwd(), 'data/guides');

function normalizeGuideHref(slug: string, href?: string): string {
  if (href && href.startsWith('/guides/')) {
    return href.endsWith('/') ? href : `${href}/`;
  }
  const cleanSlug = slug.replace(/^\/+|\/+$/g, '');
  return `/guides/${cleanSlug}/`;
}

/**
 * Loads all valid `data/guides/*.json` metadata files sorted newest-first.
 * Returns `[]` safely if the directory does not exist yet.
 */
export function loadPublishedGuideRegistryEntries(): PublishedGuideRegistryEntry[] {
  if (!fs.existsSync(REGISTRY_DIR)) return [];

  const entries: PublishedGuideRegistryEntry[] = [];
  const files = fs
    .readdirSync(REGISTRY_DIR)
    .filter((f) => f.endsWith('.json') && !f.endsWith('.draft.json'));

  for (const file of files) {
    try {
      const raw = fs.readFileSync(path.join(REGISTRY_DIR, file), 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PublishedGuideRegistryEntry>;
      if (!parsed.slug || !parsed.title || !parsed.description) continue;

      entries.push({
        slug: parsed.slug,
        href: normalizeGuideHref(parsed.slug, parsed.href),
        eyebrow: parsed.eyebrow || 'UK Employment Law · 2026',
        title: parsed.title,
        description: parsed.description,
        readTime: parsed.readTime || '7 min read',
        datePublished: parsed.datePublished || '2026-04-06',
        archetype: parsed.archetype,
        primaryQuery: parsed.primaryQuery,
      });
    } catch {
      // Skip malformed JSON file without breaking build
    }
  }

  return entries.sort((a, b) => b.datePublished.localeCompare(a.datePublished));
}
