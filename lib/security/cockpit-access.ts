/**
 * Cockpit access policy: who may open what.
 *
 *   admin   Full access. Listed in ADMIN_EMAILS, or carries an admin claim.
 *   viewer  Read-only. Listed in COCKPIT_VIEWER_EMAILS. Never sees enquiries, firms or prospects.
 *
 * Viewer access is an allowlist. A page or endpoint added later stays closed to viewers until it is
 * added here, so forgetting this file fails safe.
 *
 * Pure: no network and no secrets, so the browser can import it to hide links. The server decides.
 */

export type CockpitRole = 'admin' | 'viewer';

const DEFAULT_ADMIN_EMAIL = 'admin@settlementcheck.co.uk';

const cleanEnv = (val?: string): string => (val || '').replace(/['"]/g, '').trim();

export function parseEmailList(raw?: string): Set<string> {
  return new Set(
    cleanEnv(raw)
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

function hasAdminClaim(claims: Record<string, any> | null | undefined): boolean {
  if (!claims) return false;
  if (claims.admin === true || claims.role === 'admin' || claims.role === 'superadmin') return true;
  const meta = claims.app_metadata;
  return Boolean(
    meta &&
      (meta.admin === true ||
        meta.role === 'admin' ||
        (Array.isArray(meta.roles) && meta.roles.includes('admin'))),
  );
}

/** The role for a signed-in account, or null when it has no cockpit access. */
export function resolveCockpitRole(input: {
  email?: string | null;
  emailVerified: boolean;
  claims?: Record<string, any> | null;
  adminEmails?: string;
  viewerEmails?: string;
}): CockpitRole | null {
  if (hasAdminClaim(input.claims)) return 'admin';
  // An unverified address proves nothing: anyone can register someone else's email.
  if (!input.email || !input.emailVerified) return null;

  const email = input.email.trim().toLowerCase();
  const admins = parseEmailList(input.adminEmails);
  if (admins.size === 0) admins.add(DEFAULT_ADMIN_EMAIL);
  if (admins.has(email)) return 'admin';
  return parseEmailList(input.viewerEmails).has(email) ? 'viewer' : null;
}

function withSlash(pathname: string): string {
  return pathname.endsWith('/') ? pathname : `${pathname}/`;
}

/** Pages a viewer may open. The three workflow pages show how each graph works and load no records. */
const VIEWER_PAGES = new Set([
  '/cockpit/',
  '/cockpit/sign-in/',
  '/cockpit/restricted/',
  '/cockpit/leads/workflow/',
  '/cockpit/crm/workflow/',
  '/cockpit/outreach/workflow/',
]);
const VIEWER_PAGE_PREFIXES = [
  '/cockpit/analytics/',
  '/cockpit/seo/',
  '/cockpit/optimisations/',
  '/cockpit/learnings/',
  '/cockpit/content/',
  '/cockpit/guides/',
  '/cockpit/system/',
  '/cockpit/map/',
  '/cockpit/jobs/',
  '/cockpit/memory/',
];

/** Endpoints a viewer may read. GET only. */
const VIEWER_APIS = new Set([
  '/api/cockpit/me/',
  '/api/cockpit/overview/',
  '/api/cockpit/handshakes/',
  '/api/cockpit/map/',
  '/api/cockpit/jobs/',
  '/api/cockpit/ai-health/',
  '/api/cockpit/content/published/',
  '/api/cockpit/conversion-packages/',
  '/api/cockpit/memory/',
  '/api/cockpit/monitor/',
  '/api/cockpit/realtime/',
  '/api/cockpit/workflow-map/',
  '/api/portal/seo-actions/',
]);
const VIEWER_JOB_DETAIL = /^\/api\/cockpit\/jobs\/[\w-]+\/$/;

export function canOpenCockpitPage(role: CockpitRole | null, pathname: string): boolean {
  if (role === 'admin') return true;
  if (role !== 'viewer') return false;
  const path = withSlash(pathname);
  return VIEWER_PAGES.has(path) || VIEWER_PAGE_PREFIXES.some((prefix) => path.startsWith(prefix));
}

export function canCallCockpitApi(
  role: CockpitRole | null,
  method: string,
  pathname: string,
  searchParams?: URLSearchParams,
): boolean {
  if (role === 'admin') return true;
  if (role !== 'viewer' || method.toUpperCase() !== 'GET') return false;
  // ?refresh=true recalculates and saves, so it counts as a change.
  if (searchParams?.get('refresh') === 'true') return false;
  const path = withSlash(pathname);
  return VIEWER_APIS.has(path) || VIEWER_JOB_DETAIL.test(path);
}
