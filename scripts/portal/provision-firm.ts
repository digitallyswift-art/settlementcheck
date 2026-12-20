/**
 * Admin CLI: provision an active solicitor_panel firm for invite-only /portal/ OTP sign-in.
 * Usage:
 *   npm run firm:provision -- --email firm@example.co.uk
 *
 * Requires SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY in .env.local.
 */
import { createClient } from '@supabase/supabase-js'

function parseArg(flag: string): string | null {
  const idx = process.argv.indexOf(flag)
  if (idx === -1 || idx + 1 >= process.argv.length) return null
  return process.argv[idx + 1]?.trim() || null
}

async function main() {
  const email = parseArg('--email')?.toLowerCase()
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error('Usage: npm run firm:provision -- --email partner@firm.co.uk')
    process.exit(1)
  }

  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim()
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  if (!url || !key) {
    console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.')
    process.exit(1)
  }

  const client = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })

  const { data: firm, error: firmErr } = await client
    .from('solicitor_panel')
    .select('id, firm_name, email, status, auth_user_id')
    .ilike('email', email.replace(/[%_*]/g, ''))
    .maybeSingle()

  if (firmErr || !firm || firm.email.trim().toLowerCase() !== email) {
    console.error(`No solicitor_panel row found for ${email}. Add the firm to solicitor_panel first.`)
    process.exit(1)
  }

  let authUserId: string | null = firm.auth_user_id ?? null

  if (!authUserId) {
    const { data: created, error: createErr } = await client.auth.admin.createUser({
      email,
      email_confirm: true,
      app_metadata: { role: 'panel_firm', panel_firm_id: firm.id },
    })

    if (createErr) {
      // If user already exists in auth.users, look them up via listUsers
      const { data: listed, error: listErr } = await client.auth.admin.listUsers({ perPage: 1000 })
      if (listErr) {
        console.error('Failed to create or list Supabase Auth user:', createErr.message)
        process.exit(1)
      }
      const existing = listed.users.find((u) => (u.email || '').toLowerCase() === email)
      if (!existing) {
        console.error('Failed to provision Supabase Auth user:', createErr.message)
        process.exit(1)
      }
      authUserId = existing.id
    } else {
      authUserId = created.user.id
    }
  }

  const { error: updateErr } = await client
    .from('solicitor_panel')
    .update({
      auth_user_id: authUserId,
      status: 'active',
      updated_at: new Date().toISOString(),
    })
    .eq('id', firm.id)

  if (updateErr) {
    console.error('Failed to link auth_user_id on solicitor_panel:', updateErr.message)
    process.exit(1)
  }

  console.log(`Provisioned active panel firm "${firm.firm_name}" (${firm.id}) -> auth_user_id ${authUserId}.`)
  console.log('The firm can now sign in at /portal/ using its work email and a 6-digit OTP code.')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
