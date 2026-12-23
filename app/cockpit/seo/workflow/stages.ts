import type { VisualWorkflowStage } from '@/app/cockpit/components/VisualWorkflowDiagram';

/**
 * Plain-English stage descriptions for the SEO workflow.
 *
 * Node ids here MUST match node ids in both compiled graphs:
 *   - lib/agentic-engine/langgraph/seo-workflow-graph.ts (parent)
 *   - lib/agentic-engine/langgraph/consolidated-opportunity-subgraph.ts (child)
 *
 * The eval at scripts/cockpit/verify-seo-workflow-stages.ts fails if a node
 * in either compiled graph has no matching entry here, or vice versa. Keep
 * this list current when a node is added, renamed or deleted.
 */

export const SEO_WORKFLOW_STAGES: VisualWorkflowStage[] = [
  {
    id: 'pull_and_cluster',
    stepNumber: 'Step 1',
    title: 'Pull & cluster GSC data',
    subtitle: 'Live Google Search Console query → page map',
    kind: 'code',
    reads: 'gsc-client · live-page-reader',
    writes: 'Clustered opportunity set',
    handsOffTo: 'Opportunity subgraph',
    plainEnglish:
      'Pulls the last 28 days of query and page data from Google Search Console, then clusters queries that share an intent and a target page. Produces the shortlist that the next stage reasons over.',
  },
  {
    id: 'opportunity_subgraph',
    stepNumber: 'Step 2',
    title: 'Opportunity subgraph (fan-out)',
    subtitle: 'One run per clustered opportunity',
    kind: 'code',
    reads: 'Cluster from Step 1',
    writes: 'Per-opportunity trace',
    handsOffTo: 'Aggregate & stage',
    plainEnglish:
      'Runs the five-node writer → safety → critic → risk → finalize chain once per opportunity. Each run is independent so one bad opportunity cannot stall the queue.',
  },
  {
    id: 'seo_strategist_writer',
    stepNumber: 'Step 2a',
    title: 'Strategist writer',
    subtitle: 'Drafts title, meta and FAQ',
    kind: 'llm',
    reads: 'Live page snapshot · SERP pixel widths',
    writes: 'Draft title/meta/FAQ with character counts',
    handsOffTo: 'Deterministic safety gate',
    plainEnglish:
      'An LLM proposes a calibrated title (50–60 chars), meta description (140–155 chars) and one FAQ. The writer has access to the live page so suggestions are grounded in what is already published.',
  },
  {
    id: 'deterministic_safety_gate',
    stepNumber: 'Step 2b',
    title: 'Deterministic safety gate',
    subtitle: 'Hard rules only · 0 tokens',
    kind: 'code',
    reads: 'seo-blast-radius-guard · brand-standards',
    writes: 'VALIDATED or REJECTED verdict',
    handsOffTo: 'Adversarial critic',
    plainEnglish:
      'Pure code checks: title budget, meta budget, banned buzzwords, em dashes, protected-route rules and statutory-cap literals. A reject here never reaches a human reviewer.',
  },
  {
    id: 'adversarial_seo_critic',
    stepNumber: 'Step 2c',
    title: 'Adversarial critic',
    subtitle: 'Second LLM argues against the draft',
    kind: 'llm',
    reads: 'Draft · SERP snapshot · competitor diffs',
    writes: 'Risk reasons · trade-off summary',
    handsOffTo: 'HITL risk gate',
    plainEnglish:
      'A second agent plays devil’s advocate against the draft, listing failure modes and trade-offs. Its output feeds the risk tiering, not an edit to the draft itself.',
  },
  {
    id: 'hitl_risk_gate',
    stepNumber: 'Step 2d',
    title: 'HITL risk gate',
    subtitle: 'Tiers for LOW / MEDIUM / HIGH risk',
    kind: 'code',
    reads: 'Critic output · route protection flags',
    writes: 'Deployment risk tier',
    handsOffTo: 'Finalize package',
    plainEnglish:
      'Classifies the package as LOW, MEDIUM or HIGH risk. HIGH risk is never auto-applied. The cockpit approvals queue is the human gate for the rest.',
  },
  {
    id: 'finalize_package',
    stepNumber: 'Step 2e',
    title: 'Finalize package',
    subtitle: 'Assemble the stageable artifact',
    kind: 'code',
    reads: 'Draft · risk tier · adversarial notes',
    writes: 'seo_autonomous_actions row (STAGED)',
    handsOffTo: 'Aggregate & stage',
    plainEnglish:
      'Writes the final, reviewable package into seo_autonomous_actions with status STAGED. From here the opportunities approvals queue takes over.',
  },
  {
    id: 'aggregate_and_stage',
    stepNumber: 'Step 3',
    title: 'Aggregate & stage',
    subtitle: 'Persist · telemetry · handshakes',
    kind: 'code',
    reads: 'All per-opportunity results',
    writes: 'Run log · outcomes ledger · segment_handshakes',
    handsOffTo: 'Human review · Content segment',
    plainEnglish:
      'Collects every opportunity outcome, persists the run log and outcomes ledger, and emits seo.gap_topic handshakes to Content when a GSC query has impressions but no matching guide page.',
  },
];

export const SEO_WORKFLOW_HEADING = 'SEO workflow · existing pages (Graph 1)';
export const SEO_WORKFLOW_SUBHEADING =
  'From live Google Search Console data to a human-reviewable optimisation, with handoffs to Content and Leads.';
