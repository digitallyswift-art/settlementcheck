/**
 * Records a lead you introduced to a firm by hand, so the system treats it as accepted.
 *
 * Why: the day-5 "no solicitor found" email skips leads a firm has accepted. A hand-off
 * that is not recorded looks like "nobody accepted", and that email would wrongly tell
 * the employee their details were never given to a firm. Record every manual hand-off
 * BEFORE switching NO_MATCH_EMAIL_ENABLED on.
 *
 * Usage (from the project folder):
 *   npm run lead:handoff -- <lead-id> "<firm name>" --dry-run   (check first, changes nothing)
 *   npm run lead:handoff -- <lead-id> "<firm name>"
 *
 * Only run it once the firm has AGREED to take the request and you have sent the full
 * details to that one firm (see the manual process in the privacy policy, section 4).
 */
import { createClient } from '@supabase/supabase-js'
import { randomUUID } from 'crypto'
import { MULTI_FIRM_CONSENT_VERSIONS } from '../../lib/leads/consent-version'

const ACCEPTED_STATUSES = ['claimed', 'dispatched_pms', 'contacted']
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function fail(message: string): never {
  console.error(`\n✗ ${message}\n`)
  process.exit(1)
}

async function main() {
  const args = process.argv.slice(2)
  const dryRun = args.includes('--dry-run')
  const [leadId, firmNameRaw] = args.filter((a) => !a.startsWith('--'))
  const firmName = String(firmNameRaw || '').trim()

  if (!leadId || !UUID_RE.test(leadId)) {
    fail('Give the lead ID first, e.g. npm run lead:handoff -- 1b2c3d4e-... "Smith & Co Solicitors"')
  }
  if (!firmName) fail('Give the firm name in quotes after the lead ID.')

  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) fail('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (they load from .env.local).')

  const supabase = createClient(url, key, { auth: { persistSession: false } })

  // 1. The lead must exist, have consent, and not have been told "no solicitor found".
  const { data: lead, error: leadError } = await supabase
    .from('leads')
    .select('id, consent, no_match_email_sent_at, benchmark_data')
    .eq('id', leadId)
    .maybeSingle()
  if (leadError) fail(`Could not read the lead: ${leadError.message}`)
  if (!lead) fail(`No lead found with ID ${leadId}.`)
  if (lead.consent !== true) fail('This lead has no consent recorded. Do not pass it to a firm.')
  if (lead.no_match_email_sent_at) {
    fail(
      `This lead was already sent the "no solicitor found" email on ${lead.no_match_email_sent_at}. ` +
        'Contact the employee before introducing them to a firm, and do not record it here.'
    )
  }

  // Consent scope: older leads, widget leads and unrecorded ones agreed to ONE firm only.
  const consentVersion = String((lead.benchmark_data as Record<string, unknown> | null)?.consent_version || '')
  const multiFirmConsent = MULTI_FIRM_CONSENT_VERSIONS.has(consentVersion)
  if (!multiFirmConsent) {
    console.warn(
      `\n⚠ Consent covers ONE firm only (consent version: ${consentVersion || 'none, before 20 Dec 2026'}).\n` +
        '  Send this lead (summary and details) to this one firm only. If it declines, ask the employee\n' +
        '  before approaching any other firm.'
    )
  }

  // 2. Not already recorded as accepted.
  const { data: accepted, error: acceptedError } = await supabase
    .from('lead_claims')
    .select('id, notes')
    .eq('lead_id', leadId)
    .in('status', ACCEPTED_STATUSES)
    .limit(1)
  if (acceptedError) fail(`Could not check existing claims: ${acceptedError.message}`)
  if (accepted && accepted.length > 0) {
    fail(`This lead is already recorded as accepted (${accepted[0].notes || 'no note'}). Nothing to do.`)
  }

  // 3. Link to the panel firm if it is on the panel (exact name, case-insensitive). Optional.
  const { data: panelMatches, error: panelError } = await supabase
    .from('solicitor_panel')
    .select('id, firm_name')
    .ilike('firm_name', firmName.replace(/[%_\\]/g, (ch) => `\\${ch}`))
    .limit(2)
  if (panelError) fail(`Could not look up the panel: ${panelError.message}`)
  const panelFirmId = panelMatches && panelMatches.length === 1 ? panelMatches[0].id : null

  const now = new Date().toISOString()
  const row = {
    dossier_id: `manual_${leadId}`,
    lead_id: leadId,
    panel_firm_id: panelFirmId,
    status: 'claimed',
    claim_token: randomUUID(),
    locked_at: now,
    expires_at: now,
    claimed_at: now,
    notes: `Manual hand-off to ${firmName.slice(0, 200)}`,
  }

  console.log('\nLead:        ', leadId)
  console.log('Firm:        ', firmName, panelFirmId ? '(on the panel)' : '(not on the panel, recorded by name)')
  console.log('Consent:     ', multiFirmConsent ? 'covers several SRA-regulated firms' : 'ONE firm only (see warning above)')
  console.log('Will record: ', 'accepted (status "claimed"), so the day-5 email skips this lead')
  console.log('Reminder:    ', 'only record this once the firm is SRA-regulated and has agreed to take the request')

  if (dryRun) {
    console.log('\nDry run: nothing was changed. Run again without --dry-run to record it.\n')
    return
  }

  const { error: insertError } = await supabase.from('lead_claims').insert(row)
  if (insertError) fail(`Could not record the hand-off: ${insertError.message}`)

  // 4. Close any open automated offers or holds for this lead, so no other firm can accept it.
  const { data: released, error: releaseError } = await supabase
    .from('lead_claims')
    .update({ status: 'released' })
    .eq('lead_id', leadId)
    .in('status', ['offered', 'locked'])
    .select('id')
  if (releaseError) {
    fail(`Hand-off recorded, but open offers were NOT closed: ${releaseError.message}. Run it again or close them in Supabase.`)
  }

  console.log(`\n✓ Hand-off recorded.${released && released.length ? ` Closed ${released.length} open offer(s) or hold(s).` : ''}\n`)
}

main().catch((err) => fail(err instanceof Error ? err.message : String(err)))
