/**
 * Cockpit Segment Registry — single source of truth for cockpit navigation.
 *
 * Read by:
 *   - app/cockpit/components/CockpitShell.tsx (8-bucket desktop sidebar + mobile nav)
 *   - app/cockpit/components/SegmentTabBar.tsx (in-page segmented tabs per bucket)
 *   - lib/cockpit/handshakes/ (SegmentId type)
 *
 * IA principle: One Bucket = One Sidebar Destination. Sub-views live inside
 * each bucket's segmented tab bar so the sidebar stays scannable above the fold
 * and duplicate views cannot proliferate.
 */

import { INTRODUCTIONS_OPEN } from '@/lib/introductions';
import { canOpenCockpitPage, type CockpitRole } from '@/lib/security/cockpit-access';

export type SegmentId =
  | 'seo'
  | 'content'
  | 'leads'
  | 'crm'
  | 'outreach'
  | 'system';

export type CockpitBucketId = 'overview' | 'analytics' | SegmentId;

export interface BucketTab {
  /** Served path, trailing-slash per AGENTS.md. */
  href: string;
  /** Short tab label (1-2 words). */
  label: string;
  /** Additional route prefixes that keep this tab highlighted (e.g. detail routes). */
  extraPrefixes?: string[];
  /** Route prefixes that must NOT match this tab (used by default index tabs). */
  excludePrefixes?: string[];
}

export interface CockpitBucket {
  id: CockpitBucketId;
  /** Default route for this bucket. */
  href: string;
  /** Concise sidebar label. */
  label: string;
  /** Mobile bottom-bar label (max ~10 chars). */
  shortLabel: string;
  /** Optional segment key from /api/cockpit/overview/ for live pending badge. */
  countSegment?: SegmentId;
  /** All route prefixes owned by this bucket (for unambiguous sidebar highlighting). */
  ownedPrefixes: string[];
  /** In-page segmented tabs rendered by SegmentTabBar inside this bucket. */
  tabs: BucketTab[];
  /** Only does work while solicitor introductions are open (lib/introductions.ts). */
  needsIntroductions?: boolean;
}

export const COCKPIT_BUCKETS: readonly CockpitBucket[] = [
  {
    id: 'overview',
    href: '/cockpit/',
    label: 'Inbox',
    shortLabel: 'Inbox',
    ownedPrefixes: ['/cockpit/'],
    tabs: [],
  },
  {
    id: 'analytics',
    href: '/cockpit/analytics/',
    label: 'Analytics',
    shortLabel: 'Analytics',
    ownedPrefixes: ['/cockpit/analytics/'],
    tabs: [],
  },
  {
    id: 'seo',
    href: '/cockpit/seo/',
    label: 'SEO',
    shortLabel: 'SEO',
    countSegment: 'seo',
    ownedPrefixes: ['/cockpit/seo/', '/cockpit/optimisations/', '/cockpit/learnings/'],
    tabs: [
      {
        href: '/cockpit/seo/',
        label: 'Opportunities',
        extraPrefixes: ['/cockpit/seo/opportunities/'],
        excludePrefixes: ['/cockpit/seo/outcomes/', '/cockpit/seo/workflow/'],
      },
      {
        href: '/cockpit/seo/outcomes/',
        label: 'Outcomes',
      },
      {
        href: '/cockpit/seo/workflow/',
        label: 'Workflow',
      },
    ],
  },
  {
    id: 'content',
    href: '/cockpit/content/',
    label: 'Content',
    shortLabel: 'Content',
    countSegment: 'content',
    ownedPrefixes: ['/cockpit/content/', '/cockpit/guides/'],
    tabs: [
      {
        href: '/cockpit/content/',
        label: 'Sign-Off',
        extraPrefixes: ['/cockpit/content/drafts/'],
        excludePrefixes: [
          '/cockpit/content/queue/',
          '/cockpit/content/published/',
          '/cockpit/content/workflow/',
        ],
      },
      {
        href: '/cockpit/content/queue/',
        label: 'Topic Queue',
      },
      {
        href: '/cockpit/content/published/',
        label: 'Published',
      },
      {
        href: '/cockpit/content/workflow/',
        label: 'Workflow',
      },
    ],
  },
  {
    id: 'leads',
    href: '/cockpit/leads/',
    label: 'Leads',
    shortLabel: 'Leads',
    countSegment: 'leads',
    ownedPrefixes: ['/cockpit/leads/'],
    tabs: [
      {
        href: '/cockpit/leads/',
        label: 'Enquiries',
        excludePrefixes: ['/cockpit/leads/unmatched/', '/cockpit/leads/workflow/'],
      },
      {
        href: '/cockpit/leads/unmatched/',
        label: 'Unmatched',
      },
      {
        href: '/cockpit/leads/workflow/',
        label: 'Workflow',
      },
    ],
  },
  {
    id: 'crm',
    href: '/cockpit/crm/',
    label: 'CRM',
    shortLabel: 'CRM',
    countSegment: 'crm',
    ownedPrefixes: ['/cockpit/crm/', '/cockpit/firms/'],
    needsIntroductions: true,
    tabs: [
      {
        href: '/cockpit/crm/',
        label: 'Panel Firms',
        extraPrefixes: ['/cockpit/crm/firms/'],
        excludePrefixes: ['/cockpit/crm/territories/', '/cockpit/crm/workflow/'],
      },
      {
        href: '/cockpit/crm/territories/',
        label: 'Territories',
      },
      {
        href: '/cockpit/crm/workflow/',
        label: 'Workflow',
      },
    ],
  },
  {
    id: 'outreach',
    href: '/cockpit/outreach/',
    label: 'Outreach',
    shortLabel: 'Outreach',
    countSegment: 'outreach',
    ownedPrefixes: ['/cockpit/outreach/'],
    needsIntroductions: true,
    tabs: [
      {
        href: '/cockpit/outreach/',
        label: 'Prospects',
        extraPrefixes: ['/cockpit/outreach/prospects/'],
        excludePrefixes: ['/cockpit/outreach/workflow/'],
      },
      {
        href: '/cockpit/outreach/workflow/',
        label: 'Workflow',
      },
    ],
  },
  {
    id: 'system',
    href: '/cockpit/system/',
    label: 'System',
    shortLabel: 'System',
    countSegment: 'system',
    ownedPrefixes: ['/cockpit/system/', '/cockpit/map/', '/cockpit/jobs/', '/cockpit/memory/'],
    tabs: [
      {
        href: '/cockpit/system/',
        label: 'Jobs & Health',
        extraPrefixes: ['/cockpit/jobs/'],
        excludePrefixes: ['/cockpit/system/handshakes/', '/cockpit/system/memory/'],
      },
      {
        href: '/cockpit/map/',
        label: 'System Map',
      },
      {
        href: '/cockpit/system/handshakes/',
        label: 'Handshakes',
      },
      {
        href: '/cockpit/system/memory/',
        label: 'Memory Vault',
      },
    ],
  },
];

