/**
 * Europe/London date and time helpers for the Leads CRM.
 *
 * Pure: no database, no network. The wall-clock conversion reproduces the two-pass offset method
 * used privately in claim-hold.ts, so day boundaries agree with the working-hours arithmetic.
 */
import { isWorkingDay } from './working-days'
import {
  DEFAULT_RECEIVED_RANGE,
  RECEIVED_RANGES,
  RECEIVED_RANGE_LABELS,
  type ReceivedRange,
  type ReceivedRangeView,
} from '@/lib/crm/crm-types'

const UK_TIME_ZONE = 'Europe/London'

const londonPartsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: UK_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

interface LondonParts {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
}

function londonParts(date: Date): LondonParts {
  const parts: Record<string, string> = {}
  for (const p of londonPartsFormatter.formatToParts(date)) {
    if (p.type !== 'literal') parts[p.type] = p.value
  }
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  }
}

function pad(n: number, width = 2): string {
  return String(n).padStart(width, '0')
}

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/

/** True for a real calendar date written as YYYY-MM-DD. */
export function isValidDateKey(s: unknown): s is string {
  if (typeof s !== 'string') return false
  const m = DATE_KEY_RE.exec(s)
  if (!m) return false
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  const t = new Date(Date.UTC(y, mo - 1, d, 12))
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d
}

function parseKey(key: string): { y: number; m: number; d: number } {
  if (!isValidDateKey(key)) throw new Error(`Invalid date key: ${key}`)
  const m = DATE_KEY_RE.exec(key) as RegExpExecArray
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) }
}

/** 'YYYY-MM-DD' for the London calendar day containing the instant. */
export function londonDateKey(date: Date): string {
  const p = londonParts(date)
  return `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}`
}

/** UTC instant for a London wall-clock time on a London calendar day. */
export function londonWallClockToUtc(dateKey: string, hour: number, minute: number): Date {
  const { y, m, d } = parseKey(dateKey)
  const asIfUtc = Date.UTC(y, m - 1, d, hour, minute)
  let guess = asIfUtc
  // Two passes settle the offset (0 or 60 minutes) even on clock-change days.
  for (let i = 0; i < 2; i++) {
    const p = londonParts(new Date(guess))
    const shownAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute)
    guess = asIfUtc - (shownAsUtc - guess)
  }
  return new Date(guess)
}

/** Start of a London calendar day, as a UTC instant. */
export function londonMidnightUtc(dateKey: string): Date {
  return londonWallClockToUtc(dateKey, 0, 0)
}

/** Adds (or subtracts) whole calendar days to a date key. */
export function addDaysToDateKey(key: string, n: number): string {
  const { y, m, d } = parseKey(key)
  const t = new Date(Date.UTC(y, m - 1, d, 12))
  t.setUTCDate(t.getUTCDate() + n)
  return `${pad(t.getUTCFullYear(), 4)}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`
}

/** Hour of day (0 to 23) in London. */
export function londonHour(date: Date): number {
  return londonParts(date).hour
}

/** 0 in GMT, 60 in BST. */
export function londonUtcOffsetMinutes(date: Date): 0 | 60 {
  const p = londonParts(date)
  const shownAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute)
  const actual = Math.floor(date.getTime() / 60000) * 60000
  return Math.round((shownAsUtc - actual) / 60000) >= 30 ? 60 : 0
}

/** Working day (Monday to Friday, not an England and Wales bank holiday) by London calendar date. */
export function isLondonWorkingDay(date: Date): boolean {
  const p = londonParts(date)
  return isWorkingDay(new Date(Date.UTC(p.year, p.month - 1, p.day, 12)))
}

export type ResolvedReceivedRange =
  | { ok: true; fromIso: string | null; toIsoExclusive: string | null; view: ReceivedRangeView }
  | { ok: false; message: string }

const ROLLING_DAYS: Partial<Record<ReceivedRange, number>> = { '7d': 7, '30d': 30, '90d': 90 }
const BAD_DATE_MESSAGE = 'Enter dates as YYYY-MM-DD.'

/**
 * Turns the received-date filter into UTC bounds on London day boundaries.
 * view.from and view.to are London date keys (or null when unbounded).
 */
export function resolveReceivedRange(
  input: { range?: string; from?: string; to?: string },
  now: Date
): ResolvedReceivedRange {
  const raw = input.range === undefined || input.range === '' ? DEFAULT_RECEIVED_RANGE : input.range
  if (!(RECEIVED_RANGES as readonly string[]).includes(raw)) {
    return { ok: false, message: 'Choose a received range from the list.' }
  }
  const key = raw as ReceivedRange

  if (key === 'all') {
    return {
      ok: true,
      fromIso: null,
      toIsoExclusive: null,
      view: { key, from: null, to: null, label: RECEIVED_RANGE_LABELS.all },
    }
  }

  const days = ROLLING_DAYS[key]
  if (days !== undefined) {
    const fromKey = addDaysToDateKey(londonDateKey(now), -(days - 1))
    return {
      ok: true,
      fromIso: londonMidnightUtc(fromKey).toISOString(),
      toIsoExclusive: null,
      view: { key, from: fromKey, to: null, label: RECEIVED_RANGE_LABELS[key] },
    }
  }

  // custom
  if (!isValidDateKey(input.from) || !isValidDateKey(input.to)) {
    return { ok: false, message: BAD_DATE_MESSAGE }
  }
  if (input.from > input.to) {
    return { ok: false, message: 'The start date must be on or before the end date.' }
  }
  return {
    ok: true,
    fromIso: londonMidnightUtc(input.from).toISOString(),
    toIsoExclusive: londonMidnightUtc(addDaysToDateKey(input.to, 1)).toISOString(),
    view: {
      key,
      from: input.from,
      to: input.to,
      label: `${RECEIVED_RANGE_LABELS.custom}: ${input.from} to ${input.to}`,
    },
  }
}
