/** Writes one row to lead_events (add-only history). Server side only: the caller passes the client. */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { LeadEventType } from '@/lib/crm/crm-types'

export interface NewLeadEvent {
  lead_id: string
  type: LeadEventType
  actor: string
  panel_firm_id?: string | null
  firm_name?: string | null
  details: Record<string, unknown>
}

export async function insertLeadEvent(
  client: SupabaseClient,
  row: NewLeadEvent
): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  const { data, error } = await client
    .from('lead_events')
    .insert({
      lead_id: row.lead_id,
      type: row.type,
      actor: row.actor,
      panel_firm_id: row.panel_firm_id ?? null,
      firm_name: row.firm_name ?? null,
      details: row.details,
    })
    .select('id')
    .single()
  if (error) return { ok: false, message: error.message }
  return { ok: true, id: String((data as { id: string } | null)?.id ?? '') }
}
