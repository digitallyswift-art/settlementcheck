import { supabase } from '@/lib/supabase'

/** Reserved partner-id for sales demos. Shows a made-up firm and never sends anything. */
export const DEMO_PARTNER_ID = 'demo'
export const DEMO_FIRM_NAME = 'Example Solicitors'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface WidgetFirm {
  firmName: string
  /** Where enquiries go. Server-side only: never return this to the browser. */
  email: string | null
  demo: boolean
}

/** Cross-origin headers: the widget runs on the firm's own domain. No cookies are used. */
export const WIDGET_CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
}

/**
 * Finds the firm behind a widget's partner-id, which is its solicitor_panel id.
 * A 'paused' firm can use the widget but is never offered SettlementCheck enquiries (routing only
 * picks 'active' firms). 'suspended' and 'pending_verification' firms get a calculator with no form.
 * Throws if the lookup itself fails, so callers can tell "no such firm" from "database down".
 */
export async function getWidgetFirm(partnerId: unknown): Promise<WidgetFirm | null> {
  const id = typeof partnerId === 'string' ? partnerId.trim() : ''
  if (id === DEMO_PARTNER_ID) return { firmName: DEMO_FIRM_NAME, email: null, demo: true }
  if (!UUID.test(id)) return null

  const { data, error } = await supabase
    .from('solicitor_panel')
    .select('firm_name, email, status')
    .eq('id', id)
    .maybeSingle()

  if (error) throw new Error(`Widget firm lookup failed: ${error.message}`)
  if (!data?.email || !['active', 'paused'].includes(data.status)) return null
  return { firmName: data.firm_name, email: data.email, demo: false }
}
