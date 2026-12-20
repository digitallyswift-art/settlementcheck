/**
 * Looks up the firm that referred a partner lead. Server side only: the caller passes the client.
 * Errors are returned, never swallowed, so the screen can show them.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type PartnerFirmResult =
  | { ok: true; firm: { panelFirmId: string | null; firmName: string | null } }
  | { ok: false; message: string }

/** A reference that matches nothing returns ok with both fields null, so the guards can say the firm is unknown. */
export async function resolvePartnerFirm(client: SupabaseClient, partnerId: string): Promise<PartnerFirmResult> {
  const ref = String(partnerId || '').trim()
  if (!ref) return { ok: true, firm: { panelFirmId: null, firmName: null } }
  const isUuid = UUID_RE.test(ref)

  const panelQuery = client.from('solicitor_panel').select('id, firm_name')
  const panel = await (isUuid ? panelQuery.eq('id', ref) : panelQuery.eq('sra_number', ref)).limit(1)
  if (panel.error) return { ok: false, message: `Could not look up the referring firm: ${panel.error.message}` }
  const panelRow = panel.data && panel.data.length > 0 ? panel.data[0] : null
  if (panelRow) {
    return {
      ok: true,
      firm: {
        panelFirmId: (panelRow.id as string) ?? null,
        firmName: typeof panelRow.firm_name === 'string' ? panelRow.firm_name : null,
      },
    }
  }

  if (isUuid) {
    const app = await client.from('solicitor_applications').select('id, firm_name').eq('id', ref).limit(1)
    if (app.error) return { ok: false, message: `Could not look up the referring firm: ${app.error.message}` }
    const appRow = app.data && app.data.length > 0 ? app.data[0] : null
    if (appRow) {
      return { ok: true, firm: { panelFirmId: null, firmName: typeof appRow.firm_name === 'string' ? appRow.firm_name : null } }
    }
  }

  return { ok: true, firm: { panelFirmId: null, firmName: null } }
}
