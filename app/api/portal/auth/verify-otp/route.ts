import { NextRequest, NextResponse } from 'next/server'
import {
  getSupabaseAuthConfig,
  resolvePortalFirmByToken,
  setPortalSessionCookies,
} from '@/lib/security/portal-auth'

export const dynamic = 'force-dynamic'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get('content-type') || ''
    if (!contentType.toLowerCase().includes('application/json')) {
      return NextResponse.json(
        { success: false, error: 'Content-Type must be application/json.' },
        { status: 415, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const body = await req.json().catch(() => null)
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
    const code = typeof body?.code === 'string' ? body.code.replace(/\s+/g, '').trim() : ''

    if (!email || !EMAIL_RE.test(email) || !/^\d{6,8}$/.test(code)) {
      return NextResponse.json(
        { success: false, error: 'Enter your firm work email and the sign-in code from your email.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const cfg = getSupabaseAuthConfig()
    if (!cfg) {
      return NextResponse.json(
        { success: false, error: 'Portal sign-in is temporarily unavailable.' },
        { status: 500, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const verifyRes = await fetch(`${cfg.url}/auth/v1/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: cfg.apiKey,
      },
      body: JSON.stringify({
        type: 'email',
        email,
        token: code,
      }),
      cache: 'no-store',
    })

    if (!verifyRes.ok) {
      return NextResponse.json(
        { success: false, error: 'That code is invalid or has expired. Request a fresh code and try again.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const authPayload = await verifyRes.json().catch(() => null)
    const accessToken = typeof authPayload?.access_token === 'string' ? authPayload.access_token : ''
    const refreshToken = typeof authPayload?.refresh_token === 'string' ? authPayload.refresh_token : null
    const expiresIn = typeof authPayload?.expires_in === 'number' ? authPayload.expires_in : undefined

    if (!accessToken) {
      return NextResponse.json(
        { success: false, error: 'Sign-in could not be completed. Request a fresh code and try again.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const firm = await resolvePortalFirmByToken(accessToken)
    if (!firm) {
      return NextResponse.json(
        { success: false, error: 'This account is not linked to an active SettlementCheck panel firm.' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const res = NextResponse.json(
      {
        success: true,
        session: {
          authenticated: true,
          isDemo: false,
          firmId: firm.firmId,
          firmName: firm.firmName,
          sraNumber: firm.sraNumber,
          email: firm.email,
          officePostcode: firm.officePostcode,
          coverageRadiusMiles: firm.coverageRadiusMiles,
          exclusiveOutwardCodes: firm.exclusiveOutwardCodes,
          territoryLabel: firm.territoryLabel,
        },
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    )
    setPortalSessionCookies(res, accessToken, refreshToken, expiresIn)
    return res
  } catch (err) {
    console.error('Portal auth verify-otp error:', err)
    return NextResponse.json(
      { success: false, error: 'Could not verify sign-in code.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    )
  }
}
