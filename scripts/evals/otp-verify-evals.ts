/**
 * Deterministic unit and contract tests for OTP attempt-counter error handling and lockout.
 * Zero DB / network calls. Run via `npx tsx scripts/evals/otp-verify-evals.ts`.
 */
import fs from 'node:fs'
import path from 'node:path'
import {
  decideOtpFailedAttempt,
  OTP_MAX_FAILED_ATTEMPTS,
  planOtpFailedAttempt,
} from '../../lib/security/otp-attempt'

let passed = 0
let failed = 0

function assert(cond: unknown, label: string): void {
  if (cond) {
    passed++
  } else {
    failed++
    console.error(`FAIL: ${label}`)
  }
}

function assertEq<T>(actual: T, expected: T, label: string): void {
  if (actual === expected) {
    passed++
  } else {
    failed++
    console.error(`FAIL: ${label} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`)
  }
}

// ---------------------------------------------------------------------------
// 1. Successful update path (attempts 1 through 4)
// ---------------------------------------------------------------------------
{
  for (let current = 0; current < OTP_MAX_FAILED_ATTEMPTS - 1; current++) {
    const plan = planOtpFailedAttempt(current)
    assertEq(plan.nextAttempts, current + 1, `attempt ${current + 1} increments counter`)
    assertEq(plan.isLockedOut, false, `attempt ${current + 1} does not lock out yet`)
    assertEq(plan.payload.attempts, current + 1, `attempt ${current + 1} payload.attempts`)
    assertEq(plan.payload.used, undefined, `attempt ${current + 1} payload does not set used`)

    const decision = decideOtpFailedAttempt(current, null, false)
    assertEq(decision.accept, false, `attempt ${current + 1} refused`)
    assertEq(decision.lockedOut, false, `attempt ${current + 1} not locked out`)
    assertEq(decision.shouldLogError, false, `attempt ${current + 1} has no error to log`)
    const rem = OTP_MAX_FAILED_ATTEMPTS - (current + 1)
    assertEq(
      decision.message,
      `Incorrect code. ${rem} ${rem === 1 ? 'attempt' : 'attempts'} remaining.`,
      `attempt ${current + 1} remaining message`
    )
  }
}

// ---------------------------------------------------------------------------
// 2. Fifth wrong attempt sets used = true and locks out
// ---------------------------------------------------------------------------
{
  const plan = planOtpFailedAttempt(4)
  assertEq(plan.nextAttempts, 5, '5th wrong attempt sets nextAttempts = 5')
  assertEq(plan.isLockedOut, true, '5th wrong attempt triggers lockout')
  assertEq(plan.payload.attempts, 5, '5th wrong attempt payload.attempts = 5')
  assertEq(plan.payload.used, true, '5th wrong attempt sets used = true in update payload')

  const decision = decideOtpFailedAttempt(4, null, false)
  assertEq(decision.accept, false, '5th wrong attempt refused')
  assertEq(decision.lockedOut, true, '5th wrong attempt decision lockedOut = true')
  assertEq(decision.shouldLogError, false, '5th wrong attempt with clean DB write has no error')
  assertEq(
    decision.message,
    'Too many failed attempts. Please request a new verification code.',
    '5th wrong attempt returns lockout message'
  )
}

// ---------------------------------------------------------------------------
// 3. Failed counter update logs error and refuses attempt (fail closed)
// ---------------------------------------------------------------------------
{
  const dbErr = { message: 'connection terminated unexpectedly' }
  const decision = decideOtpFailedAttempt(1, dbErr, false)
  assertEq(decision.accept, false, 'failed counter update never accepts attempt')
  assertEq(decision.shouldLogError, true, 'failed counter update flags error for console.error')
  assertEq(decision.status, 200, 'failed counter update returns generic wrong-code status')
  assert(
    decision.message === 'Incorrect code. Please check the code and try again.',
    'failed counter update returns generic wrong-code message without promising free retries'
  )

  const fifthDbErr = decideOtpFailedAttempt(4, dbErr, false)
  assertEq(fifthDbErr.accept, false, '5th attempt with DB error still refused')
  assertEq(fifthDbErr.lockedOut, true, '5th attempt with DB error still reports lockout')
  assertEq(fifthDbErr.shouldLogError, true, '5th attempt DB error flagged for logging')
}

// ---------------------------------------------------------------------------
// 4. Missing-column fallback (retained until migration confirmed)
// ---------------------------------------------------------------------------
{
  const colErr = { message: "Could not find the 'attempts' column of 'otp_codes' in the schema cache" }
  const decision = decideOtpFailedAttempt(0, colErr, true)
  assertEq(decision.accept, false, 'missing-column fallback refuses wrong code')
  assertEq(decision.shouldLogError, true, 'missing-column fallback logs error')
  assertEq(decision.message, 'Incorrect code. 4 attempts remaining.', 'missing-column fallback preserves pre-migration message')
}

// ---------------------------------------------------------------------------
// 5. Static route contract checks on verify/route.ts and send/route.ts
// ---------------------------------------------------------------------------
{
  const root = process.cwd()
  const verifySrc = fs.readFileSync(path.join(root, 'app/api/otp/verify/route.ts'), 'utf8')
  const sendSrc = fs.readFileSync(path.join(root, 'app/api/otp/send/route.ts'), 'utf8')

  // Verify route must not wrap otp_codes updates in silent try/catch
  assert(!verifySrc.includes('catch {'), 'verify route has no bare catch block swallowing errors')
  assert(verifySrc.includes('const { error: attemptError } = await supabase'), 'verify route captures attemptError explicitly')
  assert(verifySrc.includes('const { error: lockError } = await supabase'), 'verify route captures lockError explicitly')
  assert(verifySrc.includes('const { error: consumeError } = await supabase'), 'verify route captures consumeError explicitly')
  assert(verifySrc.includes("console.error('[OTP verify] attempt counter update failed:'"), 'verify route logs attemptError with console.error')
  assert(verifySrc.includes('otp-attempts-runbook.md'), 'verify route documents fallback removal condition')

  // Send route must check invalidateError and document fallback removal condition
  assert(sendSrc.includes('const { error: invalidateError } = await supabase'), 'send route captures invalidateError explicitly')
  assert(sendSrc.includes("console.error('[OTP send] failed to invalidate previous unused codes:'"), 'send route logs invalidateError')
  assert(sendSrc.includes('otp-attempts-runbook.md'), 'send route documents fallback removal condition')

  // Neither route logs the OTP code, email, or row id in the new error logs
  const errorLogLines = [...verifySrc.split('\n'), ...sendSrc.split('\n')].filter((l) =>
    l.includes('[OTP verify]') || l.includes('[OTP send]')
  )
  assert(errorLogLines.length >= 6, 'all new OTP error logs are present')
  for (const line of errorLogLines) {
    assert(
      !line.includes('normalizedEmail') && !line.includes('storedCode') && !line.includes('inputCode') && !line.includes('data.id'),
      `OTP error log never leaks code, email, or id: ${line.trim()}`
    )
  }
}

console.log(`OTP verify evals: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
