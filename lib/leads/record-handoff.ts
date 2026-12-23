/**
 * Records a lead you introduced to a firm by hand, so the system treats it as accepted.
 * Shared by the npm script (scripts/leads/record-handoff.ts) and the cockpit "Firm accepted" action.
 *
 * Why: the day-5 "no solicitor found" email skips leads a firm has accepted. A hand-off that is not
 * recorded looks like "nobody accepted".
 *
 * Takes the Supabase client as a parameter and uses relative imports only, so tsx scripts and evals
 * can load it.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { randomUUID } from 'crypto'
import { MULTI_FIRM_CONSENT_VERSIONS } from './consent-version'
import { MANUAL_DOSSIER_PREFIX, MANUAL_HANDOFF_NOTE_PREFIX } from '@/lib/crm/crm-types'
import { sameFirm } from '@/lib/crm/firm-name'
import { resolvePartnerFirm } from '@/lib/crm/partner-firm'

export const HANDOFF_ACCEPTED_STATUSES = ['claimed', 'dispatched_pms', 'contacted']
export const LEAD_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface HandoffRow {
  dossier_id: string
  lead_id: string
  panel_firm_id: string | null
  status: 'claimed'
  claim_token: string
  locked_at: string
  expires_at: string
  claimed_at: string
  notes: string
}

export interface HandoffPlan {
  leadId: string
  firmName: string
  panelFirmId: string | null
  consentVersion: string
  multiFirmConsent: boolean
  row: HandoffRow
}

export type HandoffCheckResult =
  | { ok: true; plan: HandoffPlan }
  | { ok: false; kind: 'refused' | 'not_found' | 'error'; message: string }

/** Warning for leads whose consent covers one firm only. Starts with a newline, as the script printed it. */
export function oneFirmConsentWarning(consentVersion: string): string {
  return (
    `\n⚠ Consent covers ONE firm only (consent version: ${consentVersion || 'none, before 20 Dec 2026'}).\n` +
    '  Send this lead (summary and details) to this one firm only. If it declines, ask the employee\n' +
    '  before approaching any other firm.'
  )
}

