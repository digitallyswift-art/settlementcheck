import { NextRequest, NextResponse } from 'next/server'
import {
  clearPortalSessionCookies,
  extractPortalAccessToken,
  getSupabaseAuthConfig,
} from '@/lib/security/portal-auth'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const token = extractPortalAccessToken(req)
  const cfg = getSupabaseAuthConfig()

  if (token && cfg) {
    try {
      await fetch(`${cfg.url}/auth/v1/logout`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: cfg.apiKey,
        },
        cache: 'no-store',
      })
    } catch {
      // Best-effort remote revocation; always clear local session cookies.
    }
  }

  const res = NextResponse.json(
    { success: true },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  )
  clearPortalSessionCookies(res)
  return res
}
