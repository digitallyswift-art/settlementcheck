/**
 * Evaluates leads for the CRM list: stage, needs action, tabs, search, sort and paging.
 * Pure: no database, no network. Callers pass `now`.
 */
import {
  CRM_TABS,
  LEAD_STAGE_LABELS,
  type ConsentScope,
  type CrmTab,
  type CrmTabCounts,
  type EstimatedDeadline,
  type LeadClaimRow,
  type LeadEventSummary,
  type LeadListItem,
  type LeadRow,
  type LeadStage,
  type NeedsActionReason,
} from '@/lib/crm/crm-types'
import {
  currentFirmLabel,
  getConsentScope,
  getEstimatedDeadline,
  getLeadStage,
  getStageStartedAt,
  isTestLead,
  leadArea,
} from './lead-stage'
import { getNeedsActionReasons } from './needs-action'
import { formatWorkingDuration, workingMinutesBetween } from './working-time-elapsed'

export interface EvaluatedLead {
  lead: LeadRow
  claims: LeadClaimRow[]
  stage: LeadStage
  isTest: boolean
  needsAction: NeedsActionReason[]
  estimatedDeadline: EstimatedDeadline
  stageStartedAt: Date
  consentScope: ConsentScope
  firmLabel: string | null
  tabs: CrmTab[]
}

export function emptyTabCounts(): CrmTabCounts {
  return { needs_action: 0, available: 0, with_firm: 0, closed: 0, all: 0 }
}

export function leadTabs(
  stage: LeadStage,
  isTest: boolean,
  needsAction: NeedsActionReason[],
  includeTest: boolean
): CrmTab[] {
  if (isTest && !includeTest) return []
  if (stage === 'test') return []
  if (stage === 'not_ready') return ['all']
  const tabs: CrmTab[] = ['all']
  switch (stage) {
    case 'available':
      tabs.push('available')
      break
    case 'waiting':
    case 'accepted':
    case 'contacted':
    case 'instructed':
    case 'partner_referral':
      tabs.push('with_firm')
      break
    case 'closed':
    case 'completed':
      tabs.push('closed')
      break
  }
  if (needsAction.length > 0) tabs.push('needs_action')
  return tabs
}

export function evaluateLead(
  input: { lead: LeadRow; claims: LeadClaimRow[]; events: Pick<LeadEventSummary, 'type' | 'created_at'>[] },
  now: Date,
  opts: { includeTest: boolean }
): EvaluatedLead {
  const { lead, claims, events } = input
  const stage = getLeadStage(lead, claims, now, { includeTest: opts.includeTest })
  const stageStartedAt = getStageStartedAt(stage, lead, claims, events, now)
  const needsAction = getNeedsActionReasons({ lead, claims, events, stage, stageStartedAt }, now)
  const isTest = isTestLead(lead)
  return {
    lead,
    claims,
    stage,
    isTest,
    needsAction,
    estimatedDeadline: getEstimatedDeadline(lead),
    stageStartedAt,
    consentScope: getConsentScope(lead),
    firmLabel: currentFirmLabel(stage, claims, now),
    tabs: leadTabs(stage, isTest, needsAction, opts.includeTest),
  }
}

/** In-memory search by id prefix, first name or email. No database filter is built from the term. */
export function matchesSearch(lead: LeadRow, term: string): boolean {
  let q = (term ?? '').trim().toLowerCase()
  if (!q) return true
  // Accept the "SC-<first 8 characters>" reference used in summary emails and the procedure.
  if (q.startsWith('sc-')) {
    q = q.slice(3).trim()
    if (!q) return false
  }
  if (lead.id.toLowerCase().startsWith(q)) return true
  if ((lead.first_name ?? '').toLowerCase().includes(q)) return true
  if ((lead.email ?? '').toLowerCase().includes(q)) return true
  return false
}

/** Needs action first, then estimated deadline ascending (none last), then oldest received first. */
export function compareForList(a: EvaluatedLead, b: EvaluatedLead): number {
  const aNeeds = a.needsAction.length > 0
  const bNeeds = b.needsAction.length > 0
  if (aNeeds !== bNeeds) return aNeeds ? -1 : 1

  const aDue = a.estimatedDeadline.estimatedAt ? Date.parse(a.estimatedDeadline.estimatedAt) : null
  const bDue = b.estimatedDeadline.estimatedAt ? Date.parse(b.estimatedDeadline.estimatedAt) : null
  if (aDue !== bDue) {
    if (aDue === null) return 1
    if (bDue === null) return -1
    return aDue - bDue
  }

  const created = Date.parse(a.lead.created_at) - Date.parse(b.lead.created_at)
  if (created !== 0) return created
  return a.lead.id < b.lead.id ? -1 : a.lead.id > b.lead.id ? 1 : 0
}

export function filterSortPage(
  all: EvaluatedLead[],
  q: { tab: CrmTab; search: string; page: number; pageSize: number }
): { pageItems: EvaluatedLead[]; total: number; counts: CrmTabCounts; page: number; totalPages: number } {
  // Range and test filters are already applied by the caller and by leadTabs.
  const searched = all.filter((e) => matchesSearch(e.lead, q.search))

  const counts = emptyTabCounts()
  for (const e of searched) {
    for (const tab of e.tabs) {
      if ((CRM_TABS as readonly string[]).includes(tab)) counts[tab] += 1
    }
  }

  const inTab = searched.filter((e) => e.tabs.includes(q.tab)).sort(compareForList)
  const total = inTab.length
  const pageSize = Math.max(1, Math.floor(q.pageSize) || 1)
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const requested = Number.isFinite(q.page) ? Math.floor(q.page) : 1
  const page = Math.min(Math.max(1, requested), totalPages)
  const start = (page - 1) * pageSize
  return { pageItems: inTab.slice(start, start + pageSize), total, counts, page, totalPages }
}

export function toLeadListItem(e: EvaluatedLead, now: Date): LeadListItem {
  const elapsed = workingMinutesBetween(e.stageStartedAt, now)
  return {
    id: e.lead.id,
    receivedAt: e.lead.created_at,
    firstName: e.lead.first_name,
    area: leadArea(e.lead),
    offerAmount: e.lead.offer_amount,
    verdict: e.lead.verdict,
    stage: e.stage,
    stageLabel: LEAD_STAGE_LABELS[e.stage],
    isTest: e.isTest,
    firmLabel: e.firmLabel,
    timeInStage: {
      since: e.stageStartedAt.toISOString(),
      workingMinutes: elapsed.minutes,
      capped: elapsed.capped,
      label: formatWorkingDuration(elapsed.minutes, elapsed.capped),
    },
    estimatedDeadline: e.estimatedDeadline,
    consentScope: e.consentScope,
    nextAction: { text: e.lead.next_action, due: e.lead.next_action_due },
    needsAction: e.needsAction,
  }
}
