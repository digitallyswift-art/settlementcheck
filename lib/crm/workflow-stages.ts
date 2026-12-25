/**
 * Named CRM worker set — hand-authored stages for VisualWorkflowDiagram.
 *
 * CRM has NO LangGraph by design (inventory §9 hard rule): the five workers
 * below are deterministic, pure-TypeScript modules and must not be rewritten
 * as a graph. This file is the single source of truth for what runs, what it
 * reads and writes, and which handshakes it consumes or produces.
 *
 * The drift test at scripts/evals/crm-workflow-drift.ts asserts that every id
 * listed here still resolves to an actual worker export and that any CRM
 * worker added later is also listed here.
 */

export interface CrmWorkerStage {
  /** Must match the exported worker name's slug, e.g. `crm-dispatch`. */
  id: string;
  /** Path to the worker module relative to the repo root. */
  modulePath: string;
  /** The named export at `modulePath` the drift test looks for. */
  exportName: string;
  /** Visible step number on the diagram. */
  stepNumber: string;
  title: string;
  subtitle: string;
  /** Human-readable reads/writes summary (data the worker touches). */
  reads: string;
  writes: string;
  /** Downstream segment or worker the output flows to. */
  handsOffTo: string;
  plainEnglish: string;
  /** Handshake kinds this stage consumes (incoming) and produces (outgoing). */
  consumes: string[];
  produces: string[];
}

export const CRM_WORKER_STAGES: readonly CrmWorkerStage[] = [
  {
    id: 'crm-dispatch',
    modulePath: 'lib/agentic-engine/workers/crm-dispatch-worker.ts',
    exportName: 'crmDispatchWorker',
    stepNumber: '1',
    title: 'Dispatch verified lead',
    subtitle: 'Match and hold',
    reads: 'leads.verified handshake; solicitor_panel',
    writes: 'lead_claims (hold); lead_events',
    handsOffTo: 'SLA watchdog + panel firm portal',
    plainEnglish:
      'When Leads says a case is OTP-verified, CRM picks a matching panel firm and creates a hold on lead_claims so the firm has the first look.',
    consumes: ['leads.verified'],
    produces: ['crm.claim_outcome'],
  },
  {
    id: 'sla-watchdog',
    modulePath: 'lib/agentic-engine/workers/sla-watchdog-worker.ts',
    exportName: 'SlaWatchdogWorker',
    stepNumber: '2',
    title: 'SLA watchdog',
    subtitle: 'Expire stale holds',
    reads: 'lead_claims (co-owned with Leads)',
    writes: 'lead_claims.status = expired; lead_events',
    handsOffTo: 'Leads (re-offer loop)',
    plainEnglish:
      'Hourly sweep: if a firm has not accepted or declined a hold within SLA, the hold expires and Leads is told so another firm can be offered.',
    consumes: [],
    produces: ['crm.claim_outcome'],
  },
  {
    id: 'unclaimed-matter-alert',
    modulePath: 'lib/agentic-engine/workers/unclaimed-matter-alert-worker.ts',
    exportName: 'UnclaimedMatterAlertWorker',
    stepNumber: '3',
    title: 'Unclaimed matter alert',
    subtitle: 'Nudge panel firms',
    reads: 'lead_claims; solicitor_panel',
    writes: 'lead_events (notification trail)',
    handsOffTo: 'Panel firm email',
    plainEnglish:
      'Sends a reminder to panel firms that still have an open hold approaching SLA, so holds do not silently expire.',
    consumes: [],
    produces: [],
  },
  {
    id: 'sra-practising-watchdog',
    modulePath: 'lib/agentic-engine/workers/sra-practising-watchdog-worker.ts',
    exportName: 'SraPractisingWatchdogWorker',
    stepNumber: '4',
    title: 'SRA practising watchdog',
    subtitle: 'Verify firm status',
    reads: 'solicitor_panel; public SRA register',
    writes: 'solicitor_panel.sra_status, sra_last_verified_at',
    handsOffTo: 'CRM compliance alerts',
    plainEnglish:
      'Daily check that every panel firm is still SRA-authorised. A newly closed firm shows up as a compliance alert on the CRM home page.',
    consumes: [],
    produces: [],
  },
  {
    id: 'territorial-supply-balancer',
    modulePath: 'lib/agentic-engine/workers/territorial-supply-balancer-worker.ts',
    exportName: 'TerritorialSupplyBalancerWorker',
    stepNumber: '5',
    title: 'Territorial supply balancer',
    subtitle: 'Coverage health',
    reads: 'solicitor_panel; lead_events (postcode demand)',
    writes: 'cockpit_jobs (report-only)',
    handsOffTo: 'Outreach (via leads.supply_gap emitted by Leads)',
    plainEnglish:
      'Weekly report: where demand exists but no active panel firm covers it. Flags coverage gaps for the Outreach segment to pursue.',
    consumes: [],
    produces: ['crm.coverage_changed'],
  },
  {
    id: 'crm-leads-verified-consumer',
    modulePath: 'lib/agentic-engine/workers/crm-leads-verified-consumer-worker.ts',
    exportName: 'CrmLeadsVerifiedConsumer',
    stepNumber: '6',
    title: 'leads.verified consumer',
    subtitle: 'Checks a firm has it',
    reads: 'segment_handshakes (leads.verified); leads; lead_claims',
    writes: 'segment_handshakes (done/rejected); alert email to operations',
    handsOffTo: 'SLA watchdog + panel firm portal',
    plainEnglish:
      'Checks that each verified enquiry is held by or offered to a firm, and flags any that need a person. It never creates holds or offers.',
    consumes: ['leads.verified'],
    produces: [],
  },
  {
    id: 'crm-outreach-applied-consumer',
    modulePath: 'lib/agentic-engine/workers/crm-outreach-applied-consumer-worker.ts',
    exportName: 'CrmOutreachAppliedConsumer',
    stepNumber: '7',
    title: 'outreach.applied consumer',
    subtitle: 'Backfill prospect link',
    reads: 'segment_handshakes (outreach.applied); solicitor_applications',
    writes: 'solicitor_applications.outreach_prospect_id',
    handsOffTo: 'Panel onboarding review',
    plainEnglish:
      'Links an applicant back to the outreach prospect that invited them, so onboarding can see which campaign drove each application.',
    consumes: ['outreach.applied'],
    produces: [],
  },
] as const;

export const CRM_HANDSHAKE_CONSUMERS: readonly string[] = ['leads.verified', 'outreach.applied'];
export const CRM_HANDSHAKE_PRODUCERS: readonly string[] = ['crm.claim_outcome', 'crm.coverage_changed'];
