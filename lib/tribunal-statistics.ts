/**
 * Employment Tribunal statistics for Great Britain: the only place these figures may be typed.
 *
 * Every value is copied from Ministry of Justice "Tribunal Statistics Quarterly, July to September 2026"
 * (published December 2026). The table name is given beside each block. When a new quarter is published,
 * update this file and public/data/moj-tribunal-backlog-2026.{csv,json} together.
 *
 * MoJ does NOT publish waiting times or open claims by region or hearing centre in this release.
 * Do not add them, or any estimate, without a published source.
 */

export const TRIBUNAL_RELEASE = {
  title: 'Tribunal Statistics Quarterly: July to September 2026',
  url: 'https://www.gov.uk/government/statistics/tribunals-statistics-quarterly-july-to-september-2026',
  period: 'July to September 2026',
  asAt: '30 September 2026',
} as const

export interface TribunalQuarter {
  /** Calendar label, e.g. "Jul to Sep 2026". */
  label: string
  /** MoJ financial-year label, e.g. "2026/27 Q2". */
  quarter: string
  received: number
  closed: number
  open: number
}

/** Single claims only. Tables S_2 (received), S_3 (closed) and S_4 (open at quarter end). */
export const SINGLE_CLAIMS_BY_QUARTER: readonly TribunalQuarter[] = [
  { label: 'Oct to Dec 2022', quarter: '2022/23 Q3', received: 7323, closed: 7752, open: 31005 },
  { label: 'Jan to Mar 2023', quarter: '2022/23 Q4', received: 8399, closed: 9109, open: 30355 },
  { label: 'Apr to Jun 2023', quarter: '2023/24 Q1', received: 8380, closed: 7039, open: 31689 },
  { label: 'Jul to Sep 2023', quarter: '2023/24 Q2', received: 8448, closed: 7741, open: 32372 },
  { label: 'Oct to Dec 2023', quarter: '2023/24 Q3', received: 7993, closed: 7014, open: 33312 },
  { label: 'Jan to Mar 2024', quarter: '2023/24 Q4', received: 9054, closed: 7986, open: 34382 },
  { label: 'Apr to Jun 2024', quarter: '2024/25 Q1', received: 9111, closed: 6650, open: 36847 },
  { label: 'Jul to Sep 2024', quarter: '2024/25 Q2', received: 8803, closed: 6523, open: 39135 },
  { label: 'Oct to Dec 2024', quarter: '2024/25 Q3', received: 8447, closed: 8717, open: 38827 },
  { label: 'Jan to Mar 2025', quarter: '2024/25 Q4', received: 9810, closed: 7237, open: 41396 },
  { label: 'Apr to Jun 2025', quarter: '2025/26 Q1', received: 10907, closed: 6496, open: 46245 },
  { label: 'Jul to Sep 2025', quarter: '2025/26 Q2', received: 11684, closed: 6635, open: 52083 },
  { label: 'Oct to Dec 2025', quarter: '2025/26 Q3', received: 13134, closed: 6282, open: 57669 },
  { label: 'Jan to Mar 2026', quarter: '2025/26 Q4', received: 14979, closed: 6964, open: 64157 },
  { label: 'Apr to Jun 2026', quarter: '2026/27 Q1', received: 13957, closed: 6121, open: 70018 },
  { label: 'Jul to Sep 2026', quarter: '2026/27 Q2', received: 15498, closed: 7100, open: 77074 },
]

export const LATEST_QUARTER = SINGLE_CLAIMS_BY_QUARTER[SINGLE_CLAIMS_BY_QUARTER.length - 1]
export const YEAR_EARLIER_QUARTER = SINGLE_CLAIMS_BY_QUARTER[SINGLE_CLAIMS_BY_QUARTER.length - 5]
export const OPEN_CLAIMS_ANNUAL_CHANGE_PCT = Math.round(
  (LATEST_QUARTER.open / YEAR_EARLIER_QUARTER.open - 1) * 100
)

/**
 * Table T_2: age of single claims when closed, in weeks. Covers claims closed for ANY reason,
 * including settled and withdrawn. It is not a waiting time for a hearing and must not be called one.
 */
export const WEEKS_TO_CLOSE = {
  latest: { period: 'July to September 2026', lowerQuartile: 20, median: 38, upperQuartile: 60, mean: 42 },
  yearEarlier: { period: 'July to September 2025', lowerQuartile: 14, median: 25, upperQuartile: 40, mean: 28 },
} as const

/**
 * Table ET_3_R, 2025/26: how complaints in closed single claims ended, as a percentage of 38,174 complaints
 * on the newer (Reform) case system. "Withdrawn" adds "Withdrawn" (26%) and "Dismissed upon withdrawal" (24%).
 * "At a hearing" adds "Successful at hearing" (5%) and "Unsuccessful at hearing" (5%).
 */
export const OUTCOMES_2025_26 = { settledThroughAcasPct: 27, withdrawnPct: 50, decidedAtHearingPct: 10 } as const

/** Annex C, table C_1_R: single claims received on the newer (Reform) case system, July to September 2026. */
export const CLAIMS_RECEIVED_BY_REGION = [
  { region: 'London', received: 4244 },
  { region: 'South East', received: 2372 },
  { region: 'Midlands', received: 1934 },
  { region: 'North West', received: 1374 },
  { region: 'South West', received: 993 },
  { region: 'Scotland', received: 843 },
  { region: 'North East', received: 805 },
  { region: 'Wales', received: 462 },
] as const
export const CLAIMS_RECEIVED_ALL_REGIONS = 13027

/** Shared wording, so guides and calculators describe the figure the same way. */
export const TIME_TO_CLOSE_SHORT = `Half of single claims closed had been open ${WEEKS_TO_CLOSE.latest.median} weeks or less`
export const TIME_TO_CLOSE_SENTENCE = `Ministry of Justice figures show that half of single claims closed in ${WEEKS_TO_CLOSE.latest.period} had been open for ${WEEKS_TO_CLOSE.latest.median} weeks or less, and about a quarter for more than ${WEEKS_TO_CLOSE.latest.upperQuartile} weeks. This covers claims closed for any reason, not only those that reached a hearing. It counts claims on the newer case system only. The Ministry of Justice advises caution, because some older closures were recorded in that quarter and the figures may be revised.`
