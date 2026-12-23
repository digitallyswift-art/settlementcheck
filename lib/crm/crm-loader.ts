/**
 * Loads leads, firm rows and history for the cockpit. Server side only: the caller passes the
 * service-role client. Every query is paged past the 1,000-row PostgREST limit, in a fixed order.
 * Errors throw with a plain message. Row data is never logged.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  LEAD_CLAIM_COLUMNS,
  LEAD_EVENT_COLUMNS,
  LEAD_EVENT_SUMMARY_COLUMNS,
  LEAD_ROW_COLUMNS,
  OPEN_CLAIM_STATUSES,
  type LeadClaimRow,
  type LeadEventRow,
  type LeadEventSummary,
  type LeadRow,
} from './crm-types'
import { chunk, fetchAllPaged } from '@/lib/leads/paged-fetch'
import { evaluateLead, filterSortPage } from '@/lib/leads/lead-evaluation'

export interface LoadedLead {
  lead: LeadRow
  claims: LeadClaimRow[]
  events: LeadEventSummary[]
}

const ID_CHUNK_SIZE = 100

/** Flattens the solicitor_panel join ({ firm_name } or [{ firm_name }] or null) into panel_firm_name. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normaliseClaimRow(raw: any): LeadClaimRow {
  const { solicitor_panel: panel, ...rest } = raw ?? {}
  const joined = Array.isArray(panel) ? panel[0] : panel
  const name = joined && typeof joined.firm_name === 'string' ? joined.firm_name : null
  return { ...rest, panel_firm_name: name } as LeadClaimRow
}

export async function loadCrmLeads(
  client: SupabaseClient,
  range: { fromIso: string | null; toIsoExclusive: string | null }
): Promise<LoadedLead[]> {
  let leads: LeadRow[]
  try {
    const result = await fetchAllPaged<LeadRow>(async (from, to) => {
      let q = client.from('leads').select(LEAD_ROW_COLUMNS, { count: 'exact' })
      if (range.fromIso) q = q.gte('created_at', range.fromIso)
      if (range.toIsoExclusive) q = q.lt('created_at', range.toIsoExclusive)
      const res = await q.order('created_at', { ascending: false }).order('id', { ascending: false }).range(from, to)
      return { data: res.data as unknown as LeadRow[] | null, error: res.error, count: res.count }
    })
    leads = result.rows
  } catch (err) {
    throw new Error(`Could not load leads: ${err instanceof Error ? err.message : 'unknown error'}`)
  }

  const claimsByLead = new Map<string, LeadClaimRow[]>()
  const eventsByLead = new Map<string, LeadEventSummary[]>()
  const ids = leads.map((l) => l.id)

  for (const ids100 of chunk(ids, ID_CHUNK_SIZE)) {
    let claimRows: LeadClaimRow[]
    try {
      const result = await fetchAllPaged<unknown>(async (from, to) => {
        const res = await client
          .from('lead_claims')
          .select(LEAD_CLAIM_COLUMNS)
          .in('lead_id', ids100)
          .order('created_at', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to)
        return { data: res.data as unknown[] | null, error: res.error }
      })
      claimRows = result.rows.map(normaliseClaimRow)
    } catch (err) {
      throw new Error(`Could not load firm records: ${err instanceof Error ? err.message : 'unknown error'}`)
    }
    for (const c of claimRows) {
      if (!c.lead_id) continue
      const list = claimsByLead.get(c.lead_id)
      if (list) list.push(c)
      else claimsByLead.set(c.lead_id, [c])
    }

    let eventRows: LeadEventSummary[]
    try {
      const result = await fetchAllPaged<LeadEventSummary>(async (from, to) => {
        const res = await client
          .from('lead_events')
          .select(LEAD_EVENT_SUMMARY_COLUMNS)
          .in('lead_id', ids100)
          .order('created_at', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to)
        return { data: res.data as unknown as LeadEventSummary[] | null, error: res.error }
      })
      eventRows = result.rows
    } catch (err) {
      throw new Error(`Could not load lead history: ${err instanceof Error ? err.message : 'unknown error'}`)
    }
    for (const e of eventRows) {
      const list = eventsByLead.get(e.lead_id)
      if (list) list.push(e)
      else eventsByLead.set(e.lead_id, [e])
    }
  }

  return leads.map((lead) => ({
    lead,
    claims: claimsByLead.get(lead.id) ?? [],
    events: eventsByLead.get(lead.id) ?? [],
  }))
}

export async function loadCrmLead(
  client: SupabaseClient,
  leadId: string
): Promise<{ lead: LeadRow; claims: LeadClaimRow[]; events: LeadEventRow[] } | null> {
  const leadRes = await client.from('leads').select(LEAD_ROW_COLUMNS).eq('id', leadId).maybeSingle()
  if (leadRes.error) throw new Error(`Could not load the lead: ${leadRes.error.message}`)
  if (!leadRes.data) return null
  const lead = leadRes.data as unknown as LeadRow

  let claims: LeadClaimRow[]
  try {
    const result = await fetchAllPaged<unknown>(async (from, to) => {
      const res = await client
        .from('lead_claims')
        .select(LEAD_CLAIM_COLUMNS)
        .eq('lead_id', leadId)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to)
      return { data: res.data as unknown[] | null, error: res.error }
    })
    claims = result.rows.map(normaliseClaimRow)
  } catch (err) {
    throw new Error(`Could not load firm records: ${err instanceof Error ? err.message : 'unknown error'}`)
  }

  let events: LeadEventRow[]
  try {
    const result = await fetchAllPaged<LeadEventRow>(async (from, to) => {
      const res = await client
        .from('lead_events')
        .select(LEAD_EVENT_COLUMNS)
        .eq('lead_id', leadId)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to)
      return { data: res.data as unknown as LeadEventRow[] | null, error: res.error }
    })
    events = result.rows
  } catch (err) {
    throw new Error(`Could not load lead history: ${err instanceof Error ? err.message : 'unknown error'}`)
  }

  return { lead, claims, events }
}

/**
 * Counts employee leads currently in the "Needs action" tab using the exact
 * same evaluation pipeline as /api/cockpit/leads/ (needs_action is computed,
 * not a database column).
 */
export async function countLeadsNeedingAction(
  client: SupabaseClient,
  now: Date = new Date()
): Promise<number> {
  const loaded = await loadCrmLeads(client, { fromIso: null, toIsoExclusive: null })
  const evaluated = loaded.map((l) => evaluateLead(l, now, { includeTest: false }))
  const result = filterSortPage(evaluated, {
    tab: 'needs_action',
    search: '',
    page: 1,
    pageSize: 1,
  })
  return result.counts.needs_action
}

/**
 * Counts open firm holds and offers (`locked` or `offered`) whose `expires_at`
 * falls within the next 24 hours.
 */
export async function countClaimsExpiringIn24h(
  client: SupabaseClient,
  now: Date = new Date()
): Promise<number> {
  const nowIso = now.toISOString()
  const in24hIso = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString()

  const { count, error } = await client
    .from('lead_claims')
    .select('*', { count: 'exact', head: true })
    .in('status', [...OPEN_CLAIM_STATUSES])
    .gt('expires_at', nowIso)
    .lte('expires_at', in24hIso)

  if (error) {
    throw new Error(`Could not count expiring claims: ${error.message}`)
  }
  return count ?? 0
}
