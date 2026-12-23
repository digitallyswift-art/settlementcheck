/**
 * Cockpit Segment Registry — single source of truth for cockpit navigation.
 *
 * Read by:
 *   • app/cockpit/components/CockpitShell.tsx (desktop sidebar + mobile nav)
 *   • app/cockpit/map/ (whole-system diagram)
 *   • /cockpit/system/handshakes/ (segment filter)
 *
 * Guardrail: adding a route means adding it here first. The sidebar has no
 * hardcoded list. See docs/cockpit/segment-inventory.md for the canonical
 * ownership table.
 */

export type SegmentId =
  | 'seo'
  | 'content'
  | 'leads'
  | 'crm'
  | 'outreach'
  | 'system';

export interface SegmentNavItem {
  /** Served path, trailing-slash per AGENTS.md. */
  href: string;
  /** Sidebar label. */
  label: string;
  /** Mobile bottom-bar label (max ~10 chars). */
  shortLabel: string;
  /** One-line purpose, shown as sidebar subtext. */
  description: string;
  /** Deeper routes that still highlight this item (e.g. `/cockpit/leads/[id]/`). */
  matchPrefix?: string;
}

export interface SegmentDefinition {
  id: SegmentId;
  /** Heading shown above the segment's nav items in the sidebar. */
  heading: string;
  /** One-line "what this segment owns" sentence. */
  tagline: string;
  /** Nav items grouped under this segment. */
  items: SegmentNavItem[];
}

/**
 * Standalone top-level items that do not belong to a segment grouping.
 * Overview is the action inbox; Analytics stays top-level per the brief.
 */
export const STANDALONE_NAV_ITEMS: SegmentNavItem[] = [
  {
    href: '/cockpit/',
    label: 'Overview',
    shortLabel: 'Overview',
    description: 'Action inbox across all segments',
  },
  {
    href: '/cockpit/analytics/',
    label: 'Analytics',
    shortLabel: 'Analytics',
    description: 'GA4, GSC and conversions',
  },
  {
    href: '/cockpit/map/',
    label: 'System Map',
    shortLabel: 'Map',
    description: 'All segments and handshakes',
  },
];

