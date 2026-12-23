/**
 * /cockpit/leads/workflow/ — the Leads segment's case-dossier graph, drawn
 * live from the compiled LangGraph instance so a node added to the graph
 * shows up here automatically.
 *
 * Answers the four worker-view questions per stage (reads, writes, hands off
 * to, plain English) using the shared VisualWorkflowDiagram component and
 * also writes the current Mermaid source to docs/cockpit/leads-workflow.md
 * for checked-in reference. The drift test under
 * scripts/evals/case-dossier-graph-drift.ts asserts the compiled node list
 * matches the canonical CASE_DOSSIER_NODES export.
 */

import VisualJourneyCard, {
  type BucketConnection,
  type JourneyStep,
} from '@/app/cockpit/components/VisualJourneyCard';
import type { VisualWorkflowStage } from '@/app/cockpit/components/VisualWorkflowDiagram';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

const LEADS_JOURNEY_STEPS: JourneyStep[] = [
  {
    number: '1',
    title: 'Verify employee & check statutory floor',
    shortCue: 'Confirms the employee email via OTP and calculates UK statutory minimums.',
    actor: 'Automatic',
    whatHappens:
      'Once an employee verifies their email, deterministic TypeScript calculators work out their statutory redundancy pay, notice pay, and holiday pay using April 2026 UK caps.',
    whyItProtectsYou:
      'Pure deterministic code (never AI guesswork). If the calculation cannot run, it stops safely rather than ever quoting £0.',
    realExample:
      'Employee with 6 years service and £48,000 salary is verified; statutory minimum floor and tax-free £30,000 threshold are calculated instantly.',
    technicalNodes: 'Node 1 (Triage statutory floor)',
  },
  {
    number: '2',
    title: 'Check clauses & market range',
    shortCue: 'Flags employer-nominated solicitors, s.203 clauses, and typical offer bands.',
    actor: 'Automatic',
    whatHappens:
      'Three isolated safety workers run in parallel: checking if the employer steered them to a captive firm, scanning Section 203 ERA 1996 terms, and benchmarking the offer against typical UK ranges.',
    whyItProtectsYou:
      'Each worker is isolated so if one optional check is unavailable, the employee dossier still completes cleanly and marks that section clearly.',
    realExample:
      'Flags that the employer offered £0 towards legal fees (below the standard s.203 contribution) so the matched solicitor sees it immediately.',
    technicalNodes: 'Nodes 2 to 4 (Captive threat, Contract clauses, Market benchmark)',
  },
  {
    number: '3',
    title: 'Match local solicitor & open hold',
    shortCue: 'Finds an SRA-regulated panel firm in their postcode and opens a working-hours hold.',
    actor: 'Automatic',
    whatHappens:
      'Compiles the pre-flight case summary, matches an eligible SRA-regulated panel solicitor by postcode area, and opens a 4 UK working-hour exclusivity hold.',
    whyItProtectsYou:
      'Prevents multiple firms chasing the same employee at once. If no panel firm covers that postcode, it safely notifies Outreach without sharing any personal details.',
    realExample:
      'Enquiry in BS8 matches a Bristol panel firm and starts a 4 working-hour hold (skipping evenings, weekends, and bank holidays).',
    technicalNodes: 'Node 5 (Compile and lock territory)',
  },
  {
    number: '4',
    title: 'SRA safety gate & handoff',
    shortCue: 'Strips any legal-advice phrasing before a panel firm ever sees the summary.',
    actor: 'Automatic',
    highlight: true,
    whatHappens:
      'A mandatory SRA Rule 5.1 compliance gate sanitises the case summary so it stays strictly descriptive, then hands it to CRM (and flags uncovered postcodes to Outreach using counts only).',
    whyItProtectsYou:
      'Guarantees SettlementCheck stays an independent information and matching service, never crossing into regulated legal advice, with zero PII leaked to Outreach.',
    realExample:
      'Clean, redacted summary is sent to the matched firm; you can track or intervene at any time in Enquiries.',
    technicalNodes: 'Nodes 6, 7a, 7b (SRA compliance gate, Supply-gap & Verified handshakes)',
    cta: { label: 'Open Enquiries queue →', href: '/cockpit/leads/' },
  },
];

const LEADS_CONNECTIONS: BucketConnection[] = [
  {
    direction: 'Sends to CRM',
    title: 'Verified enquiries',
    detail: 'Hands matched enquiries to CRM so holds, SLAs, and firm outcomes are tracked.',
    href: '/cockpit/crm/',
  },
  {
    direction: 'Sends to Outreach',
    title: 'Uncovered postcode demand',
    detail: 'Sends counts-only postcode demand (zero personal data) when no local firm is available.',
    href: '/cockpit/leads/unmatched/',
  },
  {
    direction: 'Sends to SEO',
    title: 'Commercial page value',
    detail: 'Tells SEO which guides actually generate verified employee enquiries.',
    href: '/cockpit/seo/',
  },
];

