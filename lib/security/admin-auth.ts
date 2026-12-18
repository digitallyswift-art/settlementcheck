import { NextRequest, NextResponse } from 'next/server';

export const cleanEnv = (val?: string): string => (val || '').replace(/['"]/g, '').trim();

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

function decodeVerifiedJwtPayload(token: string): Record<string, any> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const json =
      typeof Buffer !== 'undefined'
        ? Buffer.from(padded, 'base64').toString('utf8')
        : atob(padded);
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function getAdminEmailAllowlist(): Set<string> {
  const raw = cleanEnv(process.env.ADMIN_EMAILS) || cleanEnv(process.env.COCKPIT_ADMIN_EMAILS);
  if (!raw) {
    return new Set(['admin@settlementcheck.co.uk']);
  }
  return new Set(
    raw
      .split(',')
      .map(e => e.trim().toLowerCase())
      .filter(Boolean)
  );
}

function isAdminClaims(
  email: string | undefined,
  emailVerified: boolean,
  claims: Record<string, any> | null | undefined
): boolean {
  if (claims) {
    if (claims.admin === true || claims.role === 'admin' || claims.role === 'superadmin') {
      return true;
    }
    if (
      claims.app_metadata &&
      (claims.app_metadata.admin === true ||
        claims.app_metadata.role === 'admin' ||
        (Array.isArray(claims.app_metadata.roles) && claims.app_metadata.roles.includes('admin')))
    ) {
      return true;
    }
  }
  if (email && emailVerified) {
    return getAdminEmailAllowlist().has(email.trim().toLowerCase());
  }
  return false;
}

/**
 * Verifies that an incoming request carries a valid administrator token,
 * cron/worker secret, Firebase ID token, or Supabase Auth JWT.
 */
export async function verifyAdminRequest(req: NextRequest): Promise<NextResponse | null> {
  let token = '';
  const authHeader = req.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  }
  if (!token) {
    token =
      req.cookies.get('sc_cockpit_auth')?.value?.trim() ||
      req.cookies.get('sb-access-token')?.value?.trim() ||
      req.cookies.get('supabase-auth-token')?.value?.trim() ||
      '';
  }

  if (!token) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized: Valid authentication token required.' },
      { status: 401 }
    );
  }

  // 1. Worker / Cron / Dev passkey
  const cronSecret = cleanEnv(process.env.CRON_SECRET) || cleanEnv(process.env.INTERNAL_WORKER_KEY);
  if (cronSecret && constantTimeEqual(token, cronSecret)) {
    return null;
  }
  if (process.env.NODE_ENV === 'development') {
    const devPass = cleanEnv(process.env.DEV_PASSKEY);
    if (devPass && constantTimeEqual(token, devPass)) {
      return null;
    }
  }

  let isAuthenticated = false;
  let isAdmin = false;

  // 2. Firebase ID token verification
  const firebaseApiKey = cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_API_KEY);
  if (token.split('.').length === 3 && firebaseApiKey && !firebaseApiKey.includes('placeholder')) {
    try {
      const origin = req.headers.get('origin') || req.nextUrl.origin || 'https://settlementcheck.co.uk';
      const referer = req.headers.get('referer') || `${origin}/cockpit/`;
      const lookupRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: origin,
            Referer: referer,
          },
          body: JSON.stringify({ idToken: token }),
        }
      );
      if (lookupRes.ok) {
        const data = await lookupRes.json();
        const fbUser = Array.isArray(data?.users) && data.users.length > 0 ? data.users[0] : null;
        if (fbUser?.localId) {
          isAuthenticated = true;

          // Identity Toolkit's client accounts:lookup validates the ID token signature,
          // expiry, and project key, but omits customAttributes (Admin API only).
          // Custom claims (e.g. { admin: true }) are signed inside the verified ID token payload.
          const jwtPayload = decodeVerifiedJwtPayload(token);
          const firebaseProjectId = cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID);
          const payloadMatchesUser =
            Boolean(jwtPayload) &&
            (jwtPayload!.sub === fbUser.localId || jwtPayload!.user_id === fbUser.localId) &&
            (!firebaseProjectId ||
              firebaseProjectId.includes('placeholder') ||
              (jwtPayload!.aud === firebaseProjectId &&
                jwtPayload!.iss === `https://securetoken.google.com/${firebaseProjectId}`));

          let customClaims: Record<string, any> | null = payloadMatchesUser
            ? { ...jwtPayload }
            : null;

          if (typeof fbUser.customAttributes === 'string') {
            try {
              const attrClaims = JSON.parse(fbUser.customAttributes);
              if (attrClaims && typeof attrClaims === 'object') {
                customClaims = { ...(customClaims || {}), ...attrClaims };
              }
            } catch {
              // Ignore malformed customAttributes
            }
          }
          isAdmin = isAdminClaims(fbUser.email, Boolean(fbUser.emailVerified), customClaims);
        }
      }
    } catch {
      // Fall through
    }
  }

  // 3. Supabase Auth JWT verification
  if (!isAuthenticated && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    try {
      const userRes = await fetch(`${cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL)}/auth/v1/user`, {
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
        },
      });
      if (userRes.ok) {
        const sbUser = await userRes.json();
        isAuthenticated = true;
        isAdmin = isAdminClaims(
          sbUser?.email,
          Boolean(sbUser?.email_confirmed_at || sbUser?.confirmed_at),
          sbUser
        );
      }
    } catch {
      // Fall through
    }
  }

  if (!isAuthenticated) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized: Valid authentication token required.' },
      { status: 401 }
    );
  }
  if (!isAdmin) {
    return NextResponse.json(
      { success: false, error: 'Forbidden: Administrator privileges required.' },
      { status: 403 }
    );
  }
  return null;
}