export const SEGMENT_REGISTRY: readonly SegmentDefinition[] = [
  {
    id: 'seo',
    heading: 'SEO',
    tagline: 'Existing pages, rankings, outcomes',
    items: [
      {
        href: '/cockpit/seo/',
        label: 'SEO Home',
        shortLabel: 'SEO',
        description: 'Opportunities pending, sentinel alerts',
      },
      {
        href: '/cockpit/seo/opportunities/',
        label: 'Opportunities',
        shortLabel: 'Ops',
        description: 'Staged title, meta and FAQ changes',
      },
      {
        href: '/cockpit/seo/outcomes/',
        label: 'Outcomes',
        shortLabel: 'Learn',
        description: 'Day 0 baselines and change ledger',
      },
      {
        href: '/cockpit/seo/workflow/',
        label: 'Workflow',
        shortLabel: 'Flow',
        description: 'SEO graph diagram and live trace',
      },
    ],
  },
  {
    id: 'content',
    heading: 'Content',
    tagline: 'New guides, drafts, sign-off',
    items: [
      {
        href: '/cockpit/content/',
        label: 'Content Home',
        shortLabel: 'Content',
        description: 'Drafts awaiting sign-off',
      },
      {
        href: '/cockpit/content/queue/',
        label: 'Topic Queue',
        shortLabel: 'Queue',
        description: 'GSC gaps and manual topics',
      },
      {
        href: '/cockpit/content/published/',
        label: 'Published',
        shortLabel: 'Pub',
        description: 'Shipped guides and Day 0 baselines',
      },
      {
        href: '/cockpit/content/workflow/',
        label: 'Workflow',
        shortLabel: 'Flow',
        description: 'Research-publisher graph diagram',
      },
    ],
  },
  {
    id: 'leads',
    heading: 'Leads',
    tagline: 'Employee enquiries from OTP to handoff',
    items: [
      {
        href: '/cockpit/leads/',
        label: 'Leads',
        shortLabel: 'Leads',
        description: 'Needs action today',
        matchPrefix: '/cockpit/leads/',
      },
      {
        href: '/cockpit/leads/unmatched/',
        label: 'Unmatched',
        shortLabel: 'Gap',
        description: 'No-match leads and supply gaps',
      },
      {
        href: '/cockpit/leads/workflow/',
        label: 'Workflow',
        shortLabel: 'Flow',
        description: 'Case-dossier graph diagram',
      },
    ],
  },
  {
    id: 'crm',
    heading: 'CRM',
    tagline: 'Panel firms, SLA, outcomes',
    items: [
      {
        href: '/cockpit/crm/',
        label: 'CRM Home',
        shortLabel: 'CRM',
        description: 'Firms, SLA breaches, holds expiring',
      },
      {
        href: '/cockpit/crm/territories/',
        label: 'Territories',
        shortLabel: 'Area',
        description: 'Coverage by postcode area',
      },
      {
        href: '/cockpit/crm/workflow/',
        label: 'Workflow',
        shortLabel: 'Flow',
        description: 'CRM worker set diagram',
      },
    ],
  },
  {
    id: 'outreach',
    heading: 'Outreach',
    tagline: 'Panel prospecting, approvals, follow-ups',
    items: [
      {
        href: '/cockpit/outreach/',
        label: 'Outreach',
        shortLabel: 'Prospects',
        description: 'Prospects by stage',
      },
      {
        href: '/cockpit/outreach/workflow/',
        label: 'Workflow',
        shortLabel: 'Flow',
        description: 'Outreach graph diagram',
      },
    ],
  },
  {
    id: 'system',
    heading: 'System',
    tagline: 'Platform health, jobs, memory, handshakes',
    items: [
      {
        href: '/cockpit/system/',
        label: 'Jobs',
        shortLabel: 'Jobs',
        description: 'Live runs and AI provider health',
      },
      {
        href: '/cockpit/system/handshakes/',
        label: 'Handshakes',
        shortLabel: 'Links',
        description: 'Cross-segment outbox log',
      },
      {
        href: '/cockpit/system/memory/',
        label: 'Memory Vault',
        shortLabel: 'Memory',
        description: 'Karpathy rules and tokens',
      },
    ],
  },
];

/**
 * Flat list of every nav item, in sidebar render order:
 * standalone first, then segments.
 */
export function allNavItems(): SegmentNavItem[] {
  return [
    ...STANDALONE_NAV_ITEMS,
    ...SEGMENT_REGISTRY.flatMap((s) => s.items),
  ];
}

/**
 * Lookup helper used by /cockpit/system/handshakes/ when it needs to render a
 * handshake's from/to segment as a link.
 */
export function segmentHomeHref(id: SegmentId): string {
  const segment = SEGMENT_REGISTRY.find((s) => s.id === id);
  return segment?.items[0]?.href ?? '/cockpit/';
}

/**
 * Deciding whether a nav item is active for a given pathname.
 * Rules:
 *   • Overview matches only exact `/cockpit/`.
 *   • An item's `matchPrefix` wins over its `href` for descendant routes.
 *   • Fallback: pathname starts with href.
 */
export function isSegmentNavItemActive(
  pathname: string,
  item: SegmentNavItem,
): boolean {
  const norm = pathname.endsWith('/') ? pathname : `${pathname}/`;
  if (item.href === '/cockpit/') {
    return norm === '/cockpit/';
  }
  const prefix = item.matchPrefix ?? item.href;
  // Avoid /cockpit/content matching /cockpit/content/queue when both are items.
  // If a deeper item also matches, the deeper one wins by having a longer href.
  if (norm === item.href) return true;
  return norm.startsWith(prefix);
}
