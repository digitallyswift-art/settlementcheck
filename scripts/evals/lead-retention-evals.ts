/**
 * Deterministic unit and contract tests for the report-only 24-month lead retention job.
 * Zero DB / network calls. Run via `npx tsx scripts/evals/lead-retention-evals.ts`.
 */
import fs from 'node:fs'
import path from 'node:path'
import { NextRequest } from 'next/server'
import {
  buildRetentionReport,
  buildRetentionReportEmail,
  evaluateLeadRetention,
  HELD_BY_FIRM_STATUSES,
  subtractCalendarMonthsLondon,
  type RetentionClaimInput,
  type RetentionLeadInput,
} from '../../lib/leads/retention'
import { GET as retentionGet, POST as retentionPost } from '../../app/api/cron/lead-retention/route'

let passed = 0
let failed = 0

function assert(cond: unknown, label: string): void {
  if (cond) {
    passed++
  } else {
    failed++
    console.error(`FAIL: ${label}`)
  }
}

function assertEq<T>(actual: T, expected: T, label: string): void {
  if (actual === expected) {
    passed++
  } else {
    failed++
    console.error(`FAIL: ${label} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`)
  }
}

async function run(): Promise<void> {
  // ---------------------------------------------------------------------------
  // 1. Exact 24-month and 23-months-30-days boundaries
  // ---------------------------------------------------------------------------
  {
    const ref = new Date('2026-12-22T10:00:00.000Z') // GMT (UTC+0)
    const cutoff = subtractCalendarMonthsLondon(ref, 24)
    assertEq(cutoff.toISOString(), '2024-12-22T10:00:00.000Z', '24-month cutoff in GMT')

    const leads: RetentionLeadInput[] = [
      { id: '00000000-0000-4000-8000-000000000001', created_at: '2024-12-22T10:00:00.000Z', closed_reason: null, email_verified: true },
      { id: '00000000-0000-4000-8000-000000000002', created_at: '2024-12-23T10:00:00.000Z', closed_reason: null, email_verified: true }, // 23m 30d
      { id: '00000000-0000-4000-8000-000000000003', created_at: '2024-12-22T10:00:01.000Z', closed_reason: null, email_verified: true }, // 1s inside window
    ]
    const ev = evaluateLeadRetention(leads, [], ref)
    assertEq(ev[0].isPast24Months, true, 'exactly 24 months is past 24 months')
    assertEq(ev[1].isPast24Months, false, '23 months 30 days is NOT past 24 months')
    assertEq(ev[2].isPast24Months, false, '1 second after cutoff is NOT past 24 months')
  }

  // ---------------------------------------------------------------------------
  // 2. Leap-day boundaries (29 Feb 2028 -> 28 Feb 2026, and 29 Feb 2024 -> 28 Feb / 1 Mar 2026)
  // ---------------------------------------------------------------------------
  {
    const refLeap = new Date('2028-02-29T12:00:00.000Z')
    const cutoffLeap = subtractCalendarMonthsLondon(refLeap, 24)
    assertEq(cutoffLeap.toISOString(), '2026-02-28T12:00:00.000Z', 'leap day minus 24 months clamps to 28 Feb')

    const leapLead: RetentionLeadInput = {
      id: '00000000-0000-4000-8000-000000000010',
      created_at: '2024-02-29T12:00:00.000Z',
      closed_reason: null,
      email_verified: true,
    }
    const onFeb28 = evaluateLeadRetention([leapLead], [], new Date('2026-02-28T12:00:00.000Z'))
    assertEq(onFeb28[0].isPast24Months, false, 'lead from 2024-02-29 is not yet past 24 months on 2026-02-28')

    const onMar01 = evaluateLeadRetention([leapLead], [], new Date('2026-03-01T12:00:00.000Z'))
    assertEq(onMar01[0].isPast24Months, true, 'lead from 2024-02-29 is past 24 months on 2026-03-01')
  }

  // ---------------------------------------------------------------------------
  // 3. BST (Europe/London UTC+1) calendar boundary
  // ---------------------------------------------------------------------------
  {
    // 2026-07-01 00:30 BST is 2026-06-30 23:30 UTC; minus 24 months in London is 2024-07-01 00:30 BST (2024-06-30 23:30 UTC).
    const refBst = new Date('2026-06-30T23:30:00.000Z')
    const cutoffBst = subtractCalendarMonthsLondon(refBst, 24)
    assertEq(cutoffBst.toISOString(), '2024-06-30T23:30:00.000Z', 'BST 24-month cutoff preserves Europe/London wall clock')
  }

  // ---------------------------------------------------------------------------
  // 4. Active firm claims, closed/erased leads, and unverified leads
  // ---------------------------------------------------------------------------
  {
    const ref = new Date('2026-12-22T10:00:00.000Z')
    const leads: RetentionLeadInput[] = [
      { id: '11111111-1111-4111-8111-111111111101', created_at: '2024-01-10T09:00:00.000Z', closed_reason: null, email_verified: true }, // due
      { id: '11111111-1111-4111-8111-111111111102', created_at: '2024-02-10T09:00:00.000Z', closed_reason: null, email_verified: true }, // held (locked)
      { id: '11111111-1111-4111-8111-111111111103', created_at: '2024-03-10T09:00:00.000Z', closed_reason: null, email_verified: true }, // released -> due
      { id: '11111111-1111-4111-8111-111111111104', created_at: '2024-04-10T09:00:00.000Z', closed_reason: 'erased', email_verified: true }, // already closed
      { id: '11111111-1111-4111-8111-111111111105', created_at: '2026-11-01T09:00:00.000Z', closed_reason: null, email_verified: false }, // unverified (<24m)
      { id: '11111111-1111-4111-8111-111111111106', created_at: '2024-05-10T09:00:00.000Z', closed_reason: null, email_verified: false }, // unverified (>24m)
    ]

    const claims: RetentionClaimInput[] = [
      { lead_id: '11111111-1111-4111-8111-111111111102', status: 'locked' },
      { lead_id: '11111111-1111-4111-8111-111111111103', status: 'released' },
      { lead_id: '11111111-1111-4111-8111-111111111103', status: 'expired' },
    ]

    const report = buildRetentionReport(leads, claims, ref)
    assertEq(report.mode, 'report_only', 'report mode is report_only')
    assertEq(report.counts.totalScanned, 6, 'totalScanned is 6')
    assertEq(report.counts.due, 3, 'due count includes open past-24m leads without active firm holds')
    assertEq(report.counts.dueButHeldByFirm, 1, 'dueButHeldByFirm count is 1')
    assertEq(report.counts.alreadyClosed, 1, 'alreadyClosed count is 1')
    assertEq(report.counts.unverified, 2, 'unverified count is 2')
    assertEq(report.counts.unverifiedPast24Months, 1, 'unverifiedPast24Months count is 1')
    assert(report.groups.dueButHeldByFirm.includes('11111111-1111-4111-8111-111111111102'), 'locked claim lead is in dueButHeldByFirm')
    assert(report.groups.due.includes('11111111-1111-4111-8111-111111111103'), 'released/expired claim lead is in due')
    assert(report.groups.alreadyClosed.includes('11111111-1111-4111-8111-111111111104'), 'erased lead is in alreadyClosed')
    assert(report.groups.unverified.includes('11111111-1111-4111-8111-111111111105'), 'recent unverified lead reported')
    assert(report.groups.unverified.includes('11111111-1111-4111-8111-111111111106'), 'old unverified lead reported')

    // Confirm all 5 active firm statuses trigger heldByFirm
    for (const status of HELD_BY_FIRM_STATUSES) {
      const res = evaluateLeadRetention(
        [{ id: 'lead-x', created_at: '2024-01-01T00:00:00.000Z', closed_reason: null, email_verified: true }],
        [{ lead_id: 'lead-x', status }],
        ref
      )
      assertEq(res[0].heldByFirm, true, `claim status '${status}' marks lead as heldByFirm`)
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Zero personal data leakage test (JSON report + owner email)
  // ---------------------------------------------------------------------------
  {
    const ref = new Date('2026-12-22T10:00:00.000Z')
    const piiTokens = [
      'Alistair',
      'alistair.fletcher@example.co.uk',
      '07700900456',
      'SW1A 1AA',
      'Acme Widgets Ltd',
    ]
    const pollutedLead = {
      id: '22222222-2222-4222-8222-222222222222',
      created_at: '2024-01-15T10:00:00.000Z',
      closed_reason: null,
      email_verified: true,
      first_name: piiTokens[0],
      email: piiTokens[1],
      phone: piiTokens[2],
      postcode: piiTokens[3],
      notes: piiTokens[4],
    } as unknown as RetentionLeadInput

    const evaluated = evaluateLeadRetention([pollutedLead], [], ref)
    const report = buildRetentionReport([pollutedLead], [], ref)
    const email = buildRetentionReportEmail(report, 'https://settlementcheck.co.uk')

    const combined = JSON.stringify({ evaluated, report, email })
    for (const token of piiTokens) {
      assert(!combined.includes(token), `output contains no personal data (${token})`)
    }
    assert(!email.html.includes('green') && !email.html.includes('#00ff00'), 'email HTML uses no green')
    assert(!email.text.includes('\u2014') && !email.html.includes('\u2014'), 'email contains no em dashes')
  }

  // ---------------------------------------------------------------------------
  // 6. Route auth check (401 without valid cron secret)
  // ---------------------------------------------------------------------------
  {
    const prevSecret = process.env.CRON_SECRET
    process.env.CRON_SECRET = 'test-cron-secret-value'
    try {
      const noAuthReq = new NextRequest('https://settlementcheck.co.uk/api/cron/lead-retention/', { method: 'POST' })
      const noAuthRes = await retentionPost(noAuthReq)
      assertEq(noAuthRes.status, 401, 'POST without Authorization header returns 401')

      const badAuthReq = new NextRequest('https://settlementcheck.co.uk/api/cron/lead-retention/', {
        method: 'GET',
        headers: { authorization: 'Bearer wrong-secret' },
      })
      const badAuthRes = await retentionGet(badAuthReq)
      assertEq(badAuthRes.status, 401, 'GET with wrong Bearer token returns 401')
    } finally {
      if (prevSecret === undefined) delete process.env.CRON_SECRET
      else process.env.CRON_SECRET = prevSecret
    }
  }

  // ---------------------------------------------------------------------------
  // 7. Static safety check: zero delete/update paths in retention module & route
  // ---------------------------------------------------------------------------
  {
    const root = process.cwd()
    const routeSrc = fs.readFileSync(path.join(root, 'app/api/cron/lead-retention/route.ts'), 'utf8')
    const libSrc = fs.readFileSync(path.join(root, 'lib/leads/retention.ts'), 'utf8')
    assert(!routeSrc.includes('.delete('), 'retention route has no .delete() call')
    assert(!routeSrc.includes('.update('), 'retention route has no .update() call')
    assert(!libSrc.includes('.delete(') && !libSrc.includes('.update('), 'retention lib has no .delete()/.update() call')
    assert(routeSrc.includes('fetchAllPaged'), 'retention route uses paged fetch')
    const selectClauses = Array.from(routeSrc.matchAll(/\.select\(\s*['"]([^'"]+)['"]\s*\)/g)).map((m) => m[1])
    assert(selectClauses.length >= 2, 'retention route has explicit select clauses')
    const joinedSelects = selectClauses.join(',')
    assert(
      !joinedSelects.includes('first_name') &&
        !joinedSelects.includes('postcode') &&
        !joinedSelects.includes('phone') &&
        !joinedSelects.includes('notes') &&
        !/\bemail\b/.test(joinedSelects),
      'retention route never selects personal data columns'
    )
  }

  console.log(`Lead retention evals: ${passed} passed, ${failed} failed`)
  if (failed > 0) process.exit(1)
}

run().catch((err) => {
  console.error('Lead retention evals crashed:', err)
  process.exit(1)
})
