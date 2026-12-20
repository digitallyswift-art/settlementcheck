import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { getSupabaseAuthConfig } from '@/lib/security/portal-auth'

export const dynamic = 'force-dynamic'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const UNIFORM_OK_MESSAGE =
  'If your firm email is active on the SettlementCheck panel, a 6-digit sign-in code has been sent.'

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
    const rawEmail = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
    if (!rawEmail || rawEmail.length > 320 || !EMAIL_RE.test(rawEmail)) {
      return NextResponse.json(
        { success: false, error: 'Enter a valid firm work email address.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const cfg = getSupabaseAuthConfig()
    if (!cfg) {
      console.error('Portal auth request-otp: missing Supabase auth config')
      return NextResponse.json(
        { success: false, error: 'Portal sign-in is temporarily unavailable.' },
        { status: 500, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    // Invite-only gate: check active solicitor_panel membership before sending OTP.
    // Exact lowercase match in JS after stripping PostgREST wildcard characters.
    const safePattern = rawEmail.replace(/[%_*]/g, '')
    const { data: candidates, error: panelError } = await supabase
      .from('solicitor_panel')
      .select('id, email, status')
      .ilike('email', safePattern)
      .eq('status', 'active')
      .limit(5)

    if (panelError) {
      console.error('Portal auth request-otp: solicitor_panel query failed:', panelError.message)
      return NextResponse.json(
        { success: false, error: 'Portal sign-in is temporarily unavailable.' },
        { status: 500, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const activeFirm = (candidates ?? []).find(
      (row) => typeof row.email === 'string' && row.email.trim().toLowerCase() === rawEmail
    )

    if (!activeFirm) {
      // Uniform 200 prevents account enumeration of panel firm emails.
      return NextResponse.json(
        { success: true, message: UNIFORM_OK_MESSAGE },
        { status: 200, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    // Send 6-digit email OTP with create_user: false (never allows open self-registration).
    const otpRes = await fetch(`${cfg.url}/auth/v1/otp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: cfg.apiKey,
      },
      body: JSON.stringify({
        email: rawEmail,
        create_user: false,
      }),
      cache: 'no-store',
    })

    if (!otpRes.ok) {
      const errText = await otpRes.text().catch(() => '')
      console.error('Portal auth request-otp: Supabase OTP failed:', otpRes.status, errText.slice(0, 200))
      if (otpRes.status === 429) {
        return NextResponse.json(
          { success: false, error: 'Too many sign-in attempts. Please wait a minute and try again.' },
          { status: 429, headers: { 'Cache-Control': 'no-store' } }
        )
      }
      // Keep anti-enumeration uniform response if user is not yet provisioned in auth.users
      return NextResponse.json(
        { success: true, message: UNIFORM_OK_MESSAGE },
        { status: 200, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    return NextResponse.json(
      { success: true, message: UNIFORM_OK_MESSAGE },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (err) {
    console.error('Portal auth request-otp error:', err)
    return NextResponse.json(
      { success: false, error: 'Could not send sign-in code.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    )
  }
}
