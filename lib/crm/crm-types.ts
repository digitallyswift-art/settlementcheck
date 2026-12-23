// Shared contract for the Leads CRM, Phase 1 (docs/CRM_LEADS_MONITORING_PLAN.md sections 3 and 4).
// No imports, so evals, scripts and client components can all load it.

// ---------------------------------------------------------------------------
// Stages (plan 3.2, first match wins in this order)
// ---------------------------------------------------------------------------
export const LEAD_STAGES = [
  'not_ready',
  'test',
  'closed',
  'completed',
  'instructed',
  'contacted',
  'accepted',
  'waiting',
  'partner_referral',
  'available',
] as const
export type LeadStage = (typeof LEAD_STAGES)[number]
export const LEAD_STAGE_LABELS: Record<LeadStage, string> = {
  not_ready: 'Not ready',
  test: 'Test',
  closed: 'Closed',
  completed: 'Completed',
  instructed: 'Instructed',
  contacted: 'Contacted',
  accepted: 'Accepted',
  waiting: 'Waiting on a firm',
  partner_referral: 'Partner referral',
  available: 'Available',
}

// ---------------------------------------------------------------------------
// Lead outcomes (plan 5.2). Must match leads_outcome_check in the Phase 2 migration.
// ---------------------------------------------------------------------------
export const LEAD_OUTCOMES = ['instructed', 'completed', 'lost'] as const
export type LeadOutcome = (typeof LEAD_OUTCOMES)[number]
export const LEAD_OUTCOME_LABELS: Record<LeadOutcome, string> = {
  instructed: 'Instructed (advice issued)',
  completed: 'Completed',
  lost: 'Lost',
}

// ---------------------------------------------------------------------------
// Closed reasons (plan 3.3). Must match leads_closed_reason_check in the migration.
// ---------------------------------------------------------------------------
export const CLOSED_REASONS = [
  'no_firm_found',
  'employee_withdrew',
  'unreachable',
  'duplicate',
  'spam',
  'consent_withdrawn',
  'erased',
  'conflict_no_alternative',
  'own_solicitor',
  'other',
] as const
export type ClosedReason = (typeof CLOSED_REASONS)[number]
export const CLOSED_REASON_LABELS: Record<ClosedReason, string> = {
  no_firm_found: 'No firm found',
  employee_withdrew: 'Employee withdrew',
  unreachable: 'Could not reach the employee',
  duplicate: 'Duplicate',
  spam: 'Spam',
  consent_withdrawn: 'Consent withdrawn',
  erased: 'Erased on request',
  conflict_no_alternative: 'Conflict of interest, no other firm',
  own_solicitor: 'Using their own solicitor',
  other: 'Other (see note)',
}
/** Label used when a lead is closed because the day-5 "no solicitor found" email was sent. */
export const DAY5_CLOSED_LABEL = 'No firm found (day-5 email sent)'

// ---------------------------------------------------------------------------
// Event types (plan 4.1). Must match lead_events_type_check in the migration.
// ---------------------------------------------------------------------------
export const LEAD_EVENT_TYPES = [
  'summary_sent',
  'firm_declined',
  'firm_accepted',
  'firm_conflict_cleared',
  'firm_contacted',
  'firm_instructed',
  'firm_completed',
  'note_added',
  'next_action_set',
  'lead_closed',
  'lead_reopened',
  'details_exported',
  'fee_recorded',
  'credit_issued',
  'sar_exported',
] as const
export type LeadEventType = (typeof LEAD_EVENT_TYPES)[number]
export const LEAD_EVENT_LABELS: Record<LeadEventType, string> = {
  summary_sent: 'Summary sent',
  firm_declined: 'Firm declined',
  firm_accepted: 'Firm accepted',
  firm_conflict_cleared: 'Conflict check cleared',
  firm_contacted: 'Firm confirmed contact',
  firm_instructed: 'Advice issued (instructed)',
  firm_completed: 'Matter completed',
  note_added: 'Note added',
  next_action_set: 'Next action set',
  lead_closed: 'Lead closed',
  lead_reopened: 'Lead reopened',
  details_exported: 'Contact details copied',
  fee_recorded: 'Introduction fee recorded',
  credit_issued: 'Credit issued',
  sar_exported: 'SAR bundle exported',
}

