/**
 * Graph 2 Karpathy-Style Living Markdown Memory Service
 *
 * Loads bounded, version-controlled `.md` memory files from `data/agent-memory/graph2/`
 * into Graph 2 LangGraph nodes and formats Auto-Digest PR proposals for human approval.
 *
 * Governance invariants:
 * - `program.md` is strictly human-owned (read-only for agents).
 * - All learned updates to `.md` files are staged as lightweight Auto-Digest PRs,
 *   never direct-committed to `main`.
 */

import path from 'path';
import { SafeFs } from './safe-fs';

export type Graph2MemoryFileKey =
  | 'program'
  | 'editorialPlaybook'
  | 'legalLessons'
  | 'winningPatterns'
  | 'topicDecisions'
  | 'workflowPostmortems';

export interface Graph2MemorySnapshot {
  loadedAt: string;
  memoryDir: string;
  program: string;
  editorialPlaybook: string;
  legalLessons: string;
  winningPatterns: string;
  topicDecisions: string;
  workflowPostmortems: string;
  estimatedTokens: Record<Graph2MemoryFileKey, number>;
  budgetWarnings: string[];
}

export interface MemoryDigestEntry {
  targetFile: Exclude<Graph2MemoryFileKey, 'program'>;
  sectionHeading: string;
  bullets: string[];
  sourceRunId: string;
  evidenceSummary: string;
}

const FILE_MAP: Record<Graph2MemoryFileKey, { filename: string; maxTokens: number }> = {
  program: { filename: 'program.md', maxTokens: 800 },
  editorialPlaybook: { filename: 'editorial-playbook.md', maxTokens: 1500 },
  legalLessons: { filename: 'legal-and-compliance-lessons.md', maxTokens: 1200 },
  winningPatterns: { filename: 'winning-and-losing-patterns.md', maxTokens: 1200 },
  topicDecisions: { filename: 'topic-decisions-log.md', maxTokens: 1600 },
  workflowPostmortems: { filename: 'workflow-postmortems.md', maxTokens: 1600 },
};

function estimateTokens(text: string): number {
  if (!text) return 0;
  // Conservative English prose estimate (~4 chars per token)
  return Math.ceil(text.length / 4);
}

function truncateToTokenBudget(text: string, maxTokens: number): string {
  const maxChars = maxTokens * 4;
  if (text.length <= maxChars) return text;
  const sliced = text.slice(0, maxChars);
  const lastNewline = sliced.lastIndexOf('\n');
  const cut = lastNewline > maxChars * 0.75 ? sliced.slice(0, lastNewline) : sliced;
  return `${cut}\n\n<!-- Truncated to ${maxTokens}-token budget; schedule compaction -->`;
}

export class Graph2MemoryService {
  public static readonly DEFAULT_MEMORY_DIR = path.resolve('data/agent-memory/graph2');

  /**
   * Loads all 6 Karpathy-style `.md` memory files with deterministic token-budget enforcement.
   */
  public static loadMemory(memoryDir: string = this.DEFAULT_MEMORY_DIR): Graph2MemorySnapshot {
    const resolvedDir = path.resolve(memoryDir);
    const budgetWarnings: string[] = [];
    const contents = {} as Record<Graph2MemoryFileKey, string>;
    const estimatedTokens = {} as Record<Graph2MemoryFileKey, number>;

    (Object.keys(FILE_MAP) as Graph2MemoryFileKey[]).forEach((key) => {
      const spec = FILE_MAP[key];
      const fullPath = path.join(resolvedDir, spec.filename);
      const raw = SafeFs.readFileSyncSafe(fullPath, 'utf-8') || '';
      const rawTokens = estimateTokens(raw);

      if (!raw) {
        budgetWarnings.push(`Missing memory file: ${spec.filename}`);
      } else if (rawTokens > spec.maxTokens) {
        budgetWarnings.push(
          `${spec.filename} exceeds ${spec.maxTokens}-token budget (${rawTokens} tokens); truncated for prompt injection — compaction recommended.`
        );
      }

      contents[key] = raw ? truncateToTokenBudget(raw, spec.maxTokens) : '';
      estimatedTokens[key] = estimateTokens(contents[key]);
    });

    return {
      loadedAt: new Date().toISOString(),
      memoryDir: resolvedDir,
      program: contents.program,
      editorialPlaybook: contents.editorialPlaybook,
      legalLessons: contents.legalLessons,
      winningPatterns: contents.winningPatterns,
      topicDecisions: contents.topicDecisions,
      workflowPostmortems: contents.workflowPostmortems,
      estimatedTokens,
      budgetWarnings,
    };
  }

