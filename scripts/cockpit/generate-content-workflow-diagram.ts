/**
 * Content segment workflow diagram generator.
 *
 * Compiles the research-publisher parent graph (with the topic-publisher
 * subgraph fanned out via Send) and writes the Mermaid representation to
 * docs/cockpit/content-workflow.md.
 *
 * Run with: `npx tsx scripts/cockpit/generate-content-workflow-diagram.ts`
 * or `--check` for the drift test used in CI.
 */

import fs from 'fs';
import path from 'path';
import { getGraph2MermaidDiagram } from '@/lib/agentic-engine/langgraph/research-publisher';

const OUTPUT_PATH = path.resolve('docs/cockpit/content-workflow.md');
const HEADING = '# Content segment workflow (research-publisher graph)';

function wrap(mermaid: string): string {
  const generatedAt = new Date().toISOString().slice(0, 10);
  return [
    HEADING,
    '',
    `_Auto-generated from \`buildResearchPublisherGraph().getGraphAsync().drawMermaid()\` on ${generatedAt}._`,
    `_Regenerate with \`npx tsx scripts/cockpit/generate-content-workflow-diagram.ts\`._`,
    '',
    '```mermaid',
    mermaid.trimEnd(),
    '```',
    '',
  ].join('\n');
}

function stripTimestampLine(contents: string): string {
  return contents.replace(/_Auto-generated .*?\._\n/g, '').replace(/^\s+|\s+$/g, '');
}

async function main() {
  const mermaid = await getGraph2MermaidDiagram();
  const next = wrap(mermaid);

  if (process.argv.includes('--check')) {
    if (!fs.existsSync(OUTPUT_PATH)) {
      console.error(`[content-workflow] ${OUTPUT_PATH} is missing. Run without --check to generate.`);
      process.exit(1);
    }
    const committed = fs.readFileSync(OUTPUT_PATH, 'utf-8');
    if (stripTimestampLine(committed) !== stripTimestampLine(next)) {
      console.error(
        '[content-workflow] Drift detected. Regenerate with: npx tsx scripts/cockpit/generate-content-workflow-diagram.ts',
      );
      process.exit(1);
    }
    console.log('[content-workflow] OK (no drift).');
    return;
  }

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, next, 'utf-8');
  console.log(`[content-workflow] Wrote ${path.relative(process.cwd(), OUTPUT_PATH)}`);
}

main().catch((err) => {
  console.error('[content-workflow] generator failed:', err);
  process.exit(1);
});
