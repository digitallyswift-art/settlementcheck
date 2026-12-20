import type { NextRequest } from 'next/server';
import { cleanEnv } from '@/lib/security/admin-auth';
import { constantTimeEqual } from '@/lib/security/otp-tokens';

const MAX_EMAIL_LENGTH = 320;
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+$/;

/**
 * Who made this request, for the lead history. Call it only after verifyAdminRequest(req) has
 * returned null, so the token has already been verified. It reads the token in the same order as
 * admin-auth.ts. Returns 'system' for a worker or cron secret, the lowercased email from the token
 * payload, or 'admin' when no email can be read. Never log the result.
 */
export function getAdminActor(req: NextRequest): string {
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
  if (!token) return 'admin';

  const cronSecret = cleanEnv(process.env.CRON_SECRET) || cleanEnv(process.env.INTERNAL_WORKER_KEY);
  if (cronSecret && constantTimeEqual(token, cronSecret)) return 'system';

  try {
    const parts = token.split('.');
    if (parts.length !== 3) return 'admin';
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const payload = JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
    const email = payload && typeof payload === 'object' ? payload.email : null;
    if (typeof email === 'string') {
      const clean = email.trim().toLowerCase();
      if (clean && clean.length <= MAX_EMAIL_LENGTH && EMAIL_SHAPE.test(clean)) return clean;
    }
  } catch {
    // Fall through to the generic actor.
  }
  return 'admin';
}
