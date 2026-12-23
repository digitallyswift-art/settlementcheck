import type { VisualWorkflowStage } from '@/app/cockpit/components/VisualWorkflowDiagram';

/**
 * Plain-English stage descriptions for the Outreach workflow.
 *
 * Node ids here MUST match OUTREACH_NODES in:
 *   lib/agentic-engine/langgraph/outreach/outreach-graph.ts
 *
 * The drift test at scripts/evals/outreach-graph-drift.ts fails if a node in
 * the compiled graph has no matching entry here, or vice versa.
 */

export const OUTREACH_WORKFLOW_HEADING = 'Outreach workflow';
export const OUTREACH_WORKFLOW_SUBHEADING =
  'How a prospect firm moves from demand signal to a reviewed, approved outreach email.';

export const OUTREACH_WORKFLOW_STAGES: VisualWorkflowStage[] = [
  {
    id: 'load_prospect',
    stepNumber: 'Step 1',
    title: 'Load prospect',
    subtitle: 'Prospect row + open supply_gap + coverage_changed handshakes',
    kind: 'code',
    reads: 'outreach_prospects · segment_handshakes',
    writes: 'Graph state only',
    handsOffTo: 'verify_sra_status',
    plainEnglish:
      'Loads the prospect row from Supabase and pulls any open leads.supply_gap counts and crm.coverage_changed holds for the postcode areas the prospect covers. If a coverage hold already covers every area the prospect works in, the run ends here.',
  },
  {
    id: 'verify_sra_status',
    stepNumber: 'Step 2',
    title: 'Verify SRA status',
    subtitle: 'Live SRA public register check',
    kind: 'code',
    reads: 'sra.org.uk register · fetchSraRegisterStatus',
    writes: 'sraStatus on graph state',
    handsOffTo: 'score_fit',
    plainEnglish:
      'Reuses the SRA practising watchdog lookup. A firm that is lapsed or intervened is marked ineligible and the run ends; authorised and unknown statuses continue.',
  },
  {
    id: 'score_fit',
    stepNumber: 'Step 3',
    title: 'Score fit',
    subtitle: 'Deterministic: area demand + practice areas + size',
    kind: 'code',
    reads: 'Prospect row · demand signals',
    writes: 'fitScore on graph state',
    handsOffTo: 'draft_message',
    plainEnglish:
      'Pure arithmetic: area demand from handshake counts plus practice area overlap plus firm size. No LLM. Produces a 0 to 100 score with a transparent rationale list.',
  },
  {
    id: 'draft_message',
    stepNumber: 'Step 4',
    title: 'Draft message',
    subtitle: 'Personalised initial or follow-up email',
    kind: 'llm',
    reads: 'Prospect row · demand signals · sequence step',
    writes: 'draftMessage on graph state',
    handsOffTo: 'compliance_gate',
    plainEnglish:
      'LLM drafts a short email using only facts from the prospect record and the handshake counts. No invented volumes. If the LLM is unavailable, a deterministic fallback template is used so the pipeline never stalls.',
  },
  {
    id: 'compliance_gate',
    stepNumber: 'Step 5',
    title: 'Compliance gate',
    subtitle: 'SRA, CAP, anti-AI quality, brand, EBIAP',
    kind: 'code',
    reads: 'draftMessage',
    writes: 'complianceReport on graph state',
    handsOffTo: 'human_approval',
    plainEnglish:
      'Runs five guardrails in sequence. A single BLOCK finding ends the run at the drafted stage with the reason recorded; a PASS lets the draft reach the owner.',
  },
  {
    id: 'human_approval',
    stepNumber: 'Step 6',
    title: 'Human approval',
    subtitle: 'Owner approves, edits or rejects in the cockpit',
    kind: 'human',
    reads: 'draftMessage · complianceReport',
    writes: 'approvedBy · approvedAt on graph state',
    handsOffTo: 'send_and_log',
    plainEnglish:
      'Interrupt: the graph pauses at the awaiting_approval stage. The owner opens /cockpit/outreach/prospects/[id]/, reviews the draft and compliance report, optionally edits the body, and clicks Approve or Reject. No email can leave without this step.',
  },
  {
    id: 'send_and_log',
    stepNumber: 'Step 7',
    title: 'Send and log',
    subtitle: 'Resend send (feature-flagged) + outreach_messages insert',
    kind: 'code',
    reads: 'draftMessage · humanEditedBody · OUTREACH_SEND_ENABLED',
    writes: 'outreach_messages row',
    handsOffTo: 'await_reply',
    plainEnglish:
      'Server-side Resend only. If OUTREACH_SEND_ENABLED is not "true" the send is suppressed and the message is logged with send_status=suppressed_flag_off, so the owner can verify the full pipeline before any real email leaves.',
  },
  {
    id: 'await_reply',
    stepNumber: 'Step 8',
    title: 'Await reply',
    subtitle: 'Scheduled re-entry · follow-up or close',
    kind: 'code',
    reads: 'outreach_messages · bounce / reply signals',
    writes: 'sequenceStep · stage',
    handsOffTo: 'END (next run re-enters)',
    plainEnglish:
      'Not a long-running listener. A scheduled cron re-fires the graph for the same prospect after a wait window and routes to follow_up_1, follow_up_2 (max 2 follow-ups), applied, or closed.',
  },
];
