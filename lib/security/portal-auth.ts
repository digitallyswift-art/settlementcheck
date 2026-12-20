import type { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

const cleanEnv = (val?: string) => (val || '').replace(/['"]/g, '').trim()

export const PORTAL_ACCESS_COOKIE = 'sb-access-token'
export const PORTAL_REFRESH_COOKIE = 'sb-refresh-token'

export interface PortalFirmSession {
  firmId: string
  firmName: string
  sraNumber: string
  email: string
  authUserId: string
  officePostcode: string
  coverageRadiusMiles: number
  exclusiveOutwardCodes: string[]
  territoryLabel: string
}

export function getSupabaseAuthConfig(): { url: string; apiKey: string } | null {
  const url = cleanEnv(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL)
  const serviceKey = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY)
  const anonKey = cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  const validAnon = anonKey && !anonKey.toLowerCase().startsWith('your-') && !anonKey.includes('placeholder') ? anonKey : ''
  const apiKey = serviceKey || validAnon
  if (!url || !apiKey) return null
  return { url, apiKey }
}

interface SupabaseAuthUser {
  id: string
  email: string
  emailVerified: boolean
}

async function fetchSupabaseUser(accessToken: string): Promise<SupabaseAuthUser | null> {
  if (!accessToken) return null
  try {
    const { data, error } = await supabase.auth.getUser(accessToken)
    if (error || !data?.user) return null
    const id = typeof data.user.id === 'string' ? data.user.id.trim() : ''
    const email = typeof data.user.email === 'string' ? data.user.email.trim().toLowerCase() : ''
    const emailVerified = Boolean(data.user.email_confirmed_at || data.user.confirmed_at)
    if (!id || !email) return null
    return { id, email, emailVerified }
  } catch {
    return null
  }
}

interface PanelFirmRow {
  id: string
  firm_name: string
  sra_number: string
  email: string
  auth_user_id: string | null
  office_postcode: string
  coverage_radius_miles: number
  exclusive_outward_codes: string[] | null
  status: string
}

const PANEL_SESSION_COLUMNS =
  'id, firm_name, sra_number, email, auth_user_id, office_postcode, coverage_radius_miles, exclusive_outward_codes, status'

function toPortalFirmSession(row: PanelFirmRow, authUserId: string, email: string): PortalFirmSession {
  const outwardCodes = Array.isArray(row.exclusive_outward_codes)
    ? row.exclusive_outward_codes.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
    : []
  const postcode = (row.office_postcode || '').trim()
  const radius = Number(row.coverage_radius_miles || 0)
  return {
    firmId: row.id,
    firmName: row.firm_name,
    sraNumber: row.sra_number,
    email,
    authUserId,
    officePostcode: postcode,
    coverageRadiusMiles: radius,
    exclusiveOutwardCodes: outwardCodes,
    territoryLabel: postcode && radius > 0 ? `${postcode} · ${radius} mi` : postcode || 'UK Panel Area',
  }
}

/**
 * Verifies a Supabase access token and resolves the active `solicitor_panel` firm.
 * Binds `auth_user_id` once if the active firm row was pre-provisioned by email.
 */
export async function resolvePortalFirmByToken(accessToken: string): Promise<PortalFirmSession | null> {
  const authUser = await fetchSupabaseUser(accessToken)
  if (!authUser || !authUser.emailVerified) return null

  // 1. Primary lookup: strict auth_user_id binding
  const { data: byAuthId, error: byAuthErr } = await supabase
    .from('solicitor_panel')
    .select(PANEL_SESSION_COLUMNS)
    .eq('auth_user_id', authUser.id)
    .eq('status', 'active')
    .maybeSingle()

  if (byAuthErr) {
    console.error('Portal auth: failed to query solicitor_panel by auth_user_id:', byAuthErr.message)
    return null
  }
  if (byAuthId) {
    return toPortalFirmSession(byAuthId as PanelFirmRow, authUser.id, authUser.email)
  }

  // 2. One-time bind fallback: match active firm by exact email where auth_user_id is still null
  const { data: byEmail, error: byEmailErr } = await supabase
    .from('solicitor_panel')
    .select(PANEL_SESSION_COLUMNS)
    .ilike('email', authUser.email)
    .is('auth_user_id', null)
    .eq('status', 'active')
    .maybeSingle()

  if (byEmailErr || !byEmail) {
    return null
  }

  const row = byEmail as PanelFirmRow
  if (row.email.trim().toLowerCase() !== authUser.email) {
    return null
  }

  const { error: bindErr } = await supabase
    .from('solicitor_panel')
    .update({ auth_user_id: authUser.id, updated_at: new Date().toISOString() })
    .eq('id', row.id)
    .is('auth_user_id', null)

  if (bindErr) {
    console.error('Portal auth: failed to bind auth_user_id:', bindErr.message)
    return null
  }

  return toPortalFirmSession(row, authUser.id, authUser.email)
}

export function extractPortalAccessToken(req: NextRequest): string {
  const authHeader = req.headers.get('authorization')
  if (authHeader?.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim()
    if (bearer) return bearer
  }
  const cookieToken =
    req.cookies.get(PORTAL_ACCESS_COOKIE)?.value?.trim() ||
    req.cookies.get('supabase-auth-token')?.value?.trim() ||
    ''
  return cookieToken
}

export async function verifyPortalFirmRequest(req: NextRequest): Promise<PortalFirmSession | null> {
  const token = extractPortalAccessToken(req)
  if (!token) return null
  return resolvePortalFirmByToken(token)
}

export function setPortalSessionCookies(
  res: NextResponse,
  accessToken: string,
  refreshToken?: string | null,
  expiresInSeconds?: number
): void {
  const isProd = process.env.NODE_ENV === 'production'
  const accessMaxAge =
    typeof expiresInSeconds === 'number' && Number.isFinite(expiresInSeconds) && expiresInSeconds > 0
      ? Math.min(Math.floor(expiresInSeconds), 60 * 60 * 24)
      : 60 * 60

  res.cookies.set(PORTAL_ACCESS_COOKIE, accessToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: accessMaxAge,
  })

  if (refreshToken) {
    res.cookies.set(PORTAL_REFRESH_COOKIE, refreshToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    })
  }
}

export function clearPortalSessionCookies(res: NextResponse): void {
  const isProd = process.env.NODE_ENV === 'production'
  for (const name of [PORTAL_ACCESS_COOKIE, PORTAL_REFRESH_COOKIE, 'supabase-auth-token']) {
    res.cookies.set(name, '', {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    })
  }
}
