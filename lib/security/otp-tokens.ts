import crypto from 'crypto'

export interface OtpSessionTokenPayload {
  email: string
  formType: string
  issuedAt: number
  expiresAt: number
}

export const OTP_SESSION_TOKEN_TTL_MS = 15 * 60 * 1000 // 15 minutes

/**
 * Env vars tried, in order, for the HMAC signing secret. Anything that signs tokens
 * outside the deployment (e.g. the synthetic canary in GitHub Actions) must be given
 * the same variable the deployment resolves here, or its tokens will be rejected.
 */
export const OTP_SECRET_ENV_KEYS = ['OTP_TOKEN_SECRET', 'SUPABASE_SERVICE_ROLE_KEY', 'CRON_SECRET'] as const

/** Name (never the value) of the env var currently supplying the signing secret, or null. */
export function getOtpSecretSource(): (typeof OTP_SECRET_ENV_KEYS)[number] | null {
  return OTP_SECRET_ENV_KEYS.find((key) => Boolean(process.env[key])) ?? null
}

function getOtpSecret(): string {
  const source = getOtpSecretSource()
  const secret = source ? process.env[source] : undefined

  if (secret) return secret

  if (process.env.NODE_ENV === 'production') {
    throw new Error('Fatal: Security configuration error. No token signing secret configured in production.')
  }

  return 'settlementcheck-otp-token-hmac-sha256-secret-fallback'
}

/**
 * Constant-time string comparison using SHA-256 digests.
 * Guarantees fixed 32-byte buffers to avoid length-based RangeErrors or timing leaks in crypto.timingSafeEqual.
 */
export function timingSafeEqualStrings(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') {
    return false
  }
  const hashA = crypto.createHash('sha256').update(a).digest()
  const hashB = crypto.createHash('sha256').update(b).digest()
  return crypto.timingSafeEqual(hashA, hashB)
}

export const constantTimeStringEqual = timingSafeEqualStrings
export const constantTimeEqual = timingSafeEqualStrings

/**
 * Generates an HMAC-SHA256 signed OTP session verification token with a 15-minute expiration.
 * Format: `<base64url-payload>.<base64url-hmac-sha256-signature>`
 */
export function generateOtpSessionToken(email: string, formType: string): string {
  const normalizedEmail = email.trim().toLowerCase()
  const now = Date.now()
  const payload: OtpSessionTokenPayload = {
    email: normalizedEmail,
    formType: formType.trim(),
    issuedAt: now,
    expiresAt: now + OTP_SESSION_TOKEN_TTL_MS,
  }

  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const signature = crypto
    .createHmac('sha256', getOtpSecret())
    .update(encodedPayload)
    .digest('base64url')

  return `${encodedPayload}.${signature}`
}

/**
 * Decodes and validates the signature and format of an OTP session verification token.
 * Returns null if the token is invalid, tampered with, or malformed.
 */
export function decodeOtpSessionToken(token: string): OtpSessionTokenPayload | null {
  if (!token || typeof token !== 'string') {
    return null
  }

  const parts = token.split('.')
  if (parts.length !== 2) {
    return null
  }

  const [encodedPayload, signature] = parts
  if (!encodedPayload || !signature) {
    return null
  }

  const expectedSignature = crypto
    .createHmac('sha256', getOtpSecret())
    .update(encodedPayload)
    .digest('base64url')

  if (!timingSafeEqualStrings(signature, expectedSignature)) {
    return null
  }

  try {
    const rawJson = Buffer.from(encodedPayload, 'base64url').toString('utf-8')
    const parsed = JSON.parse(rawJson) as OtpSessionTokenPayload

    if (
      !parsed ||
      typeof parsed.email !== 'string' ||
      typeof parsed.formType !== 'string' ||
      typeof parsed.issuedAt !== 'number' ||
      typeof parsed.expiresAt !== 'number'
    ) {
      return null
    }

    return parsed
  } catch {
    return null
  }
}

/**
 * Verifies that an OTP session token:
 * 1. Has a valid HMAC-SHA256 signature
 * 2. Has not expired (within 15-minute TTL)
 * 3. Matches expectedEmail and expectedFormType
 */
export function verifyOtpSessionToken(
  token: string,
  expectedEmail: string,
  expectedFormType: string
): boolean {
  const payload = decodeOtpSessionToken(token)
  if (!payload) {
    return false
  }

  const now = Date.now()
  if (now > payload.expiresAt) {
    return false
  }

  const normalizedExpectedEmail = expectedEmail.trim().toLowerCase()
  const emailMatches = timingSafeEqualStrings(payload.email.toLowerCase(), normalizedExpectedEmail)
  const formTypeMatches = timingSafeEqualStrings(payload.formType, expectedFormType.trim())

  return emailMatches && formTypeMatches
}

export interface LeadRevisitTokenPayload {
  leadId: string
  email: string
  issuedAt: number
  expiresAt: number
}

export const LEAD_REVISIT_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000 // 30 days

/**
 * Generates an HMAC-SHA256 signed token authorizing a lead owner to revisit
 * and update their calculation figures for up to 30 days.
 */
export function generateLeadRevisitToken(leadId: string, email: string): string {
  const payload: LeadRevisitTokenPayload = {
    leadId: leadId.trim(),
    email: email.trim().toLowerCase(),
    issuedAt: Date.now(),
    expiresAt: Date.now() + LEAD_REVISIT_TOKEN_TTL_MS,
  }

  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const signature = crypto
    .createHmac('sha256', getOtpSecret())
    .update(`revisit:${encodedPayload}`)
    .digest('base64url')

  return `${encodedPayload}.${signature}`
}

/**
 * Verifies a lead revisit token's HMAC-SHA256 signature, expiration, and leadId binding.
 * Returns { leadId, email } if valid, or null otherwise.
 */
export function verifyLeadRevisitToken(
  token: string,
  expectedLeadId: string
): { leadId: string; email: string } | null {
  if (!token || typeof token !== 'string' || !expectedLeadId || typeof expectedLeadId !== 'string') {
    return null
  }

  const parts = token.split('.')
  if (parts.length !== 2) return null

  const [encodedPayload, signature] = parts
  if (!encodedPayload || !signature) return null

  const expectedSignature = crypto
    .createHmac('sha256', getOtpSecret())
    .update(`revisit:${encodedPayload}`)
    .digest('base64url')

  if (!timingSafeEqualStrings(signature, expectedSignature)) {
    return null
  }

  try {
    const rawJson = Buffer.from(encodedPayload, 'base64url').toString('utf-8')
    const parsed = JSON.parse(rawJson) as LeadRevisitTokenPayload
    if (
      !parsed ||
      typeof parsed.leadId !== 'string' ||
      typeof parsed.email !== 'string' ||
      typeof parsed.expiresAt !== 'number'
    ) {
      return null
    }
    if (Date.now() > parsed.expiresAt) {
      return null
    }
    if (!timingSafeEqualStrings(parsed.leadId, expectedLeadId.trim())) {
      return null
    }
    return { leadId: parsed.leadId, email: parsed.email.toLowerCase() }
  } catch {
    return null
  }
}
