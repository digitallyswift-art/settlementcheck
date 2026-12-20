/**
 * Working time elapsed between two instants (09:00 to 17:30 London, working days only).
 *
 * addWorkingHours only moves forwards, so this finds the largest whole number of minutes m with
 * addWorkingHours(from, m / 60) <= to, by binary search. It adds no working-time rules of its own.
 * Only call it for rows on the current page and the detail page, never for every lead.
 */
import { addWorkingHours, WORKING_DAY_END, WORKING_DAY_START } from './claim-hold'

const WORKING_DAY_MINUTES =
  WORKING_DAY_END.hour * 60 + WORKING_DAY_END.minute - (WORKING_DAY_START.hour * 60 + WORKING_DAY_START.minute)

export const ELAPSED_CAP_WORKING_DAYS = 60
/** 60 working days in minutes. addWorkingHours throws beyond about 400 working days. */
export const ELAPSED_CAP_MINUTES = ELAPSED_CAP_WORKING_DAYS * WORKING_DAY_MINUTES

export function workingMinutesBetween(from: Date, to: Date): { minutes: number; capped: boolean } {
  if (!(to.getTime() > from.getTime())) return { minutes: 0, capped: false }

  const fits = (m: number) => addWorkingHours(from, m / 60).getTime() <= to.getTime()

  if (fits(ELAPSED_CAP_MINUTES)) return { minutes: ELAPSED_CAP_MINUTES, capped: true }

  let lo = 0 // always fits
  let hi = ELAPSED_CAP_MINUTES // never fits
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2)
    if (fits(mid)) lo = mid
    else hi = mid
  }
  return { minutes: lo, capped: false }
}

export function formatWorkingDuration(minutes: number, capped: boolean): string {
  if (capped) return `More than ${ELAPSED_CAP_WORKING_DAYS} working days`
  if (minutes < 60) return 'Under 1 working hour'
  if (minutes < WORKING_DAY_MINUTES) {
    const h = Math.floor(minutes / 60)
    return h === 1 ? '1 working hour' : `${h} working hours`
  }
  const d = Math.floor(minutes / WORKING_DAY_MINUTES)
  return d === 1 ? '1 working day' : `${d} working days`
}
