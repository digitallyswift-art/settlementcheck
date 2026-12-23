/**
 * Drift test — asserts the compiled Graph 4 StateGraph matches the canonical
 * node list exported from case-dossier-graph.ts, and that the committed
 * Mermaid snapshot under docs/cockpit/leads-workflow.md is still current.
 *
 * Run: npx tsx scripts/evals/case-dossier-graph-drift.ts
 * CI: wired into `npm run test:evals`.
 *
 * Why: the /cockpit/leads/workflow/ page is driven by the compiled graph, so
 * any new or removed node should also appear in CASE_DOSSIER_NODES (which the
 * page's annotated stage list mirrors) AND in the committed Mermaid file.
 * Silent drift means the diagram lies about what runs on a live lead.
 */

import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import {
  CASE_DOSSIER_NODES,
  getCaseDossierMermaidDiagram,
} from '../../lib/agentic-engine/langgraph/case-dossier/case-dossier-graph';

const SNAPSHOT_PATH = path.resolve(__dirname, '../../docs/cockpit/leads-workflow.md');
const UPDATE = process.argv.includes('--update');

function fail(message: string): never {
  console.error(`[case-dossier-graph-drift] ${message}`);
  process.exit(1);
}

async function main() {
  // 1. Compiled graph vs. canonical node list.
  const live = await getCaseDossierMermaidDiagram();

  const liveNodeNames = new Set<string>();
  // LangGraph's drawMermaid emits one node declaration per line. We look for
  // the raw node ids (not their labels) — each CASE_DOSSIER_NODES entry must
  // appear verbatim somewhere in the Mermaid source.
  for (const node of CASE_DOSSIER_NODES) {
    if (!live.includes(node)) {
      fail(
        `Node "${node}" is in CASE_DOSSIER_NODES but not in the compiled graph's Mermaid output. ` +
          'Did a worker delete it from buildCaseDossierGraph without updating the canonical list?'
      );
    }
    liveNodeNames.add(node);
  }

  // Loose parity check the other way: warn (not fail) on live nodes missing
  // from the canonical list, since LangGraph's internal utility nodes (__start__,
  // __end__) also show up in Mermaid but are not part of our list.
  // Nothing to assert strictly here.

  // 2. Snapshot parity.
  let committed = '';
  try {
    committed = await fs.readFile(SNAPSHOT_PATH, 'utf8');
  } catch (err) {
    if (!UPDATE) {
      fail(
        `Snapshot missing at ${SNAPSHOT_PATH}. Run: npx tsx scripts/evals/case-dossier-graph-drift.ts --update`
      );
    }
  }

  const header =
    '# Leads — case-dossier graph (auto-generated)\n\n' +
    'Snapshot of the Graph 4 Mermaid diagram as rendered by the LangGraph runtime.\n' +
    'Regenerate with: `npx tsx scripts/evals/case-dossier-graph-drift.ts --update`.\n\n' +
    '```mermaid\n';
  const footer = '\n```\n';
  const expected = header + live.trim() + footer;

  if (UPDATE) {
    await fs.mkdir(path.dirname(SNAPSHOT_PATH), { recursive: true });
    await fs.writeFile(SNAPSHOT_PATH, expected, 'utf8');
    console.log(`[case-dossier-graph-drift] Snapshot updated at ${SNAPSHOT_PATH}`);
    return;
  }

  if (committed.trim() !== expected.trim()) {
    fail(
      'docs/cockpit/leads-workflow.md is out of date relative to the compiled graph. ' +
        'Run: npx tsx scripts/evals/case-dossier-graph-drift.ts --update'
    );
  }

  console.log(
    `[case-dossier-graph-drift] OK · ${CASE_DOSSIER_NODES.length} nodes, snapshot matches compiled graph.`
  );
}

main().catch((err) => {
  console.error('[case-dossier-graph-drift] crashed:', err);
  process.exit(1);
});
