/**
 * What the £30,000 termination payment threshold (set by Finance Act 1988 s.74) would be if it had
 * risen with consumer prices.
 *
 * Source: ONS, CPI index, all items, 2015=100 (series D7BT, dataset MM23), April values, release of
 * 16 December 2026. ONS values before 1997 are modelled estimates. Results are rounded to the nearest
 * £100 because the index is published to one decimal place.
 */
export const CPI_SOURCE = {
  name: 'ONS CPI index, all items (series D7BT)',
  url: 'https://www.ons.gov.uk/economy/inflationandpriceindices/timeseries/d7bt/mm23',
} as const

export const CPI_APRIL_1988 = 49.3

export const CPI_APRIL_BY_YEAR: Readonly<Record<number, number>> = {
  2000: 72.6, 2001: 73.4, 2002: 74.4, 2003: 75.5, 2004: 76.4, 2005: 77.8, 2006: 79.4, 2007: 81.6, 2008: 84.0,
  2009: 86.0, 2010: 89.2, 2011: 93.2, 2012: 96.0, 2013: 98.3, 2014: 100.1, 2015: 99.9, 2016: 100.2, 2017: 102.9,
  2018: 105.4, 2019: 107.6, 2020: 108.5, 2021: 110.1, 2022: 120.0, 2023: 130.4, 2024: 133.5, 2025: 138.2, 2026: 142.1,
}

/** £30,000 in April 1988 prices, expressed in April prices of the given year, to the nearest £100. */
export function cpiEquivalentOf30k(year: number): number {
  const index = CPI_APRIL_BY_YEAR[year]
  if (index === undefined) throw new Error(`No April CPI value for ${year}`)
  return Math.round((30000 * index) / CPI_APRIL_1988 / 100) * 100
}
