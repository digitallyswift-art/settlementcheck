import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { resend } from '@/lib/resend'
import { constantTimeEqual } from '@/lib/security/otp-tokens'
import { cleanEnv } from '@/lib/security/admin-auth'
import { fetchAllPaged } from '@/lib/leads/paged-fetch'
import { londonDateKey } from '@/lib/leads/london-time'
import {
  buildRetentionReport,
  buildRetentionReportEmail,
  HELD_BY_FIRM_STATUSES,
  type RetentionClaimInput,
  type RetentionLeadInput,
} from '@/lib/leads/retention'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const EMAIL_RE = /^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/
const PAGE_SIZE = 1000

export async function GET(req: NextRequest) {
  return handleLeadRetention(req)
}

export async function POST(req: NextRequest) {
  return handleLeadRetention(req)
}

function parseRecipients(raw: string | undefined): { ok: true; list: string[] } | { ok: false; message: string } {
  const list = (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
  if (list.length === 0) return { ok: false, message: 'LEADS_DIGEST_TO is not set.' }
  if (!list.every((a) => EMAIL_RE.test(a))) {
    return { ok: false, message: 'LEADS_DIGEST_TO contains an address that is not valid.' }
  }
  return { ok: true, list }
}

/**
 * Report-only 3-month lead retention job.
 * Never deletes or updates any database row.
 * Never selects or emits personal data (names, emails, phones, postcodes).
 */
async function handleLeadRetention(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization')
    const cronSecret = cleanEnv(process.env.CRON_SECRET)

    if (!cronSecret || !authHeader || !constantTimeEqual(authHeader, `Bearer ${cronSecret}`)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Valid cron authorization required.' },
        { status: 401 }
      )
    }

    const dryRun = req.nextUrl.searchParams.get('dryRun') === '1'
    const now = new Date()

    // Select only non-identifying columns; paginate to avoid silent 1,000-row PostgREST truncation.
    const { rows: leads } = await fetchAllPaged<RetentionLeadInput>(
      (from, to) =>
        supabase
          .from('leads')
          .select('id, created_at, closed_reason, email_verified')
          .order('created_at', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to),
      PAGE_SIZE
    )

    // Only claims in active firm-held statuses matter for the held-by-firm check.
    const { rows: claims } = await fetchAllPaged<RetentionClaimInput>(
      (from, to) =>
        supabase
          .from('lead_claims')
          .select('lead_id, status')
          .in('status', [...HELD_BY_FIRM_STATUSES])
          .order('created_at', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to),
      PAGE_SIZE
    )

    // A lead can be marked 'erased' without its personal data being scrubbed. Keep reporting those.
    const { rows: unscrubbed } = await fetchAllPaged<{ id: string }>(
      (from, to) =>
        supabase
          .from('leads')
          .select('id')
          .eq('closed_reason', 'erased')
          .not('email', 'like', 'erased-%@erased.invalid')
          .order('id', { ascending: true })
          .range(from, to),
      PAGE_SIZE
    )
    const unscrubbedIds = new Set(unscrubbed.map((row) => row.id))
    const leadsToCheck = leads.map((lead) =>
      unscrubbedIds.has(lead.id) ? { ...lead, closed_reason: 'erasure_incomplete' } : lead
    )

    const report = buildRetentionReport(leadsToCheck, claims, now)

    if (dryRun) {
      return NextResponse.json({
        success: true,
        dryRun: true,
        emailSent: false,
        report,
      })
    }

    const recipients = parseRecipients(process.env.LEADS_DIGEST_TO)
    if (!recipients.ok) {
      console.warn(`[lead-retention] Email skipped: ${recipients.message}`)
      return NextResponse.json({
        success: true,
        emailSent: false,
        emailWarning: recipients.message,
        report,
      })
    }

    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://settlementcheck.co.uk').replace(/\/+$/, '')
    const { subject, text, html } = buildRetentionReportEmail(report, appUrl)

    const { error: emailError } = await resend.emails.send(
      {
        from: 'SettlementCheck <team@settlementcheck.co.uk>',
        to: recipients.list,
        subject,
        text,
        html,
      },
      {
        idempotencyKey: `lead-retention-report/${londonDateKey(now)}`,
      }
    )

    if (emailError) {
      console.error('[lead-retention] Failed to send report email:', emailError.message)
      return NextResponse.json(
        {
          success: false,
          error: `Report email failed: ${emailError.message}`,
          emailSent: false,
          report,
        },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      emailSent: true,
      recipients: recipients.list.length,
      report,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Lead retention report failed.'
    console.error('[lead-retention] Execution failed:', err)
    return NextResponse.json({ success: false, error: message }, { status: 500 })
  }
}
