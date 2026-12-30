import { NextResponse, type NextRequest } from 'next/server';
import { canCallCockpitApi, canOpenCockpitPage } from '@/lib/security/cockpit-access';
import { resolveCockpitIdentity } from '@/lib/security/cockpit-identity';
import { logSecurityEvent } from '@/lib/security/security-logger';

const PROTECTED_API_PREFIXES = ['/api/portal', '/api/cockpit'];
const ADMIN_API_PREFIXES = ['/api/portal/seo-actions', '/api/cockpit'];
const PROTECTED_PAGE_PREFIXES = ['/cockpit', '/portal'];
const PUBLIC_API_ALLOWLIST = [
  '/api/portal/health',
  '/api/portal/auth/request-otp',
  '/api/portal/auth/verify-otp',
  '/api/portal/auth/logout',
];
// Dossier reading and claiming endpoints enforce their own mandatory cryptographic claim_token validation
const CLAIM_TOKEN_API_PREFIXES = ['/api/portal/dossier', '/api/portal/claim'];

export async function middleware(req: NextRequest) {
  // 0. Enforce HTTPS across all traffic in production
  const proto = req.headers.get('x-forwarded-proto');
  if (process.env.NODE_ENV === 'production' && proto === 'http') {
    const httpsUrl = req.nextUrl.clone();
    httpsUrl.protocol = 'https:';
    return NextResponse.redirect(httpsUrl, 301);
  }

  const { pathname } = req.nextUrl;

  const isProtectedApi = PROTECTED_API_PREFIXES.some(prefix => pathname.startsWith(prefix));
  const isAdminApi = ADMIN_API_PREFIXES.some(prefix => pathname.startsWith(prefix));
  const isProtectedPage = PROTECTED_PAGE_PREFIXES.some(prefix => pathname.startsWith(prefix));

  // 1. If not a protected page or protected API, pass through
  if (!isProtectedApi && !isProtectedPage) {
    return NextResponse.next();
  }

  // 2. Public API allowlist & Claim Token APIs
  const normalizedPath = pathname.endsWith('/') && pathname.length > 1 ? pathname.slice(0, -1) : pathname;
  if (PUBLIC_API_ALLOWLIST.includes(normalizedPath)) {
    const res = NextResponse.next();
    res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    return res;
  }

  // Dossier reading and claiming endpoints validate their own cryptographic claim_token
  if (CLAIM_TOKEN_API_PREFIXES.some(prefix => pathname.startsWith(prefix))) {
    const res = NextResponse.next();
    res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    return res;
  }

  // 3. Work out who is asking (bearer token or session cookie)
  const { authenticated: isAuthenticated, role } = await resolveCockpitIdentity(req);

  // 4. API Endpoints: Strictly reject unauthenticated or unauthorized requests
  if (isProtectedApi) {
    if (!isAuthenticated) {
      logSecurityEvent({
        type: 'UNAUTHORIZED_ACCESS',
        path: pathname,
        method: req.method,
        ip: req.headers.get('x-forwarded-for') || undefined,
        reason: 'Attempted access to protected API without valid credentials',
      });
      const errRes = NextResponse.json(
        { success: false, error: 'Unauthorized: Valid authentication token required.' },
        { status: 401 }
      );
      errRes.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
      return errRes;
    }
    if (isAdminApi && !canCallCockpitApi(role, req.method, pathname, req.nextUrl.searchParams)) {
      logSecurityEvent({
        type: 'UNAUTHORIZED_ACCESS',
        path: pathname,
        method: req.method,
        ip: req.headers.get('x-forwarded-for') || undefined,
        reason: role === 'viewer' ? 'Read-only viewer attempted a restricted API call' : 'Attempted access to admin API without a cockpit role',
      });
      const errRes = NextResponse.json(
        role === 'viewer'
          ? { success: false, code: 'READ_ONLY', error: 'Your access is read-only. Ask the owner to make this change.' }
          : { success: false, code: 'NO_COCKPIT_ACCESS', error: 'Forbidden: this account has no cockpit access.' },
        { status: 403 }
      );
      errRes.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
      return errRes;
    }
    const apiRes = NextResponse.next();
    apiRes.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    return apiRes;
  }

  // 5. Cockpit pages are checked here, before they render. Some load records on the server, so a
  // sign-in screen drawn in the browser would arrive with those records already in the response.
  let pageRes = NextResponse.next();
  if (pathname.startsWith('/cockpit') && !canOpenCockpitPage(role, pathname)) {
    const url = req.nextUrl.clone();
    url.pathname = role === 'viewer' ? '/cockpit/restricted/' : '/cockpit/sign-in/';
    url.search = '';
    pageRes = NextResponse.rewrite(url);
  }
  pageRes.headers.set('Cache-Control', 'private, no-store');
  pageRes.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
  return pageRes;
}

export const config = {
  matcher: ['/cockpit/:path*', '/portal/:path*', '/api/portal/:path*', '/api/cockpit/:path*'],
};
