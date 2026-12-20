/**
 * How long a matched panel firm holds a lead before it moves to another firm.
 *
 * The hold counts UK working hours only: 09:00 to 17:30 Europe/London, Monday to Friday,
 * excluding England & Wales bank holidays (see working-days.ts). A lead that arrives on
 * Friday evening is therefore still held by the first firm until Monday afternoon.
 *
 * Single source of truth: the territorial lock, the SLA watchdog cascade, the eval suite
 * and any copy that states the hold length must read these values.
 */
import { isWorkingDay } from './working-days'

export const CLAIM_HOLD_WORKING_HOURS = 4
export const WORKING_DAY_START = { hour: 9, minute: 0 }
export const WORKING_DAY_END = { hour: 17, minute: 30 }

const UK_TIME_ZONE = 'Europe/London'
const MINUTE_MS = 60 * 1000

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
  month: number // 1-12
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

/** UTC instant for a London wall-clock time. Correct across GMT/BST changes for 09:00 and 17:30. */
function londonWallClockToUtc(year: number, month: number, day: number, hour: number, minute: number): Date {
  const asIfUtc = Date.UTC(year, month - 1, day, hour, minute)
  let guess = asIfUtc
  // Two passes settle the offset (0 or 60 minutes) even on clock-change days.
  for (let i = 0; i < 2; i++) {
    const p = londonParts(new Date(guess))
    const shownAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute)
    guess = asIfUtc - (shownAsUtc - guess)
  }
  return new Date(guess)
}

function isLondonWorkingDate(year: number, month: number, day: number): boolean {
  // Noon UTC sits on the same calendar date as London all year round.
  return isWorkingDay(new Date(Date.UTC(year, month - 1, day, 12, 0)))
}

/** Start of the next working day (09:00 London) strictly after the given London date. */
function nextWorkingDayStart(year: number, month: number, day: number): Date {
  const cursor = new Date(Date.UTC(year, month - 1, day, 12, 0))
  do {
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  } while (!isWorkingDay(cursor))
  return londonWallClockToUtc(
    cursor.getUTCFullYear(),
    cursor.getUTCMonth() + 1,
    cursor.getUTCDate(),
    WORKING_DAY_START.hour,
    WORKING_DAY_START.minute
  )
}

/**
 * Adds `hours` of UK working time to `from`.
 * Time outside 09:00 to 17:30 London on working days does not count.
 */
export function addWorkingHours(from: Date, hours: number): Date {
  if (!Number.isFinite(hours) || hours < 0) {
    throw new Error(`addWorkingHours: hours must be a non-negative number, got ${hours}`)
  }
  let remainingMs = Math.round(hours * 60) * MINUTE_MS
  let cursor = new Date(from.getTime())

  // Bounded loop: each pass either finishes or moves to the next working day.
  for (let guard = 0; guard < 400; guard++) {
    const p = londonParts(cursor)
    const dayStart = londonWallClockToUtc(p.year, p.month, p.day, WORKING_DAY_START.hour, WORKING_DAY_START.minute)
    const dayEnd = londonWallClockToUtc(p.year, p.month, p.day, WORKING_DAY_END.hour, WORKING_DAY_END.minute)

    if (!isLondonWorkingDate(p.year, p.month, p.day) || cursor.getTime() >= dayEnd.getTime()) {
      cursor = nextWorkingDayStart(p.year, p.month, p.day)
      continue
    }
    if (cursor.getTime() < dayStart.getTime()) {
      cursor = dayStart
    }
    if (remainingMs === 0) return cursor

    const availableMs = dayEnd.getTime() - cursor.getTime()
    if (remainingMs <= availableMs) {
      return new Date(cursor.getTime() + remainingMs)
    }
    remainingMs -= availableMs
    cursor = nextWorkingDayStart(p.year, p.month, p.day)
  }
  throw new Error('addWorkingHours: no working time found within 400 days (bank holiday list may be wrong)')
}

/** When a hold that starts now (or at `from`) ends. */
export function claimHoldExpiresAt(from: Date = new Date()): Date {
  return addWorkingHours(from, CLAIM_HOLD_WORKING_HOURS)
}

/** Plain-English length for copy, e.g. "4 working hours". Pair with CLAIM_HOLD_HOURS_NOTE. */
export const CLAIM_HOLD_LABEL = `${CLAIM_HOLD_WORKING_HOURS} working hours`
export const CLAIM_HOLD_HOURS_NOTE = '9am to 5:30pm UK time, Monday to Friday, excluding England and Wales bank holidays'

/** Formats a hold end time for UK readers, e.g. "Mon 21 Dec, 13:00". Never throws. */
export function formatHoldEnd(date: Date): string {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return 'an unrecorded time'
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: UK_TIME_ZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date)
}
