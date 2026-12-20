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
import { LEAD_ID_RE, prepareHandoff, writeHandoff } from '../../lib/leads/record-handoff'
import { insertLeadEvent } from '../../lib/leads/lead-events'

function fail(message: string): never {
  console.error(`\n✗ ${message}\n`)
  process.exit(1)
}

async function main() {
  const args = process.argv.slice(2)
  const dryRun = args.includes('--dry-run')
  const [leadId, firmNameRaw] = args.filter((a) => !a.startsWith('--'))
  const firmName = String(firmNameRaw || '').trim()

  if (!leadId || !LEAD_ID_RE.test(leadId)) {
    fail('Give the lead ID first, e.g. npm run lead:handoff -- 1b2c3d4e-... "Smith & Co Solicitors"')
  }
  if (!firmName) fail('Give the firm name in quotes after the lead ID.')

  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) fail('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (they load from .env.local).')

  const supabase = createClient(url, key, { auth: { persistSession: false } })

  // The checks live in lib/leads/record-handoff.ts, shared with the cockpit. This script stays
  // warning-only for one-firm consent: it is the fallback once the employee has agreed to another firm.
  const checked = await prepareHandoff(supabase, { leadId, firmName }, { onWarning: (m) => console.warn(m) })
  if (!checked.ok) fail(checked.message)
  const { plan } = checked

  console.log('\nLead:        ', plan.leadId)
  console.log('Firm:        ', plan.firmName, plan.panelFirmId ? '(on the panel)' : '(not on the panel, recorded by name)')
  console.log('Consent:     ', plan.multiFirmConsent ? 'covers several SRA-regulated firms' : 'ONE firm only (see warning above)')
  console.log('Will record: ', 'accepted (status "claimed"), so the day-5 email skips this lead')
  console.log('Reminder:    ', 'only record this once the firm is SRA-regulated and has agreed to take the request')

  if (dryRun) {
    console.log('\nDry run: nothing was changed. Run again without --dry-run to record it.\n')
    return
  }

  const written = await writeHandoff(supabase, plan)
  if (!written.ok) {
    if (written.stage === 'insert') fail(`Could not record the hand-off: ${written.message}`)
    fail(`Hand-off recorded, but open offers were NOT closed: ${written.message}. Run it again or close them in Supabase.`)
  }

  const ev = await insertLeadEvent(supabase, {
    lead_id: plan.leadId,
    type: 'firm_accepted',
    actor: 'system',
    panel_firm_id: plan.panelFirmId,
    firm_name: plan.firmName,
    details: { claim_id: written.claimId, released_count: written.releasedCount, via: 'cli' },
  })
  if (!ev.ok) {
    console.warn(`\n⚠ Hand-off saved, but the timeline entry was not written: ${ev.message}`)
  }

  console.log(`\n✓ Hand-off recorded.${written.releasedCount ? ` Closed ${written.releasedCount} open offer(s) or hold(s).` : ''}\n`)
}

main().catch((err) => fail(err instanceof Error ? err.message : String(err)))