// ---------------------------------------------------------------------------
// Tabs (plan 4.4). Partner referrals sit in "With a firm" (owner decision, 20 Dec 2026).
// ---------------------------------------------------------------------------
export const CRM_TABS = ['needs_action', 'available', 'with_firm', 'closed', 'all'] as const
export type CrmTab = (typeof CRM_TABS)[number]
export const CRM_TAB_LABELS: Record<CrmTab, string> = {
  needs_action: 'Needs action',
  available: 'Available',
  with_firm: 'With a firm',
  closed: 'Closed',
  all: 'All',
}
export type CrmTabCounts = Record<CrmTab, number>

// ---------------------------------------------------------------------------
// lead_claims statuses (live check constraint lead_claims_status_check)
// ---------------------------------------------------------------------------
export const CLAIM_STATUSES = ['locked', 'offered', 'claimed', 'dispatched_pms', 'contacted', 'expired', 'released'] as const
export type ClaimStatus = (typeof CLAIM_STATUSES)[number]
export const OPEN_CLAIM_STATUSES: readonly ClaimStatus[] = ['locked', 'offered']
export const ACCEPTED_STATUS_LIST: readonly ClaimStatus[] = ['claimed', 'dispatched_pms', 'contacted']
export const CLAIM_STATUS_LABELS: Record<ClaimStatus, string> = {
  locked: 'Hold',
  offered: 'Offered',
  claimed: 'Accepted',
  dispatched_pms: 'Accepted (sent to case system)',
  contacted: 'Contacted',
  expired: 'Ended, no reply',
  released: 'Released',
}
/** Manual rows (cockpit or npm lead:handoff) use dossier_id = `${MANUAL_DOSSIER_PREFIX}${leadId}`. */
export const MANUAL_DOSSIER_PREFIX = 'manual_'
export const MANUAL_SUMMARY_NOTE_PREFIX = 'Manual summary sent to '
export const MANUAL_HANDOFF_NOTE_PREFIX = 'Manual hand-off to '

// ---------------------------------------------------------------------------
// Estimated signing deadline (plan 3.4, decision 2)
// ---------------------------------------------------------------------------
export const SIGNING_DEADLINE_ANSWERS = ['within_48h', 'this_week', 'ten_plus_days', 'no_deadline'] as const
export type SigningDeadlineAnswer = (typeof SIGNING_DEADLINE_ANSWERS)[number]
export const SIGNING_DEADLINE_ANSWER_LABELS: Record<SigningDeadlineAnswer, string> = {
  within_48h: 'Within 48 hours',
  this_week: 'This week',
  ten_plus_days: '10 or more days',
  no_deadline: 'No deadline yet',
}
/** Hours after the lead arrived. Answers not listed get no estimated date. */
export const ESTIMATED_DEADLINE_HOURS: Partial<Record<SigningDeadlineAnswer, number>> = {
  within_48h: 48,
  this_week: 7 * 24,
}
export const ESTIMATED_DEADLINE_NOTE = "estimated from the employee's answer"

// ---------------------------------------------------------------------------
// Needs action (plan 4.5)
// ---------------------------------------------------------------------------
export const NEEDS_ACTION_REASONS = [
  'available_too_long',
  'hold_ending_soon',
  'hold_ended_no_reply',
  'accepted_no_contact',
  'next_action_due',
  'deadline_close',
  'one_firm_declined',
] as const
export type NeedsActionReason = (typeof NEEDS_ACTION_REASONS)[number]
export const NEEDS_ACTION_LABELS: Record<NeedsActionReason, string> = {
  available_too_long: 'Available for more than 4 working hours',
  hold_ending_soon: "A firm's hold ends within 1 working hour",
  hold_ended_no_reply: 'Hold ended, no reply',
  accepted_no_contact: 'Accepted, no contact confirmed after 1 working day',
  next_action_due: 'Next action is due',
  deadline_close: 'Estimated deadline within 48 hours, no firm has accepted',
  one_firm_declined: 'One-firm consent and the firm declined. Ask the employee before trying another firm',
}

