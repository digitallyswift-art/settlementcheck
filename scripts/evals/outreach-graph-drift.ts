/**
 * Drift test — asserts the compiled Outreach graph matches the canonical node
 * list exported from outreach-graph.ts, and that:
 *   - the committed Mermaid snapshot at docs/cockpit/outreach-workflow.md is current
 *   - every node in OUTREACH_NODES has a matching OUTREACH_WORKFLOW_STAGES entry
 *
 * Run:    npx tsx scripts/evals/outreach-graph-drift.ts
 * Update: npx tsx scripts/evals/outreach-graph-drift.ts --update
 */

import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import {
  OUTREACH_NODES,
  getOutreachMermaidDiagram,
} from '../../lib/agentic-engine/langgraph/outreach/outreach-graph';
import { OUTREACH_WORKFLOW_STAGES } from '../../app/cockpit/outreach/workflow/stages';

const SNAPSHOT_PATH = path.resolve(__dirname, '../../docs/cockpit/outreach-workflow.md');
const UPDATE = process.argv.includes('--update');

function fail(message: string): never {
  console.error(`[outreach-graph-drift] ${message}`);
  process.exit(1);
}

async function main() {
  const live = await getOutreachMermaidDiagram();

  for (const node of OUTREACH_NODES) {
    if (!live.includes(node)) {
      fail(
        `Node "${node}" is in OUTREACH_NODES but not in the compiled Mermaid. ` +
          'Did buildOutreachGraph drop or rename it?'
      );
    }
  }

  const stageIds = new Set(OUTREACH_WORKFLOW_STAGES.map((s) => s.id));
  for (const node of OUTREACH_NODES) {
    if (!stageIds.has(node)) {
      fail(
        `Node "${node}" has no entry in OUTREACH_WORKFLOW_STAGES. ` +
          'Add a plain-English stage description to app/cockpit/outreach/workflow/stages.ts.'
      );
    }
  }
  for (const stage of OUTREACH_WORKFLOW_STAGES) {
    if (!OUTREACH_NODES.includes(stage.id as (typeof OUTREACH_NODES)[number])) {
      fail(
        `Stage "${stage.id}" exists in OUTREACH_WORKFLOW_STAGES but not in OUTREACH_NODES. ` +
          'Remove the stage or add the node to the graph.'
      );
    }
  }

  let committed = '';
  try {
    committed = await fs.readFile(SNAPSHOT_PATH, 'utf8');
  } catch {
    if (!UPDATE) {
      fail(
        `Snapshot missing at ${SNAPSHOT_PATH}. Run: npx tsx scripts/evals/outreach-graph-drift.ts --update`
      );
    }
  }

  const header =
    '# Outreach — outreach-graph (auto-generated)\n\n' +
    'Snapshot of the Outreach Mermaid diagram as rendered by the LangGraph runtime.\n' +
    'Regenerate with: `npx tsx scripts/evals/outreach-graph-drift.ts --update`.\n\n' +
    '```mermaid\n';
  const footer = '\n```\n';
  const expected = header + live.trim() + footer;

  if (UPDATE) {
    await fs.mkdir(path.dirname(SNAPSHOT_PATH), { recursive: true });
    await fs.writeFile(SNAPSHOT_PATH, expected, 'utf8');
    console.log(`[outreach-graph-drift] Snapshot updated at ${SNAPSHOT_PATH}`);
    return;
  }

  if (committed.trim() !== expected.trim()) {
    fail(
      'docs/cockpit/outreach-workflow.md is out of date relative to the compiled graph. ' +
        'Run: npx tsx scripts/evals/outreach-graph-drift.ts --update'
    );
  }

  console.log(
    `[outreach-graph-drift] OK · ${OUTREACH_NODES.length} nodes, snapshot + stage descriptions match.`
  );
}

main().catch((err) => {
  console.error('[outreach-graph-drift] crashed:', err);
  process.exit(1);
});