  /**
   * Formats a compact prompt context block tailored to a specific Graph 2 node role.
   */
  public static formatPromptContext(
    memory: Graph2MemorySnapshot,
    role: 'discovery' | 'researcher' | 'drafter' | 'critic'
  ): string {
    const sections: string[] = [];

    if (memory.program) {
      sections.push(`=== PROGRAM CHARTER (program.md) ===\n${memory.program}`);
    }

    if (role === 'discovery') {
      if (memory.winningPatterns) {
        sections.push(`=== EMPIRICAL PATTERNS (winning-and-losing-patterns.md) ===\n${memory.winningPatterns}`);
      }
      if (memory.topicDecisions) {
        sections.push(`=== RECENT TOPIC DECISIONS (topic-decisions-log.md) ===\n${memory.topicDecisions}`);
      }
    } else if (role === 'researcher') {
      if (memory.legalLessons) {
        sections.push(`=== LEGAL & COMPLIANCE LESSONS (legal-and-compliance-lessons.md) ===\n${memory.legalLessons}`);
      }
      if (memory.winningPatterns) {
        sections.push(`=== EMPIRICAL PATTERNS (winning-and-losing-patterns.md) ===\n${memory.winningPatterns}`);
      }
    } else if (role === 'drafter') {
      if (memory.editorialPlaybook) {
        sections.push(`=== EDITORIAL PLAYBOOK (editorial-playbook.md) ===\n${memory.editorialPlaybook}`);
      }
      if (memory.legalLessons) {
        sections.push(`=== LEGAL & COMPLIANCE LESSONS (legal-and-compliance-lessons.md) ===\n${memory.legalLessons}`);
      }
    } else if (role === 'critic') {
      if (memory.legalLessons) {
        sections.push(`=== LEGAL & COMPLIANCE LESSONS (legal-and-compliance-lessons.md) ===\n${memory.legalLessons}`);
      }
      if (memory.editorialPlaybook) {
        sections.push(`=== EDITORIAL PLAYBOOK (editorial-playbook.md) ===\n${memory.editorialPlaybook}`);
      }
    }

    return sections.join('\n\n');
  }

  /**
   * Formats a lightweight Markdown PR body for the Auto-Digest PR governance flow.
   * Never mutates `program.md`.
   */
  public static formatAutoDigestPrBody(entries: MemoryDigestEntry[]): string {
    if (entries.length === 0) {
      return 'No new Graph 2 memory updates proposed in this cycle.';
    }

    const lines: string[] = [
      '## Graph 2 Memory Auto-Digest (Human Approval Required)',
      '',
      'This lightweight PR proposes distilled updates to `data/agent-memory/graph2/*.md` based on verified workflow evidence.',
      '`program.md` is strictly human-owned and untouched.',
      '',
    ];

    for (const entry of entries) {
      const filename = FILE_MAP[entry.targetFile].filename;
      lines.push(`### \`${filename}\` — ${entry.sectionHeading}`);
      lines.push(`- **Source Run**: \`${entry.sourceRunId}\``);
      lines.push(`- **Evidence**: ${entry.evidenceSummary}`);
      for (const bullet of entry.bullets) {
        lines.push(`  - ${bullet}`);
      }
      lines.push('');
    }

    lines.push('---');
    lines.push('**Reviewer Action**: Merge to promote these lessons into future Graph 2 runs, edit directly if wording needs tightening, or close to discard.');
    return lines.join('\n');
  }

  /**
   * Appends distilled Auto-Digest entries to the corresponding `.md` files in
   * `data/agent-memory/graph2/` (intended ONLY for a feature branch opened as
   * an Auto-Digest PR — NEVER direct-committed to `main`, NEVER touches `program.md`).
   */
  public static applyMemoryDigestEntries(
    entries: MemoryDigestEntry[],
    memoryDir: string = this.DEFAULT_MEMORY_DIR
  ): { filesModified: string[]; prBodyMarkdown: string } {
    const resolvedDir = path.resolve(memoryDir);
    const modifiedSet = new Set<string>();
    const dateStamp = new Date().toISOString().slice(0, 10);

    for (const entry of entries) {
      // Hard governance invariant: `program.md` is strictly human-owned
      if ((entry.targetFile as string) === 'program') continue;
      const spec = FILE_MAP[entry.targetFile];
      if (!spec) continue;

      const fullPath = path.join(resolvedDir, spec.filename);
      const existing = SafeFs.readFileSyncSafe(fullPath, 'utf-8') || `# ${spec.filename}\n`;
      const block = [
        '',
        `## ${dateStamp} · ${entry.sectionHeading}`,
        `- _Source Run_: \`${entry.sourceRunId}\``,
        `- _Evidence_: ${entry.evidenceSummary}`,
        ...entry.bullets.map((b) => `- ${b}`),
        '',
      ].join('\n');

      SafeFs.writeFileSyncSafe(fullPath, `${existing.trimEnd()}\n${block}`, 'utf-8');
      modifiedSet.add(`data/agent-memory/graph2/${spec.filename}`);
    }

    return {
      filesModified: Array.from(modifiedSet),
      prBodyMarkdown: this.formatAutoDigestPrBody(entries),
    };
  }
}