export type ConsentScope = 'one_firm' | 'several_firms'
export const CONSENT_SCOPE_LABELS: Record<ConsentScope, string> = {
  one_firm: 'One firm only',
  several_firms: 'Several firms',
}

// ---------------------------------------------------------------------------
// Received-date filter (UK days, kept in the web address)
// ---------------------------------------------------------------------------
export const RECEIVED_RANGES = ['7d', '30d', '90d', 'all', 'custom'] as const
export type ReceivedRange = (typeof RECEIVED_RANGES)[number]
export const RECEIVED_RANGE_LABELS: Record<ReceivedRange, string> = {
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  '90d': 'Last 90 days',
  all: 'All time',
  custom: 'Custom range',
}
/** All time by default, so an old lead that needs action is never hidden. */
export const DEFAULT_RECEIVED_RANGE: ReceivedRange = 'all'

export const EXPORTABLE_FIELDS = ['first_name', 'email', 'phone'] as const
export type ExportableField = (typeof EXPORTABLE_FIELDS)[number]

export const CRM_LIST_PAGE_SIZE = 50
export const CRM_TEXT_LIMITS = { note: 2000, reason: 500, nextAction: 200, firmName: 200, sraNumber: 30 } as const

// ---------------------------------------------------------------------------
// Database rows
// ---------------------------------------------------------------------------
export interface ConflictCheckAnswers {
  employer_name?: string
  signing_deadline?: string
  has_draft_agreement?: boolean
  skipped?: boolean
}
export interface LeadBenchmarkData {
  is_test?: boolean
  consent_version?: string
  consent_recorded_at?: string
  conflict_check?: ConflictCheckAnswers
  signing_urgency?: string
  [key: string]: unknown
}

/** Columns selected for CRM use. Never add claim_token to any API response. */
export const LEAD_ROW_COLUMNS =
  'id, created_at, first_name, email, phone, postcode, postcode_region, salary, age, months_service, years_service, ' +
  'offer_amount, reason, discrimination, discrimination_flag, verdict, minimum_estimate, typical_low, typical_high, ' +
  'contact_time, preferred_time, consent, email_verified, partner_id, source_url, benchmark_data, ' +
  'no_match_email_sent_at, closed_reason, closed_at, outcome, outcome_at, next_action, next_action_due, ' +
  'introduction_fee_gbp, credit_gbp, credit_reason, credited_at'

export interface LeadRow {
  id: string
  created_at: string
  first_name: string | null
  email: string
  phone: string | null
  postcode: string | null
  postcode_region: string | null
  salary: number | null
  age: number | null
  months_service: number | null
  years_service: number | null
  offer_amount: number | null
  reason: string | null
  discrimination: string | boolean | null
  discrimination_flag: boolean | null
  verdict: string | null
  minimum_estimate: number | null
  typical_low: number | null
  typical_high: number | null
  contact_time: string | null
  preferred_time: string | null
  consent: boolean
  email_verified: boolean
  partner_id: string | null
  source_url: string | null
  benchmark_data: LeadBenchmarkData | null
  no_match_email_sent_at: string | null
  closed_reason: ClosedReason | null
  closed_at: string | null
  outcome?: LeadOutcome | null
  outcome_at?: string | null
  next_action: string | null
  /** 'YYYY-MM-DD', a UK (Europe/London) calendar day. */
  next_action_due: string | null
  /** Operational fee and 48-hour credit ledger (internal tracking only). */
  introduction_fee_gbp?: number | null
  credit_gbp?: number | null
  credit_reason?: string | null
  credited_at?: string | null
}

