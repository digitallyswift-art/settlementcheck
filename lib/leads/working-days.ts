/**
 * Working-day arithmetic for the "we'll update you within 5 working days" promise.
 * Skips Saturdays, Sundays and England & Wales bank holidays.
 * Source for holidays: gov.uk/bank-holidays (england-and-wales). Extend before each new year.
 */

const ENGLAND_AND_WALES_BANK_HOLIDAYS = new Set<string>([
  // 2026
  '2026-01-01', // New Year's Day
  '2026-04-03', // Good Friday
  '2026-04-06', // Easter Monday
  '2026-05-04', // Early May bank holiday
  '2026-05-25', // Spring bank holiday
  '2026-08-31', // Summer bank holiday
  '2026-12-25', // Christmas Day
  '2026-12-28', // Boxing Day (substitute, 26 Dec is a Saturday)
  // 2027
  '2027-01-01', // New Year's Day
  '2027-03-26', // Good Friday
  '2027-03-29', // Easter Monday
  '2027-05-03', // Early May bank holiday
  '2027-05-31', // Spring bank holiday
  '2027-08-30', // Summer bank holiday
  '2027-12-27', // Christmas Day (substitute, 25 Dec is a Saturday)
  '2027-12-28', // Boxing Day (substitute, 26 Dec is a Sunday)
])

function toUtcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export function isWorkingDay(date: Date): boolean {
  const day = date.getUTCDay()
  if (day === 0 || day === 6) return false
  return !ENGLAND_AND_WALES_BANK_HOLIDAYS.has(toUtcDateKey(date))
}

/**
 * Adds n working days to `from`, keeping the time of day.
 * Negative n moves backwards. n = 0 returns a copy of `from`.
 */
export function addWorkingDays(from: Date, n: number): Date {
  const result = new Date(from.getTime())
  const step = n >= 0 ? 1 : -1
  let remaining = Math.abs(n)

  while (remaining > 0) {
    result.setUTCDate(result.getUTCDate() + step)
    if (isWorkingDay(result)) remaining -= 1
  }

  return result
}
