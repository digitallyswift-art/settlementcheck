import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { generateOtpSessionToken, timingSafeEqualStrings } from '@/lib/security/otp-tokens'
import { decideOtpFailedAttempt, OTP_MAX_FAILED_ATTEMPTS, planOtpFailedAttempt } from '@/lib/security/otp-attempt'
import { rateLimitRequest, getRateLimitHeaders } from '@/lib/security/rate-limiter'
import { logSecurityEvent } from '@/lib/security/security-logger'

export async function POST(req: NextRequest) {
  try {
    // ── 1. IP Sliding-window rate limit (15 verify attempts / 15 mins / IP) ──
    const ipCheck = rateLimitRequest(req, {
      endpoint: 'otp-verify-ip',
      limit: 15,
      windowMs: 15 * 60 * 1000,
    })

    if (!ipCheck.allowed) {
      logSecurityEvent({
        type: 'RATE_LIMIT_EXCEEDED',
        path: '/api/otp/verify',
        method: 'POST',
        ip: ipCheck.ip,
        reason: 'Too many OTP verification attempts from IP address',
      })
      return NextResponse.json(
        { success: false, message: 'Too many verification attempts from your network. Please wait 15 minutes before retrying.' },
        {
          status: 429,
          headers: getRateLimitHeaders(15, ipCheck.remaining, ipCheck.resetMs),
        }
      )
    }

    const { email, code, form_type } = await req.json()

    if (!email || !code || !form_type) {
      return NextResponse.json({ success: false, message: 'Missing required fields' }, { status: 400 })
    }

    const normalizedEmail = email.trim().toLowerCase()

    // Find the most recent unused, unexpired code for this email+form_type
    let query = supabase
      .from('otp_codes')
      .select('id, code, expires_at, used, attempts')
      .eq('email', normalizedEmail)
      .eq('form_type', form_type)
      .eq('used', false)
      .order('created_at', { ascending: false })
      .limit(1)
      .single()

    let { data, error } = await query
    let attemptsColumnMissing = false

    // Missing-column fallback: remove only after the owner confirms migration
    // 20261115_add_otp_attempts.sql is live (see docs/compliance/otp-attempts-runbook.md).
    if (error && error.message?.includes('attempts')) {
      attemptsColumnMissing = true
      console.error('[OTP verify] attempts column missing on otp_codes; using fallback select:', error.message)
      const fallback = await supabase
        .from('otp_codes')
        .select('id, code, expires_at, used')
        .eq('email', normalizedEmail)
        .eq('form_type', form_type)
        .eq('used', false)
        .order('created_at', { ascending: false })
        .limit(1)
        .single()
      data = fallback.data ? { ...fallback.data, attempts: 0 } : null
      error = fallback.error
    }

    if (error || !data) {
      return NextResponse.json({ success: false, message: 'Code not found or already used' }, { status: 200 })
    }

    const currentAttempts = typeof data.attempts === 'number' ? data.attempts : 0

    // Anti-Brute-Force Lockout Defense (SC-E-SEC-003):
    // Invalidate and reject if 5 or more failed attempts have already occurred
    if (currentAttempts >= OTP_MAX_FAILED_ATTEMPTS) {
      const { error: lockError } = await supabase
        .from('otp_codes')
        .update({ used: true })
        .eq('id', data.id)
      if (lockError) {
        console.error('[OTP verify] lockout update failed:', lockError.message)
      }
      return NextResponse.json(
        { success: false, message: 'Too many failed attempts. Please request a new verification code.' },
        { status: 200 }
      )
    }

    // Check expiry
    if (new Date(data.expires_at) < new Date()) {
      return NextResponse.json({ success: false, message: 'Code has expired. Please request a new one.' }, { status: 200 })
    }

    // Constant-time code verification
    const inputCode = String(code).trim()
    const storedCode = String(data.code).trim()
    const isCodeValid = timingSafeEqualStrings(storedCode, inputCode)

    if (!isCodeValid) {
      const plan = planOtpFailedAttempt(currentAttempts)

      // Increment attempt counter and permanently lock code if 5 failed attempts reached.
      // Check returned Supabase { error } explicitly (supabase-js does not throw on DB errors).
      const { error: attemptError } = await supabase
        .from('otp_codes')
        .update(plan.payload)
        .eq('id', data.id)

      if (attemptError) {
        console.error('[OTP verify] attempt counter update failed:', attemptError.message)
        if (plan.isLockedOut) {
          const { error: fallbackLockError } = await supabase
            .from('otp_codes')
            .update({ used: true })
            .eq('id', data.id)
          if (fallbackLockError) {
            console.error('[OTP verify] lockout fallback update failed:', fallbackLockError.message)
          }
        }
      }

      const decision = decideOtpFailedAttempt(currentAttempts, attemptError, attemptsColumnMissing)
      return NextResponse.json(
        { success: false, message: decision.message },
        { status: decision.status }
      )
    }

    // Code is valid: mark as used (fail closed if the update fails so the code cannot be replayed)
    const { error: consumeError } = await supabase
      .from('otp_codes')
      .update({ used: true })
      .eq('id', data.id)
    if (consumeError) {
      console.error('[OTP verify] failed to mark code as used:', consumeError.message)
      return NextResponse.json(
        { success: false, message: 'We could not verify your code right now. Please try again.' },
        { status: 500 }
      )
    }

    // Issue signed HMAC-SHA256 session verification token (SC-E-SEC-005, 15-minute TTL)
    const verificationToken = generateOtpSessionToken(normalizedEmail, form_type)

    return NextResponse.json({
      success: true,
      verificationToken,
    })
  } catch (err) {
    console.error('OTP verify error:', err)
    return NextResponse.json({ success: false, message: 'Internal server error' }, { status: 500 })
  }
}