/** claim_token is deliberately absent. */
export const LEAD_CLAIM_COLUMNS =
  'id, dossier_id, lead_id, panel_firm_id, status, locked_at, expires_at, claimed_at, notes, created_at, solicitor_panel(firm_name)'

export interface LeadClaimRow {
  id: string
  dossier_id: string
  lead_id: string | null
  panel_firm_id: string | null
  status: ClaimStatus
  locked_at: string
  expires_at: string
  claimed_at: string | null
  notes: string | null
  created_at: string
  /** Flattened from the solicitor_panel join by the loader. */
  panel_firm_name: string | null
}

export const LEAD_EVENT_COLUMNS = 'id, lead_id, type, panel_firm_id, firm_name, actor, details, created_at'
/** For lists: no details, so notes never travel in bulk. */
export const LEAD_EVENT_SUMMARY_COLUMNS = 'id, lead_id, type, panel_firm_id, firm_name, actor, created_at'

export interface LeadEventRow {
  id: string
  lead_id: string
  type: LeadEventType
  panel_firm_id: string | null
  firm_name: string | null
  /** Admin email, `firm:<panel id>` or `system`. */
  actor: string
  details: Record<string, unknown>
  created_at: string
}
export type LeadEventSummary = Omit<LeadEventRow, 'details'>

// ---------------------------------------------------------------------------
// Computed views
// ---------------------------------------------------------------------------
export interface EstimatedDeadline {
  answer: SigningDeadlineAnswer | null
  answerLabel: string | null
  /** ISO instant, or null when the answer gives no date. */
  estimatedAt: string | null
  note: typeof ESTIMATED_DEADLINE_NOTE
}
export interface TimeInStage {
  since: string
  workingMinutes: number
  capped: boolean
  label: string
}

export interface LeadListItem {
  id: string
  receivedAt: string
  firstName: string | null
  area: string
  offerAmount: number | null
  verdict: string | null
  stage: LeadStage
  stageLabel: string
  isTest: boolean
  firmLabel: string | null
  timeInStage: TimeInStage
  estimatedDeadline: EstimatedDeadline
  consentScope: ConsentScope
  nextAction: { text: string | null; due: string | null }
  needsAction: NeedsActionReason[]
}

export interface ReceivedRangeView {
  key: ReceivedRange
  from: string | null
  to: string | null
  label: string
}

export interface LeadListRequest {
  tab?: CrmTab
  range?: ReceivedRange
  from?: string
  to?: string
  test?: boolean
  page?: number
  /** Search term. Sent in the POST body only, never in a web address, log or analytics event. */
  q?: string
}

export interface LeadListResponseData {
  items: LeadListItem[]
  counts: CrmTabCounts
  tab: CrmTab
  page: number
  pageSize: number
  total: number
  totalPages: number
  range: ReceivedRangeView
  includeTest: boolean
  generatedAt: string
}

export interface LeadClaimView {
  id: string
  status: ClaimStatus
  statusLabel: string
  firmLabel: string
  panelFirmId: string | null
  lockedAt: string
  expiresAt: string
  claimedAt: string | null
  isManual: boolean
  isOpen: boolean
  isOverdue: boolean
  canDecline: boolean
  isAccepted: boolean
}

export interface TimelineEntry {
  at: string
  source: 'event' | 'claim'
  label: string
  actor: string | null
  firmName: string | null
  detail: string | null
  sourceId: string
}

export interface DuplicateLeadMatch {
  id: string
  createdAt: string
  matchOn: ('email' | 'phone')[]
}

export interface LeadLedgerView {
  introductionFeeGbp: number | null
  creditGbp: number | null
  creditReason: string | null
  creditedAt: string | null
}