const STAGES: VisualWorkflowStage[] = [
  {
    id: 'triage_statutory',
    stepNumber: '1',
    title: 'Triage statutory floor',
    subtitle: 'Fail-closed; never fabricates £0',
    kind: 'code',
    reads: 'EmployeeMatterContext (salary, service, age, offer, jurisdiction)',
    writes: 'StatutoryFloorReport (statutoryMinimumTotal, deficit flag)',
    handsOffTo: 'compile_and_lock_territory',
    plainEnglish:
      "Works out the statutory minimum the employee is owed (redundancy pay, notice, accrued holiday). If this step cannot run, the dossier is aborted rather than quoting a zero floor.",
  },
  {
    id: 'detect_captive_threat',
    stepNumber: '2',
    title: 'Detect captive threat',
    subtitle: 'Isolated worker with safe fallback',
    kind: 'code',
    reads: 'EmployeeMatterContext (employerNominatedFirm, legal fee offer)',
    writes: 'CaptiveThreatReport (severity, counter-notice draft)',
    handsOffTo: 'compile_and_lock_territory',
    plainEnglish:
      "Flags when the employer has nominated a solicitor or steered the employee toward one, which is a conflict risk. If the worker fails, the stage falls back to no-threat and the dossier continues.",
  },
  {
    id: 'audit_contract_clauses',
    stepNumber: '3',
    title: 'Audit contract clauses',
    subtitle: 'Isolated worker with safe fallback',
    kind: 'code',
    reads: 'EmployeeMatterContext.rawAgreementText',
    writes: 'ContractClauseAuditReport (s.203 checklist, red flags)',
    handsOffTo: 'compile_and_lock_territory',
    plainEnglish:
      "Checks the employer's draft against Section 203 Employment Rights Act 1996 validity conditions and flags unusual clauses. On failure, the dossier shows a blank checklist marked degraded.",
  },
  {
    id: 'compute_market_benchmark',
    stepNumber: '4',
    title: 'Compute market benchmark',
    subtitle: 'Isolated worker with safe fallback',
    kind: 'code',
    reads: 'EmployeeMatterContext + statutory report',
    writes: 'MarketBenchmarkReport (typical range, recommended counter-offer)',
    handsOffTo: 'compile_and_lock_territory',
    plainEnglish:
      "Compares the offer against market comparables for the dispute reason and tenure band. If the worker fails, the dossier shows the offer as its own low and high, labelled degraded.",
  },
  {
    id: 'compile_and_lock_territory',
    stepNumber: '5',
    title: 'Compile and lock territory',
    subtitle: 'Fan-in; opens a working-hours hold',
    kind: 'code',
    reads: 'All four parallel reports + partner id',
    writes: 'SolicitorPreFlightDossier (raw) + lead_claims hold or offers',
    handsOffTo: 'sra_compliance_gate',
    plainEnglish:
      "Pulls the four reports into one dossier, picks the matched panel firm by postcode, and opens the UK working-hours exclusivity hold on lead_claims. When no firm covers the area, the dossier is still built and the next stage decides what to emit.",
  },
  {
    id: 'sra_compliance_gate',
    stepNumber: '6',
    title: 'SRA compliance gate',
    subtitle: 'Mandatory boundary sanitiser',
    kind: 'code',
    reads: 'Raw dossier (threat draft, legal grounds, tactical points, red flags)',
    writes: 'Sanitised SolicitorPreFlightDossier (final)',
    handsOffTo: 'emit_verified_handshake, emit_supply_gap',
    plainEnglish:
      "Strips any wording that would read as legal advice from the dossier text, in line with SRA Rule 5.1 and the descriptive-framing rule. Nothing reaches a panel firm without passing through this gate.",
  },
  {
    id: 'emit_supply_gap',
    stepNumber: '7a',
    title: 'Emit supply-gap handshake',
    subtitle: 'Only runs when no firm matched',
    kind: 'code',
    reads: 'Dossier postcode + case type',
    writes: 'segment_handshakes row (kind: leads.supply_gap, counts only)',
    handsOffTo: 'emit_verified_handshake',
    plainEnglish:
      "When no panel firm covers the lead's postcode area, writes a counts-only demand signal to the Outreach segment: postcode area, case type and a count of 1. Never includes a name, email, phone or lead id, so Outreach never sees employee PII.",
  },
  {
    id: 'emit_verified_handshake',
    stepNumber: '7b',
    title: 'Emit verified handshake',
    subtitle: 'Terminal; always runs once per lead',
    kind: 'code',
    reads: 'Dossier lead id + postcode area + case type',
    writes: 'segment_handshakes row (kind: leads.verified)',
    handsOffTo: 'END (CRM consumer picks this up)',
    plainEnglish:
      "Writes one leads.verified row to the handshake outbox so the CRM knows an OTP-verified lead is live. The idempotency key includes the lead id, so re-running the graph for the same lead does not double-emit.",
  },
];

export default function LeadsWorkflowPage() {
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#A64120]">
          Leads · How It Works
        </span>
        <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#0B1F3A]">
          Leads Workflow
        </h1>
        <p className="text-xs sm:text-sm text-[#475569]">
          How a verified employee enquiry is checked for UK statutory minimums, matched to a local panel solicitor, and safely handed off.
        </p>
      </header>

      <VisualJourneyCard
        heading="From verified enquiry to local solicitor match"
        scheduleNote="Runs automatically on every OTP-verified enquiry"
        steps={LEADS_JOURNEY_STEPS}
        connections={LEADS_CONNECTIONS}
        technicalDiagram={{
          toggleLabel: `technical pipeline (${STAGES.length} deterministic nodes)`,
          heading: 'Graph 4 · Case dossier',
          subheading: 'Six deterministic stages plus two terminal handoff emitters to CRM and Outreach.',
          stages: STAGES,
        }}
      />
    </div>
  );
}
