/**
 * Reads every row of a query, one page at a time. PostgREST returns at most 1,000 rows per request,
 * so a single query silently truncates. Callers must order deterministically, for example
 * .order('created_at', { ascending: false }).order('id', { ascending: false }).
 * Build a fresh query inside fetchPage on every call.
 */
export type PageResult<T> = { data: T[] | null; error: { message: string } | null; count?: number | null }

export async function fetchAllPaged<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
  pageSize = 1000,
  maxRows = 50000
): Promise<{ rows: T[]; total: number | null }> {
  const rows: T[] = []
  let total: number | null = null
  for (let from = 0; ; from += pageSize) {
    const result = await fetchPage(from, from + pageSize - 1)
    if (result.error) throw new Error(result.error.message)
    if (from === 0 && typeof result.count === 'number') total = result.count
    const page = result.data ?? []
    rows.push(...page)
    if (rows.length > maxRows) {
      throw new Error(`More than ${maxRows} rows came back. Narrow the date range.`)
    }
    if (page.length < pageSize) break
  }
  if (total !== null && rows.length !== total) {
    throw new Error('The lead list changed while loading. Reload the page.')
  }
  return { rows, total }
}

export function chunk<T>(items: T[], size: number): T[][] {
  if (!Number.isInteger(size) || size < 1) throw new Error('chunk size must be a positive whole number')
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}