export interface LeadDetail {
  lead: {
    id: string
    receivedAt: string
    firstName: string | null
    email: string
    phone: string | null
    postcode: string | null
    area: string
    region: string | null
    contactTime: string | null
    sourceUrl: string | null
    partnerId: string | null
  }
  figures: {
    salary: number | null
    age: number | null
    monthsService: number | null
    yearsService: number | null
    offerAmount: number | null
    verdict: string | null
    minimumEstimate: number | null
    typicalLow: number | null
    typicalHigh: number | null
    reason: string | null
    discrimination: boolean
  }
  conflictCheck: {
    employerName: string | null
    signingDeadlineAnswer: string | null
    signingDeadlineLabel: string | null
    hasDraftAgreement: boolean | null
  }
  stage: LeadStage
  stageLabel: string
  firmLabel: string | null
  isTest: boolean
  needsAction: NeedsActionReason[]
  timeInStage: TimeInStage
  estimatedDeadline: EstimatedDeadline
  consent: { version: string | null; recordedAt: string | null; scope: ConsentScope }
  closed: { reason: ClosedReason | null; reasonLabel: string; at: string; byDay5Email: boolean } | null
  outcome: { value: LeadOutcome; label: string; at: string } | null
  nextAction: { text: string | null; due: string | null }
  claims: LeadClaimView[]
  events: LeadEventRow[]
  timeline: TimelineEntry[]
  partnerFirm: { reference: string; firmName: string | null; lookupError: string | null } | null
  /** Firms holding an accepted row: the ones to tell if consent is withdrawn or erased. */
  firmsWithDetails: string[]
  /** Firms that received a case summary (not accepted): also in scope for UK GDPR Art. 19 notifications. */
  firmsWithSummary: string[]
  /** Active panel firms, for the firm-name suggestions. */
  panelFirms: { id: string; firmName: string }[]
  summary: { text: string | null; error: string | null }
  /** Operational fee and credit ledger (internal tracking only). */
  ledger: LeadLedgerView
  /** Matching leads within 30 days on normalised email or UK phone (non-blocking warning). */
  duplicates: DuplicateLeadMatch[]
}

export interface EraseLeadResponseData {
  leadId: string
  reference: string
  erasedAt: string
  alreadyErased: boolean
  art19NotificationList: {
    firmsWithDetails: string[]
    firmsWithSummary: string[]
    partnerFirm: { reference: string; firmName: string | null } | null
  }
  detail: LeadDetail
}

// ---------------------------------------------------------------------------
// POST /api/cockpit/leads/[id]/actions/
// ---------------------------------------------------------------------------
export type LeadActionRequest =
  | { action: 'summary_sent'; firmName: string; panelFirmId?: string | null; sraNumber?: string | null }
  | { action: 'firm_declined'; claimId: string; reason: string }
  | { action: 'firm_accepted'; firmName: string; sraNumber?: string | null }
  | { action: 'firm_contacted'; claimId: string }
  | { action: 'firm_instructed'; claimId: string }
  | { action: 'firm_completed'; claimId: string; feeGbp?: number | null }
  | { action: 'close'; reason: ClosedReason; note?: string }
  | { action: 'reopen' }
  | { action: 'note'; note: string }
  | { action: 'set_next_action'; text: string; due: string | null }
  | { action: 'details_exported'; fields: ExportableField[] }
  | { action: 'fee_recorded'; feeGbp: number; note?: string }
  | { action: 'credit_issued'; creditGbp: number; reason: string }
export type LeadActionName = LeadActionRequest['action']
export const LEAD_ACTION_NAMES: readonly LeadActionName[] = [
  'summary_sent',
  'firm_declined',
  'firm_accepted',
  'firm_contacted',
  'firm_instructed',
  'firm_completed',
  'close',
  'reopen',
  'note',
  'set_next_action',
  'details_exported',
  'fee_recorded',
  'credit_issued',
]
export interface LeadActionResponseData {
  detail: LeadDetail
  message: string
}

// ---------------------------------------------------------------------------
// API envelope
// ---------------------------------------------------------------------------
export type ApiSuccess<T> = { success: true; data: T }
export type ApiFailure = { success: false; error: string; partial?: boolean }
export type ApiResponse<T> = ApiSuccess<T> | ApiFailure