export async function prepareHandoff(
  client: SupabaseClient,
  input: { leadId: string; firmName: string },
  hooks: { onWarning?: (message: string) => void; now?: Date } = {}
): Promise<HandoffCheckResult> {
  const leadId = String(input.leadId || '')
  const firmName = String(input.firmName || '').trim()
  if (!LEAD_ID_RE.test(leadId)) return { ok: false, kind: 'refused', message: 'That is not a valid lead ID.' }
  if (!firmName) return { ok: false, kind: 'refused', message: 'Give the firm name in quotes after the lead ID.' }

  // 1. The lead must exist, have consent & verified email, not be closed, and not have been told "no solicitor found".
  const { data: lead, error: leadError } = await client
    .from('leads')
    .select('id, consent, email_verified, closed_at, closed_reason, partner_id, no_match_email_sent_at, benchmark_data')
    .eq('id', leadId)
    .maybeSingle()
  if (leadError) return { ok: false, kind: 'error', message: `Could not read the lead: ${leadError.message}` }
  if (!lead) return { ok: false, kind: 'not_found', message: `No lead found with ID ${leadId}.` }
  if (lead.consent !== true) {
    return { ok: false, kind: 'refused', message: 'This lead has no consent recorded. Do not pass it to a firm.' }
  }
  if (lead.email_verified !== true) {
    return { ok: false, kind: 'refused', message: 'This lead email address is not verified. Do not pass it to a firm.' }
  }
  if (lead.closed_at) {
    return {
      ok: false,
      kind: 'refused',
      message: `This lead is closed (${lead.closed_reason || 'closed'}). Do not pass it to a firm.`,
    }
  }
  if (lead.no_match_email_sent_at) {
    return {
      ok: false,
      kind: 'refused',
      message:
        `This lead was already sent the "no solicitor found" email on ${lead.no_match_email_sent_at}. ` +
        'Contact the employee before introducing them to a firm, and do not record it here.',
    }
  }

  // Consent scope: older leads, widget leads and unrecorded ones agreed to ONE firm only.
  const consentVersion = String((lead.benchmark_data as Record<string, unknown> | null)?.consent_version || '')
  const multiFirmConsent = MULTI_FIRM_CONSENT_VERSIONS.has(consentVersion)
  if (!multiFirmConsent) hooks.onWarning?.(oneFirmConsentWarning(consentVersion))

  // 2. Not already recorded as accepted.
  const { data: accepted, error: acceptedError } = await client
    .from('lead_claims')
    .select('id, notes')
    .eq('lead_id', leadId)
    .in('status', HANDOFF_ACCEPTED_STATUSES)
    .limit(1)
  if (acceptedError) {
    return { ok: false, kind: 'error', message: `Could not check existing claims: ${acceptedError.message}` }
  }
  if (accepted && accepted.length > 0) {
    return {
      ok: false,
      kind: 'refused',
      message: `This lead is already recorded as accepted (${accepted[0].notes || 'no note'}). Nothing to do.`,
    }
  }

  // 3. Link to the panel firm if it is on the panel (exact name, case-insensitive). Optional.
  const escapedFirm = firmName.replace(/[%_\\*]/g, (ch) => (ch === '*' ? '' : `\\${ch}`))
  let panelFirmId: string | null = null
  if (escapedFirm) {
    const { data: panelMatches, error: panelError } = await client
      .from('solicitor_panel')
      .select('id, firm_name')
      .ilike('firm_name', escapedFirm)
      .limit(10)
    if (panelError) return { ok: false, kind: 'error', message: `Could not look up the panel: ${panelError.message}` }
    const exact = (panelMatches ?? []).filter(
      (r) => typeof r.firm_name === 'string' && r.firm_name.trim().toLowerCase() === firmName.toLowerCase()
    )
    panelFirmId = exact.length === 1 ? (exact[0].id as string) : null
  }

  // 4. Partner referral exclusivity: a partner-referred lead may only be handed off to that partner firm.
  const partnerRef = String(lead.partner_id || '').trim()
  if (partnerRef) {
    const partnerRes = await resolvePartnerFirm(client, partnerRef)
    if (!partnerRes.ok) return { ok: false, kind: 'error', message: partnerRes.message }
    if (!partnerRes.firm.firmName && !partnerRes.firm.panelFirmId) {
      return {
        ok: false,
        kind: 'refused',
        message: `This lead was referred by a partner firm (reference ${partnerRef}) that could not be found. Check the referral before recording a firm.`,
      }
    }
    if (!sameFirm({ firmName, panelFirmId }, partnerRes.firm)) {
      return {
        ok: false,
        kind: 'refused',
        message: `This lead was referred by ${partnerRes.firm.firmName || 'the referring firm'}. Only that firm can be recorded for it.`,
      }
    }
  }

  const now = (hooks.now ?? new Date()).toISOString()
  const row: HandoffRow = {
    dossier_id: `${MANUAL_DOSSIER_PREFIX}${leadId}`,
    lead_id: leadId,
    panel_firm_id: panelFirmId,
    status: 'claimed',
    claim_token: randomUUID(),
    locked_at: now,
    expires_at: now,
    claimed_at: now,
    notes: `${MANUAL_HANDOFF_NOTE_PREFIX}${firmName.slice(0, 200)}`,
  }
  return { ok: true, plan: { leadId, firmName, panelFirmId, consentVersion, multiFirmConsent, row } }
}

export type HandoffWriteResult =
  | { ok: true; claimId: string; releasedCount: number }
  | { ok: false; stage: 'insert'; message: string; code?: string }
  | { ok: false; stage: 'release'; claimId: string | null; message: string }

/** Writes the accepted row, then closes any open offers or holds. Returns raw messages: callers word their own. */
export async function writeHandoff(client: SupabaseClient, plan: HandoffPlan): Promise<HandoffWriteResult> {
  const { data: inserted, error: insertError } = await client.from('lead_claims').insert(plan.row).select('id').single()
  if (insertError) return { ok: false, stage: 'insert', message: insertError.message, code: insertError.code }
  const claimId = (inserted?.id as string | undefined) ?? null

  // Close any open automated offers or holds for this lead, so no other firm can accept it.
  const { data: released, error: releaseError } = await client
    .from('lead_claims')
    .update({ status: 'released' })
    .eq('lead_id', plan.leadId)
    .in('status', ['offered', 'locked'])
    .select('id')
  if (releaseError) return { ok: false, stage: 'release', claimId, message: releaseError.message }

  return { ok: true, claimId: claimId ?? '', releasedCount: released ? released.length : 0 }
}
