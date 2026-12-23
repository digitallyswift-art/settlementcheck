/**
 * 30-day duplicate lead detection on normalised email or UK phone number.
 * Pure TypeScript: no database, no network.
 * Excludes self, test leads (benchmark_data.is_test), and erased leads.
 */
import type { DuplicateLeadMatch, LeadBenchmarkData } from '@/lib/crm/crm-types'

export const DUPLICATE_WINDOW_DAYS = 30
const MS_PER_DAY = 24 * 60 * 60 * 1000

export interface DuplicateCandidate {
  id: string
  created_at: string
  email: string | null
  phone: string | null
  closed_reason: string | null
  benchmark_data: LeadBenchmarkData | null
}

/** Lowercases and trims an email address. Returns null for empty or erased placeholders. */
export function normalizeEmail(email: string | null | undefined): string | null {
  if (!email) return null
  const clean = email.trim().toLowerCase()
  if (!clean || clean.endsWith('@erased.invalid')) return null
  return clean
}

/**
 * Normalises a UK telephone number to a national digit string starting with '0'.
 * Strips whitespace, hyphens, parentheses, and dots. Converts +44 / 0044 / 44 prefixes to 0.
 * Returns null if fewer than 10 digits remain (prevents false matches on partial inputs).
 */
export function normalizeUkPhone(phone: string | null | undefined): string | null {
  if (!phone) return null
  const raw = phone.trim()
  if (!raw) return null

  let digits = raw.replace(/\D/g, '')
  if (digits.startsWith('0044')) {
    digits = `0${digits.slice(4)}`
  } else if (digits.startsWith('44') && digits.length >= 11 && digits.length <= 13) {
    digits = `0${digits.slice(2)}`
  }
  // Handle accidental '+44 (0) 7700...' which becomes '007700...'
  if (digits.startsWith('00') && digits.length === 12 && digits[2] === '7') {
    digits = digits.slice(1)
  }

  if (digits.length < 10 || digits.length > 12) return null
  return digits
}

function isExcludedLead(lead: DuplicateCandidate): boolean {
  if (lead.closed_reason === 'erased') return true
  if (lead.benchmark_data?.is_test === true) return true
  return false
}

/**
 * Finds candidate leads matching `target` by normalised email or UK phone
 * within `windowDays` (default 30 days) of `target.created_at`.
 * Returns matches ordered most recent first.
 */
export function findDuplicateLeads(
  target: DuplicateCandidate,
  candidates: DuplicateCandidate[],
  windowDays: number = DUPLICATE_WINDOW_DAYS
): DuplicateLeadMatch[] {
  if (isExcludedLead(target)) return []

  const targetMs = Date.parse(target.created_at)
  if (Number.isNaN(targetMs)) return []

  const targetEmail = normalizeEmail(target.email)
  const targetPhone = normalizeUkPhone(target.phone)
  if (!targetEmail && !targetPhone) return []

  const maxDeltaMs = windowDays * MS_PER_DAY
  const matches: DuplicateLeadMatch[] = []

  for (const cand of candidates) {
    if (cand.id === target.id) continue
    if (isExcludedLead(cand)) continue

    const candMs = Date.parse(cand.created_at)
    if (Number.isNaN(candMs)) continue
    if (Math.abs(targetMs - candMs) > maxDeltaMs) continue

    const matchOn: ('email' | 'phone')[] = []
    const candEmail = normalizeEmail(cand.email)
    const candPhone = normalizeUkPhone(cand.phone)

    if (targetEmail && candEmail && targetEmail === candEmail) {
      matchOn.push('email')
    }
    if (targetPhone && candPhone && targetPhone === candPhone) {
      matchOn.push('phone')
    }

    if (matchOn.length > 0) {
      matches.push({
        id: cand.id,
        createdAt: cand.created_at,
        matchOn,
      })
    }
  }

  return matches.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
}
