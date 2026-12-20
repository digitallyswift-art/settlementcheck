// Pure selection of leads that may receive the day-5 "no solicitor found" email.
// Used by app/api/cron/no-match-followup/route.ts and by the CRM evals.

/** A lead whose lead_claims rows are all in these states has no firm holding or accepting it. */
export const NO_FIRM_ACCEPTED_STATUSES = ['offered', 'released', 'expired'] as const
export const DAY5_ACCEPTED_STATUSES = new Set(['claimed', 'dispatched_pms', 'contacted'])

export interface NoMatchCandidate {
  id: string
  email: string | null
  benchmark_data: Record<string, unknown> | null
  partner_id: string | null
  closed_at?: string | null
}

export interface NoMatchSelection<L extends NoMatchCandidate> {
  eligible: L[]
  testSkipped: number
  partnerReferredSkipped: number
  closedSkipped: number
  waitingOnHoldLeadIds: string[]
  acceptedLeadIds: string[]
}

/**
 * Leads with test data, a partner referral, a closed_at date, or any claim row outside
 * offered, released and expired are skipped. Claim rows in the closed states are ignored,
 * so passing every row for the leads is safe.
 */
export function selectNoMatchRecipients<L extends NoMatchCandidate>(
  leads: L[],
  claimRows: { lead_id: string | null; status: string }[]
): NoMatchSelection<L> {
  const closedStates = new Set<string>(NO_FIRM_ACCEPTED_STATUSES)

  let testSkipped = 0
  const withEmail = leads.filter((l) => Boolean(l.email))
  const nonTest = withEmail.filter((l) => {
    if (l.benchmark_data?.is_test === true) {
      testSkipped += 1
      return false
    }
    return true
  })

  const closedFiltered = nonTest.filter((l) => !l.closed_at)
  const closedSkipped = nonTest.length - closedFiltered.length

  const realLeads = closedFiltered.filter((l) => !String(l.partner_id || '').trim())
  const partnerReferredSkipped = closedFiltered.length - realLeads.length

  const realIds = new Set(realLeads.map((l) => l.id))
  const skipped = new Set<string>()
  const accepted = new Set<string>()
  for (const row of claimRows) {
    if (!row.lead_id || !realIds.has(row.lead_id)) continue
    if (closedStates.has(row.status)) continue
    skipped.add(row.lead_id)
    if (DAY5_ACCEPTED_STATUSES.has(row.status)) accepted.add(row.lead_id)
  }

  const waitingOnHoldLeadIds = Array.from(skipped).filter((id) => !accepted.has(id))
  const eligible = realLeads.filter((l) => !skipped.has(l.id))

  return {
    eligible,
    testSkipped,
    partnerReferredSkipped,
    closedSkipped,
    waitingOnHoldLeadIds,
    acceptedLeadIds: Array.from(accepted),
  }
}
