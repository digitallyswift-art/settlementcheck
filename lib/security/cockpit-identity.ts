/**
 * Works out who is making a cockpit request. The middleware and the API routes both use this, so
 * there is one answer to "who is this?". What that person may open is in cockpit-access.ts.
 *
 * Runs in the Edge runtime as well as Node: Web Crypto and fetch only.
 */
import type { NextRequest } from 'next/server';
import { resolveCockpitRole, type CockpitRole } from '@/lib/security/cockpit-access';

export const cleanEnv = (val?: string): string => (val || '').replace(/['"]/g, '').trim();

export interface CockpitIdentity {
  authenticated: boolean;
  /** null for a valid sign-in that has no cockpit access. */
  role: CockpitRole | null;
  email: string | null;
}

// Google's final word on a token. Anything else, such as a key restriction, may use the signature check.
const REFUSED = /^(USER_DISABLED|USER_NOT_FOUND|TOKEN_EXPIRED|INVALID_ID_TOKEN)/;

const SIGNED_OUT: CockpitIdentity = { authenticated: false, role: null, email: null };

function identityFor(
  email: string | undefined,
  emailVerified: boolean,
  claims: Record<string, any> | null,
): CockpitIdentity {
  return {
    authenticated: true,
    role: resolveCockpitRole({
      email,
      emailVerified,
      claims,
      adminEmails: cleanEnv(process.env.ADMIN_EMAILS) || process.env.COCKPIT_ADMIN_EMAILS,
      viewerEmails: process.env.COCKPIT_VIEWER_EMAILS,
    }),
    email: email ?? null,
  };
}

/**
 * Constant-time string comparison to neutralize timing attacks.
 */
function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

function verifyDevOrWorkerToken(token: string): boolean {
  const cronSecret = cleanEnv(process.env.CRON_SECRET) || cleanEnv(process.env.INTERNAL_WORKER_KEY);
  if (cronSecret && constantTimeEqual(token, cronSecret)) {
    return true;
  }
  // Dev passkey is strictly gated to development mode and must be explicitly provided in environment
  if (process.env.NODE_ENV === 'development') {
    const devPass = cleanEnv(process.env.DEV_PASSKEY);
    if (devPass && constantTimeEqual(token, devPass)) {
      return true;
    }
  }
  return false;
}

function decodeBase64UrlJson(segment: string): any | null {
  try {
    const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const jsonStr = atob(padded);
    return JSON.parse(jsonStr);
  } catch {
    return null;
  }
}

/**
 * Verifies a Firebase Auth ID Token in Next.js Edge Runtime:
 * 1. Validates token via Google Identity Toolkit `accounts:lookup` REST endpoint.
 * 2. Verifies Firebase SecureToken JWT claims + Google public JWK RS256 signature if API key has referrer restrictions.
 */
async function verifyFirebaseToken(token: string, req: NextRequest): Promise<CockpitIdentity> {
  const parts = token.split('.');
  if (parts.length !== 3) return SIGNED_OUT;

  const firebaseApiKey = cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_API_KEY);
  const firebaseProjectId = cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID);

  // 1. Primary check: Google Identity Toolkit REST verification
  if (firebaseApiKey && !firebaseApiKey.includes('placeholder')) {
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
          // The lookup has validated the token, so its signed payload can be trusted for custom
          // claims, which the lookup itself leaves out. The subject and project must still match.
          const signed = decodeBase64UrlJson(parts[1]);
          const payloadMatchesUser =
            Boolean(signed) &&
            (signed.sub === fbUser.localId || signed.user_id === fbUser.localId) &&
            (!firebaseProjectId ||
              firebaseProjectId.includes('placeholder') ||
              (signed.aud === firebaseProjectId &&
                signed.iss === `https://securetoken.google.com/${firebaseProjectId}`));
          let claims: Record<string, any> | null = payloadMatchesUser ? { ...signed } : null;
          if (typeof fbUser.customAttributes === 'string') {
            try {
              claims = { ...(claims || {}), ...JSON.parse(fbUser.customAttributes) };
            } catch {
              // Ignore malformed customAttributes
            }
          }
          return identityFor(fbUser.email, Boolean(fbUser.emailVerified), claims);
        }
        return SIGNED_OUT;
      }
      const refusal = await lookupRes.json().catch(() => null);
      if (REFUSED.test(refusal?.error?.message || '')) return SIGNED_OUT;
    } catch {
      // Fall through to JWT claim & JWK signature verification
    }
  }

  // 2. Fallback check: Verify Firebase SecureToken JWT claims and Google JWK RS256 signature
  const header = decodeBase64UrlJson(parts[0]);
  const payload = decodeBase64UrlJson(parts[1]);
  if (!header || !payload) return SIGNED_OUT;

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (header.alg !== 'RS256' || !header.kid) return SIGNED_OUT;
  if (typeof payload.exp !== 'number' || payload.exp <= nowSeconds) return SIGNED_OUT;
  if (typeof payload.iat !== 'number' || payload.iat > nowSeconds + 300) return SIGNED_OUT;
  if (typeof payload.sub !== 'string' || !payload.sub.trim()) return SIGNED_OUT;

  if (firebaseProjectId) {
    if (payload.aud !== firebaseProjectId) return SIGNED_OUT;
    if (payload.iss !== `https://securetoken.google.com/${firebaseProjectId}`) {
      return SIGNED_OUT;
    }
  } else {
    if (typeof payload.iss !== 'string' || !payload.iss.startsWith('https://securetoken.google.com/')) {
      return SIGNED_OUT;
    }
  }

  try {
    const jwksRes = await fetch(
      'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
    );
    if (jwksRes.ok) {
      const jwks = await jwksRes.json();
      const jwk = Array.isArray(jwks?.keys) ? jwks.keys.find((k: any) => k.kid === header.kid) : null;
      if (jwk && crypto?.subtle) {
        const key = await crypto.subtle.importKey(
          'jwk',
          jwk,
          { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
          false,
          ['verify']
        );
        const sigBase64 = parts[2].replace(/-/g, '+').replace(/_/g, '/');
        const sigPadded = sigBase64.padEnd(sigBase64.length + ((4 - (sigBase64.length % 4)) % 4), '=');
        const sigBinary = atob(sigPadded);
        const sigBytes = new Uint8Array(sigBinary.length);
        for (let i = 0; i < sigBinary.length; i++) {
          sigBytes[i] = sigBinary.charCodeAt(i);
        }
        const dataBytes = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
        const isValidSig = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sigBytes, dataBytes);
        if (isValidSig) {
          return identityFor(payload.email, Boolean(payload.email_verified), payload);
        }
      }
    }
  } catch {
    // If JWK endpoint is unreachable in restricted edge environment, refuse unverified signature
  }

  return SIGNED_OUT;
}

