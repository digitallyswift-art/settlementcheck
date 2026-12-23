/** Parses the list request (web address parameters or POST body). Pure. */
import {
  CRM_TABS,
  RECEIVED_RANGES,
  type CrmTab,
  type LeadListRequest,
  type ReceivedRange,
} from './crm-types'

export type ParsedListQuery = Required<Omit<LeadListRequest, 'from' | 'to' | 'q'>> & {
  from?: string
  to?: string
  q: string
}

const MAX_SEARCH_LENGTH = 200

export function parseListQuery(
  input: Record<string, unknown>
): { ok: true; query: ParsedListQuery } | { ok: false; message: string } {
  const rawTab = input.tab
  let tab: CrmTab = 'needs_action'
  if (rawTab !== undefined && rawTab !== null && rawTab !== '') {
    if (typeof rawTab !== 'string' || !(CRM_TABS as readonly string[]).includes(rawTab)) {
      return { ok: false, message: 'Choose a tab from the list.' }
    }
    tab = rawTab as CrmTab
  }

  const rawRange = input.range
  let range: ReceivedRange = 'all'
  if (rawRange !== undefined && rawRange !== null && rawRange !== '') {
    if (typeof rawRange !== 'string' || !(RECEIVED_RANGES as readonly string[]).includes(rawRange)) {
      return { ok: false, message: 'Choose a received range from the list.' }
    }
    range = rawRange as ReceivedRange
  }

  const from = typeof input.from === 'string' && input.from ? input.from : undefined
  const to = typeof input.to === 'string' && input.to ? input.to : undefined
  const test = input.test === true || input.test === '1' || input.test === 'true'

  let page = 1
  const rawPage = input.page
  if (rawPage !== undefined && rawPage !== null && rawPage !== '') {
    const n = typeof rawPage === 'number' ? rawPage : Number(rawPage)
    if (!Number.isInteger(n) || n < 1) return { ok: false, message: 'The page number must be 1 or more.' }
    page = n
  }

  let q = ''
  if (input.q !== undefined && input.q !== null) {
    if (typeof input.q !== 'string') return { ok: false, message: 'The search must be text.' }
    q = input.q.trim()
    if (q.length > MAX_SEARCH_LENGTH) return { ok: false, message: 'Keep the search under 200 characters.' }
  }

  const query: ParsedListQuery = { tab, range, test, page, q }
  if (from !== undefined) query.from = from
  if (to !== undefined) query.to = to
  return { ok: true, query }
}