function normalisePath(pathname: string): string {
  return pathname.endsWith('/') ? pathname : `${pathname}/`;
}

export function isBucketPaused(bucket: CockpitBucket): boolean {
  return Boolean(bucket.needsIntroductions) && !INTRODUCTIONS_OPEN;
}

/** Where a sidebar link goes: the bucket's home, or the first of its tabs this role may open. */
export function bucketHrefFor(bucket: CockpitBucket, role: CockpitRole): string {
  if (canOpenCockpitPage(role, bucket.href)) return bucket.href;
  return bucket.tabs.find((tab) => canOpenCockpitPage(role, tab.href))?.href ?? bucket.href;
}

export function getBucketById(id: CockpitBucketId): CockpitBucket | undefined {
  return COCKPIT_BUCKETS.find((b) => b.id === id);
}

/**
 * Unambiguous sidebar highlight: exactly one bucket matches any cockpit pathname.
 */
export function isBucketActive(pathname: string, bucket: CockpitBucket): boolean {
  const norm = normalisePath(pathname);
  if (bucket.id === 'overview') {
    return norm === '/cockpit/';
  }
  return bucket.ownedPrefixes.some((prefix) => norm === prefix || norm.startsWith(prefix));
}

/**
 * Unambiguous segmented-tab highlight inside a bucket layout.
 */
export function isTabActive(pathname: string, tab: BucketTab): boolean {
  const norm = normalisePath(pathname);
  if (tab.excludePrefixes?.some((ex) => norm === ex || norm.startsWith(ex))) {
    return false;
  }
  if (norm === tab.href) return true;
  if (tab.extraPrefixes?.some((pre) => norm === pre || norm.startsWith(pre))) {
    return true;
  }
  // For root index tabs that have excludePrefixes, match child detail routes (e.g. /cockpit/leads/[id]/).
  if (tab.excludePrefixes && tab.excludePrefixes.length > 0) {
    return norm.startsWith(tab.href);
  }
  return norm.startsWith(tab.href);
}

// ---------------------------------------------------------------------------
// Backwards-compatible exports retained for existing internal consumers
// ---------------------------------------------------------------------------

export interface SegmentNavItem {
  href: string;
  label: string;
  shortLabel: string;
  description: string;
  matchPrefix?: string;
}

export interface SegmentDefinition {
  id: SegmentId;
  heading: string;
  tagline: string;
  items: SegmentNavItem[];
}

export const STANDALONE_NAV_ITEMS: SegmentNavItem[] = [
  {
    href: '/cockpit/',
    label: 'Inbox',
    shortLabel: 'Inbox',
    description: 'Actions needing your decision',
  },
  {
    href: '/cockpit/analytics/',
    label: 'Analytics',
    shortLabel: 'Analytics',
    description: 'GA4, GSC and conversions',
  },
];

export const SEGMENT_REGISTRY: readonly SegmentDefinition[] = COCKPIT_BUCKETS.filter(
  (b): b is CockpitBucket & { id: SegmentId } => b.id !== 'overview' && b.id !== 'analytics',
).map((b) => ({
  id: b.id,
  heading: b.label,
  tagline: b.tabs.map((t) => t.label).join(' · '),
  items: b.tabs.map((t) => ({
    href: t.href,
    label: t.label,
    shortLabel: t.label,
    description: b.label,
  })),
}));

export function allNavItems(): SegmentNavItem[] {
  return [...STANDALONE_NAV_ITEMS, ...SEGMENT_REGISTRY.flatMap((s) => s.items)];
}

export function segmentHomeHref(id: SegmentId): string {
  const bucket = getBucketById(id);
  return bucket?.href ?? '/cockpit/';
}

export function isSegmentNavItemActive(pathname: string, item: SegmentNavItem): boolean {
  const norm = normalisePath(pathname);
  if (item.href === '/cockpit/') {
    return norm === '/cockpit/';
  }
  return norm === item.href;
}
