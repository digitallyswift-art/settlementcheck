/**
 * Pure decision logic for OTP failed-attempt tracking and fail-closed lockout.
 * Zero DB or network calls so it can be unit-tested deterministically.
 */

export const OTP_MAX_FAILED_ATTEMPTS = 5

export interface OtpAttemptUpdatePlan {
  nextAttempts: number
  isLockedOut: boolean
  payload: { attempts: number; used?: boolean }
}

export interface OtpAttemptDecision {
  accept: false
  status: 200
  lockedOut: boolean
  shouldLogError: boolean
  message: string
}

/**
 * Computes the next attempt count and Supabase update payload for a wrong OTP code.
 * On the 5th failed attempt, permanently invalidates the code (`used: true`).
 */
export function planOtpFailedAttempt(currentAttempts: number): OtpAttemptUpdatePlan {
  const safeCurrent =
    Number.isFinite(currentAttempts) && currentAttempts >= 0 ? Math.floor(currentAttempts) : 0
  const nextAttempts = safeCurrent + 1
  const isLockedOut = nextAttempts >= OTP_MAX_FAILED_ATTEMPTS

  return {
    nextAttempts,
    isLockedOut,
    payload: isLockedOut ? { attempts: nextAttempts, used: true } : { attempts: nextAttempts },
  }
}

/**
 * Decides the response for a failed OTP verification attempt given the DB update result.
 * Fails closed: if the counter update returns an error, the error must be logged and the
 * attempt is always refused with a generic wrong-code response (never accepted).
 */
export function decideOtpFailedAttempt(
  currentAttempts: number,
  updateError: { message?: string } | null | undefined,
  attemptsColumnMissing = false
): OtpAttemptDecision {
  const { nextAttempts, isLockedOut } = planOtpFailedAttempt(currentAttempts)

  if (updateError) {
    // Fallback while `otp_codes.attempts` migration is pending.
    // Remove only after the owner confirms migration 20261115_add_otp_attempts.sql
    // (see docs/compliance/otp-attempts-runbook.md).
    if (attemptsColumnMissing || updateError.message?.includes('attempts')) {
      const remainingAttempts = Math.max(0, OTP_MAX_FAILED_ATTEMPTS - nextAttempts)
      return {
        accept: false,
        status: 200,
        lockedOut: false,
        shouldLogError: true,
        message: `Incorrect code. ${remainingAttempts} ${remainingAttempts === 1 ? 'attempt' : 'attempts'} remaining.`,
      }
    }

    // Fail closed on any unexpected DB write error: log the error and return a generic
    // wrong-code response without promising free retries.
    return {
      accept: false,
      status: 200,
      lockedOut: isLockedOut,
      shouldLogError: true,
      message: isLockedOut
        ? 'Too many failed attempts. Please request a new verification code.'
        : 'Incorrect code. Please check the code and try again.',
    }
  }

  if (isLockedOut) {
    return {
      accept: false,
      status: 200,
      lockedOut: true,
      shouldLogError: false,
      message: 'Too many failed attempts. Please request a new verification code.',
    }
  }

  const remainingAttempts = OTP_MAX_FAILED_ATTEMPTS - nextAttempts
  return {
    accept: false,
    status: 200,
    lockedOut: false,
    shouldLogError: false,
    message: `Incorrect code. ${remainingAttempts} ${remainingAttempts === 1 ? 'attempt' : 'attempts'} remaining.`,
  }
}
