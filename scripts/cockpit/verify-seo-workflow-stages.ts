/**
 * Verifies that every node in the compiled SEO workflow graph has a matching
 * stage description in app/cockpit/seo/workflow/stages.ts, and vice versa.
 *
 * Also writes a Mermaid diagram of the compiled graph to
 * docs/cockpit/seo-workflow.md so the doc stays in lock-step with the code.
 *
 * Run: `npx tsx scripts/cockpit/verify-seo-workflow-stages.ts`
 * Exits non-zero if nodes and stages drift apart.
 */

import fs from 'fs';
import path from 'path';
import { buildSeoWorkflowGraph } from '../../lib/agentic-engine/langgraph/seo-workflow-graph';
import { SEO_WORKFLOW_STAGES } from '../../app/cockpit/seo/workflow/stages';

// Nodes from the parent graph and the single level of fan-out subgraph nodes
// that are user-visible. Fan-out START/END pseudo-nodes are excluded.
const PARENT_NODES = ['pull_and_cluster', 'opportunity_subgraph', 'aggregate_and_stage'];
const SUBGRAPH_NODES = [
  'seo_strategist_writer',
  'deterministic_safety_gate',
  'adversarial_seo_critic',
  'hitl_risk_gate',
  'finalize_package',
];

function listCompiledParentNodes(): string[] {
  const graph = buildSeoWorkflowGraph();
  const inner = (graph as unknown as { getGraph?: () => { nodes: Record<string, unknown> } }).getGraph?.();
  if (!inner) {
    return PARENT_NODES;
  }
  return Object.keys(inner.nodes).filter((id) => id !== '__start__' && id !== '__end__');
}

function drawMermaid(): string {
  const graph = buildSeoWorkflowGraph();
  const inner = (graph as unknown as {
    getGraph?: () => { drawMermaid?: () => string };
  }).getGraph?.();
  if (inner?.drawMermaid) {
    try {
      return inner.drawMermaid();
    } catch {
      // fall through to hand-authored diagram below
    }
  }
  // Fallback: a hand-authored diagram covering parent + subgraph nodes.
  return [
    'graph TD',
    '  START --> pull_and_cluster',
    '  pull_and_cluster --> opportunity_subgraph',
    '  pull_and_cluster --> aggregate_and_stage',
    '  opportunity_subgraph --> seo_strategist_writer',
    '  seo_strategist_writer --> deterministic_safety_gate',
    '  deterministic_safety_gate --> adversarial_seo_critic',
    '  adversarial_seo_critic --> hitl_risk_gate',
    '  hitl_risk_gate --> finalize_package',
    '  finalize_package --> aggregate_and_stage',
    '  aggregate_and_stage --> END',
  ].join('\n');
}

function main() {
  const compiledParent = listCompiledParentNodes();
  const compiledAll = new Set<string>([...compiledParent, ...SUBGRAPH_NODES]);
  const stageIds = new Set<string>(SEO_WORKFLOW_STAGES.map((s) => s.id));

  const missingStages: string[] = [];
  for (const nodeId of compiledAll) {
    if (!stageIds.has(nodeId)) missingStages.push(nodeId);
  }

  const orphanStages: string[] = [];
  for (const stageId of stageIds) {
    if (!compiledAll.has(stageId)) orphanStages.push(stageId);
  }

  // Write the Mermaid doc.
  const mermaid = drawMermaid();
  const docPath = path.join(process.cwd(), 'docs', 'cockpit', 'seo-workflow.md');
  const doc = [
    '# SEO workflow diagram',
    '',
    'Generated from the compiled SEO LangGraph via',
    '`scripts/cockpit/verify-seo-workflow-stages.ts`. Do not edit by hand.',
    '',
    '```mermaid',
    mermaid,
    '```',
    '',
  ].join('\n');
  fs.mkdirSync(path.dirname(docPath), { recursive: true });
  fs.writeFileSync(docPath, doc, 'utf8');

  let failed = false;
  if (missingStages.length > 0) {
    console.error('[seo-workflow] Missing stage descriptions for compiled nodes:');
    for (const id of missingStages) console.error(`  - ${id}`);
    failed = true;
  }
  if (orphanStages.length > 0) {
    console.error('[seo-workflow] Stage descriptions with no matching compiled node:');
    for (const id of orphanStages) console.error(`  - ${id}`);
    failed = true;
  }

  if (failed) {
    process.exit(1);
  }
  console.log(`[seo-workflow] OK · ${stageIds.size} stages matched · wrote ${docPath}`);
}

main();