/** The bearer token if there is one, otherwise the session cookie. */
export function readCockpitToken(req: NextRequest): string {
  const authHeader = req.headers.get('authorization');
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  return (
    bearer ||
    req.cookies.get('sc_cockpit_auth')?.value?.trim() ||
    req.cookies.get('sb-access-token')?.value?.trim() ||
    req.cookies.get('supabase-auth-token')?.value?.trim() ||
    ''
  );
}

export async function resolveCockpitIdentity(req: NextRequest): Promise<CockpitIdentity> {
  const token = readCockpitToken(req);
  if (!token) return SIGNED_OUT;
  if (verifyDevOrWorkerToken(token)) return { authenticated: true, role: 'admin', email: null };

  const firebase = await verifyFirebaseToken(token, req);
  if (firebase.authenticated) return firebase;
  return verifySupabaseToken(token);
}

async function verifySupabaseToken(token: string): Promise<CockpitIdentity> {
  const url = cleanEnv(process.env.SUPABASE_URL) || cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const anonRaw = cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const anon =
    anonRaw && !anonRaw.toLowerCase().startsWith('your-') && !anonRaw.includes('placeholder') ? anonRaw : '';
  const apikey = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY) || anon;
  if (!url || !apikey) return SIGNED_OUT;
  try {
    const res = await fetch(`${url}/auth/v1/user`, {
      headers: { Authorization: `Bearer ${token}`, apikey },
    });
    if (!res.ok) return SIGNED_OUT;
    const user = await res.json();
    return identityFor(user?.email, Boolean(user?.email_confirmed_at || user?.confirmed_at), user);
  } catch {
    return SIGNED_OUT;
  }
}
