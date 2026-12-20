import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { resend } from '@/lib/resend'
import { constantTimeEqual } from '@/lib/security/otp-tokens'
import { cleanEnv } from '@/lib/security/admin-auth'
import { loadCrmLeads } from '@/lib/leads/crm-loader'
import { compareForList, evaluateLead, type EvaluatedLead } from '@/lib/leads/lead-evaluation'
import { isNotReady, isTestLead } from '@/lib/leads/lead-stage'
import { londonDateKey } from '@/lib/leads/london-time'
import {
  buildLeadsDailyDigestEmail,
  previousDigestInstant,
  shouldSendDigestNow,
  type DigestInput,
} from '@/lib/leads/daily-digest'
import {
  PANEL_FIRM_COLUMNS,
  evaluateFirmComplianceAlerts,
  type PanelFirmRow,
} from '@/lib/leads/firm-metrics'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const EMAIL_RE = /^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/

export async function GET(req: NextRequest) {
  return handleLeadsDailyDigest(req)
}

export async function POST(req: NextRequest) {
  return handleLeadsDailyDigest(req)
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

async function handleLeadsDailyDigest(req: NextRequest) {
  const authHeader = req.headers.get('authorization')
  const cronSecret = cleanEnv(process.env.CRON_SECRET)

  if (!cronSecret || !authHeader || !constantTimeEqual(authHeader, `Bearer ${cronSecret}`)) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized: Valid cron authorization required.' },
      { status: 401 }
    )
  }

  const params = req.nextUrl.searchParams
  const force = params.get('force') === '1'
  const dryRun = params.get('dryRun') === '1'
  const slotRaw = params.get('slot')
  const now = new Date()

  if (!force) {
    if (slotRaw !== '07' && slotRaw !== '08') {
      return NextResponse.json(
        { success: false, error: 'The slot query value must be 07 or 08.' },
        { status: 400 }
      )
    }
    const gate = shouldSendDigestNow(now, slotRaw === '07' ? 7 : 8)
    if (!gate.send) {
      return NextResponse.json({ success: true, skipped: true, reason: gate.reason })
    }
  }

  const recipients = parseRecipients(process.env.LEADS_DIGEST_TO)
  if (!recipients.ok) {
    console.error(`[leads-daily-digest] ${recipients.message}`)
    return NextResponse.json({ success: false, error: recipients.message }, { status: 500 })
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://settlementcheck.co.uk').replace(/\/+$/, '')

  const input: DigestInput = { now, appUrl, items: [], counts: null, errors: [], complianceAlerts: [] }
  let loadFailed = false

  try {
    const loaded = await loadCrmLeads(supabase, { fromIso: null, toIsoExclusive: null })
    const evaluated: EvaluatedLead[] = loaded.map((l) => evaluateLead(l, now, { includeTest: false }))
    const visible = evaluated.filter((e) => e.tabs.length > 0)

    input.items = evaluated
      .filter((e) => e.tabs.includes('needs_action'))
      .sort(compareForList)
      .map((e) => ({
        leadId: e.lead.id,
        reasons: e.needsAction,
      }))

    const since = previousDigestInstant(now).getTime()
    input.counts = {
      newSinceLastEmail: evaluated.filter(
        (e) => Date.parse(e.lead.created_at) >= since && !isTestLead(e.lead) && !isNotReady(e.lead)
      ).length,
      available: visible.filter((e) => e.tabs.includes('available')).length,
      withFirm: visible.filter((e) => e.tabs.includes('with_firm')).length,
    }
  } catch (err) {
    loadFailed = true
    const msg = err instanceof Error ? err.message : 'unknown error'
    console.error(`[leads-daily-digest] The lead list could not be loaded: ${msg}`)
    input.errors.push(`The lead list could not be loaded: ${msg}`)
  }

  // Load panel firm compliance alerts (30-day expiry window: firm name, item, date only - zero employee PII).
  try {
    const panelRes = await supabase
      .from('solicitor_panel')
      .select(PANEL_FIRM_COLUMNS)
      .in('status', ['active', 'pending_verification'])
      .order('firm_name', { ascending: true })
      .limit(200)
    if (panelRes.error) {
      console.error(`[leads-daily-digest] Panel compliance check failed: ${panelRes.error.message}`)
      input.errors.push(`Panel compliance check failed: ${panelRes.error.message}`)
    } else if (Array.isArray(panelRes.data)) {
      const alerts = (panelRes.data as unknown as PanelFirmRow[]).flatMap((firm) =>
        evaluateFirmComplianceAlerts(firm, now)
      )
      input.complianceAlerts = alerts.map((a) => ({
        firmName: a.firmName,
        item: a.item,
        dueDate: a.dueDate,
      }))
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'unknown error'
    console.error(`[leads-daily-digest] Panel compliance check failed: ${msg}`)
    input.errors.push(`Panel compliance check failed: ${msg}`)
  }

  const { subject, text, html } = buildLeadsDailyDigestEmail(input)

  if (dryRun) {
    return NextResponse.json(
      {
        success: !loadFailed,
        dryRun: true,
        subject,
        needsActionCount: input.items.length,
        complianceAlertCount: input.complianceAlerts?.length ?? 0,
        counts: input.counts,
        recipientsConfigured: recipients.list.length,
      },
      { status: loadFailed ? 500 : 200 }
    )
  }

  try {
    const idempotencyHeader = force
      ? undefined
      : {
          idempotencyKey: loadFailed
            ? `leads-daily-digest-error/${londonDateKey(now)}`
            : `leads-daily-digest/${londonDateKey(now)}`,
        }
    const { error } = await resend.emails.send(
      {
        from: 'SettlementCheck <team@settlementcheck.co.uk>',
        to: recipients.list,
        subject,
        text,
        html,
      },
      idempotencyHeader
    )
    if (error) {
      console.error(`[leads-daily-digest] Send failed: ${error.message}`)
      return NextResponse.json({ success: false, error: `Send failed: ${error.message}` }, { status: 500 })
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'unknown error'
    console.error(`[leads-daily-digest] Send failed: ${msg}`)
    return NextResponse.json({ success: false, error: `Send failed: ${msg}` }, { status: 500 })
  }

  if (loadFailed) {
    return NextResponse.json(
      { success: false, error: 'The email was sent, but the lead list could not be loaded.' },
      { status: 500 }
    )
  }

  return NextResponse.json({
    success: true,
    sent: true,
    needsAction: input.items.length,
    recipients: recipients.list.length,
  })
}
