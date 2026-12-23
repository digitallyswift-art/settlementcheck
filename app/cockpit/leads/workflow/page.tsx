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

import VisualWorkflowDiagram from '@/app/cockpit/components/VisualWorkflowDiagram';
import type { VisualWorkflowStage } from '@/app/cockpit/components/VisualWorkflowDiagram';
import { getCaseDossierMermaidDiagram } from '@/lib/agentic-engine/langgraph/case-dossier/case-dossier-graph';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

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

export default async function LeadsWorkflowPage() {
  const mermaid = await getCaseDossierMermaidDiagram();

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-serif text-2xl text-[#0B1F3A]">Leads workflow</h1>
        <p className="mt-1 text-sm text-[#475569]">
          Case-dossier graph, drawn live from the compiled LangGraph instance. Every stage lists what it reads, what it writes, where it hands off and a plain-English summary.
        </p>
      </header>

      <VisualWorkflowDiagram
        heading="Graph 4 · Case dossier"
        subheading="Six deterministic stages, plus two terminal emit nodes that connect Leads to CRM and Outreach"
        stages={STAGES}
      />

      <section
        aria-labelledby="mermaid-source-heading"
        className="rounded-2xl border border-[#E5DFD3] bg-white p-5"
      >
        <h2 id="mermaid-source-heading" className="font-serif text-lg text-[#0B1F3A]">
          Current Mermaid source
        </h2>
        <p className="mt-1 text-xs text-[#64748B]">
          Live output of <code className="font-mono text-[11px]">compiledGraph.getGraph().drawMermaid()</code>. A snapshot of this is also committed to <code className="font-mono text-[11px]">docs/cockpit/leads-workflow.md</code>.
        </p>
        <pre className="mt-3 overflow-x-auto rounded-lg bg-[#F7F4EE] p-4 text-xs text-[#0B1F3A]">
          <code>{mermaid}</code>
        </pre>
      </section>
    </div>
  );
}
