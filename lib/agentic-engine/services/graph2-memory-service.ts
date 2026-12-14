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
import type { SeoTopicQueueRecord } from '../types';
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
  /** Auto-learned Loop 1 compliance/critic failure traps fetched from Supabase seo_topic_queue (read-only guidance, never overrides program.md) */
  recentComplianceFailures?: string;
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

export type Graph2MemoryInjectionMode = 'filtered' | 'minimal' | 'full';

export interface Graph2MemoryFileDetail {
  key: Graph2MemoryFileKey;
  filename: string;
  title: string;
  governance: 'HUMAN_ONLY' | 'AUTO_DIGEST_PR';
  injectionPolicy: 'ACTIVE_FILTERED' | 'ARCHIVE_ONLY';
  tokens: number;
  maxTokens: number;
  utilizationPct: number;
  lastModifiedAt: string | null;
  content: string;
}

const FILE_MAP: Record<
  Graph2MemoryFileKey,
  {
    filename: string;
    title: string;
    maxTokens: number;
    governance: 'HUMAN_ONLY' | 'AUTO_DIGEST_PR';
    injectionPolicy: 'ACTIVE_FILTERED' | 'ARCHIVE_ONLY';
  }
> = {
  program: {
    filename: 'program.md',
    title: 'Editorial Constitution',
    maxTokens: 800,
    governance: 'HUMAN_ONLY',
    injectionPolicy: 'ACTIVE_FILTERED',
  },
  editorialPlaybook: {
    filename: 'editorial-playbook.md',
    title: 'Editorial Playbook',
    maxTokens: 1500,
    governance: 'AUTO_DIGEST_PR',
    injectionPolicy: 'ACTIVE_FILTERED',
  },
  legalLessons: {
    filename: 'legal-and-compliance-lessons.md',
    title: 'Legal & Compliance Lessons',
    maxTokens: 1200,
    governance: 'AUTO_DIGEST_PR',
    injectionPolicy: 'ACTIVE_FILTERED',
  },
  winningPatterns: {
    filename: 'winning-and-losing-patterns.md',
    title: 'Winning & Losing Patterns',
    maxTokens: 1200,
    governance: 'AUTO_DIGEST_PR',
    injectionPolicy: 'ACTIVE_FILTERED',
  },
  topicDecisions: {
    filename: 'topic-decisions-log.md',
    title: 'Topic Decisions Log',
    maxTokens: 1600,
    governance: 'AUTO_DIGEST_PR',
    injectionPolicy: 'ARCHIVE_ONLY',
  },
  workflowPostmortems: {
    filename: 'workflow-postmortems.md',
    title: 'Workflow Postmortems',
    maxTokens: 1600,
    governance: 'AUTO_DIGEST_PR',
    injectionPolicy: 'ARCHIVE_ONLY',
  },
};

function extractRelevantBullets(markdown: string, keywords: string[], maxTokens: number): string {
  if (!markdown.trim()) return '';
  const lines = markdown.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const bullets = lines.filter((l) => l.startsWith('- ') || l.startsWith('* ') || /^\d+\./.test(l));
  const pool = bullets.length > 0 ? bullets : lines.filter((l) => !l.startsWith('#'));

  const cleanKeywords = keywords
    .map((k) => k.toLowerCase().trim())
    .filter((k) => k.length >= 3);

  const scored = pool.map((line, idx) => {
    const lower = line.toLowerCase();
    const hits = cleanKeywords.reduce((acc, kw) => (lower.includes(kw) ? acc + 1 : acc), 0);
    return { line, hits, idx };
  });

  scored.sort((a, b) => (b.hits !== a.hits ? b.hits - a.hits : a.idx - b.idx));

  const selected: string[] = [];
  let runningTokens = 0;
  for (const item of scored) {
    const t = estimateTokens(item.line);
    if (runningTokens + t > maxTokens && selected.length > 0) break;
    selected.push(item.line);
    runningTokens += t;
    if (selected.length >= 5) break;
  }

  return selected.join('\n');
}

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
      recentComplianceFailures: '',
      estimatedTokens,
      budgetWarnings,
    };
  }

  /**
   * Builds bounded, deduplicated markdown bullets from recent `FAILED_COMPLIANCE`
   * rows in `seo_topic_queue` so Loop 1 failures automatically inform future drafts
   * across ephemeral GitHub Actions runners without manual `.md` editing.
   */
  public static buildComplianceFailureBullets(
    queueRecords: SeoTopicQueueRecord[],
    maxLessons = 8
  ): string {
    if (!Array.isArray(queueRecords) || queueRecords.length === 0) return '';

    const failed = queueRecords
      .filter(
        (r) =>
          r.status === 'FAILED_COMPLIANCE' &&
          typeof r.decision_reason === 'string' &&
          r.decision_reason.trim().length >= 16
      )
      .sort((a, b) => {
        const aMs = new Date(a.updated_at || a.created_at || 0).getTime();
        const bMs = new Date(b.updated_at || b.created_at || 0).getTime();
        return bMs - aMs;
      });

    const seen = new Set<string>();
    const bullets: string[] = [];

    for (const row of failed) {
      const cleaned = (row.decision_reason || '')
        .replace(/[\r\n]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 220);
      const normKey = cleaned.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (!normKey || seen.has(normKey)) continue;
      seen.add(normKey);
      bullets.push(`- [Compliance Trap · ${row.slug}]: ${cleaned}`);
      if (bullets.length >= maxLessons) break;
    }

    return bullets.join('\n');
  }

  /**
   * Formats a compact prompt context block tailored to a specific Graph 2 node role.
   * Defaults to `'filtered'` mode (<= 400 tokens) to avoid burning credits on redundant prose.
   */
  public static formatPromptContext(
    memory: Graph2MemorySnapshot,
    role: 'discovery' | 'researcher' | 'drafter' | 'critic',
    options?: {
      mode?: Graph2MemoryInjectionMode;
      topicKeywords?: string[];
    }
  ): string {
    const mode: Graph2MemoryInjectionMode = options?.mode ?? 'filtered';
    const keywords = options?.topicKeywords ?? [];
    const sections: string[] = [];

    if (mode === 'minimal') {
      if (memory.program) {
        sections.push(`=== CORE CHARTER (program.md) ===\n${truncateToTokenBudget(memory.program, 150)}`);
      }
      return sections.join('\n\n');
    }

    if (mode === 'filtered') {
      if (memory.program) {
        const charter = extractRelevantBullets(memory.program, keywords, 140);
        if (charter) sections.push(`=== CORE CHARTER (program.md) ===\n${charter}`);
      }

      if ((role === 'discovery' || role === 'researcher' || role === 'drafter') && memory.winningPatterns) {
        const patterns = extractRelevantBullets(memory.winningPatterns, keywords, 120);
        if (patterns) sections.push(`=== EMPIRICAL PATTERNS (winning-and-losing-patterns.md) ===\n${patterns}`);
      }

      if ((role === 'researcher' || role === 'drafter' || role === 'critic') && memory.legalLessons) {
        const legal = extractRelevantBullets(memory.legalLessons, keywords, 120);
        if (legal) sections.push(`=== LEGAL LESSONS (filtered) ===\n${legal}`);
      }

      if ((role === 'drafter' || role === 'critic') && memory.editorialPlaybook) {
        const playbook = extractRelevantBullets(memory.editorialPlaybook, keywords, 120);
        if (playbook) sections.push(`=== EDITORIAL PLAYBOOK (filtered) ===\n${playbook}`);
      }

      if (
        (role === 'researcher' || role === 'drafter' || role === 'critic') &&
        memory.recentComplianceFailures
      ) {
        const traps = extractRelevantBullets(memory.recentComplianceFailures, keywords, 120);
        if (traps) {
          sections.push(
            `=== RECENT COMPLIANCE & CRITIC TRAPS (AUTO-LEARNED — DO NOT OVERRIDE program.md) ===\n${traps}`
          );
        }
      }

      return truncateToTokenBudget(sections.join('\n\n'), 600);
    }

    // Full mode (explicitly requested only)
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

    if (
      (role === 'researcher' || role === 'drafter' || role === 'critic') &&
      memory.recentComplianceFailures
    ) {
      sections.push(
        `=== RECENT COMPLIANCE & CRITIC TRAPS (AUTO-LEARNED — DO NOT OVERRIDE program.md) ===\n${truncateToTokenBudget(memory.recentComplianceFailures, 200)}`
      );
    }

    return sections.join('\n\n');
  }

  /**
   * Returns full readable details of all 6 Karpathy memory files for `/cockpit/memory/`.
   */
  public static readMemoryFileDetails(
    memoryDir: string = this.DEFAULT_MEMORY_DIR
  ): {
    memoryDir: string;
    latestModifiedAt: string | null;
    totalTokens: number;
    activePromptMaxTokens: number;
    files: Graph2MemoryFileDetail[];
  } {
    const resolvedDir = path.resolve(memoryDir);
    const fsModule = require('fs') as typeof import('fs');
    let latestMs = 0;

    const files: Graph2MemoryFileDetail[] = (Object.keys(FILE_MAP) as Graph2MemoryFileKey[]).map((key) => {
      const spec = FILE_MAP[key];
      const fullPath = path.join(resolvedDir, spec.filename);
      const raw = SafeFs.readFileSyncSafe(fullPath, 'utf-8') || '';
      const tokens = estimateTokens(raw);
      let lastModifiedAt: string | null = null;
      try {
        const stat = fsModule.statSync(fullPath);
        lastModifiedAt = stat.mtime.toISOString();
        if (stat.mtimeMs > latestMs) latestMs = stat.mtimeMs;
      } catch {
        lastModifiedAt = null;
      }
      return {
        key,
        filename: spec.filename,
        title: spec.title,
        governance: spec.governance,
        injectionPolicy: spec.injectionPolicy,
        tokens,
        maxTokens: spec.maxTokens,
        utilizationPct: Math.min(100, Math.round((tokens / spec.maxTokens) * 100)),
        lastModifiedAt,
        content: raw,
      };
    });

    return {
      memoryDir: resolvedDir,
      latestModifiedAt: latestMs > 0 ? new Date(latestMs).toISOString() : null,
      totalTokens: files.reduce((acc, f) => acc + f.tokens, 0),
      activePromptMaxTokens: 500,
      files,
    };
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
   * Deterministically compacts a Karpathy `.md` memory file to stay within `maxTokens`:
   * - Preserves preamble (`# Title` + governance header) and static baseline sections.
   * - Deduplicates repeated `## ` headings (keeping the newest occurrence) and duplicate bullets.
   * - Orders dated Auto-Digest entries (`## YYYY-MM-DD · ...`) NEWEST-FIRST so fresh lessons
   *   are never silently chopped off by top-down truncation.
   * - Drops oldest dated sections when total tokens exceed `maxTokens`.
   */
  public static compactMarkdownToBudget(
    markdown: string,
    maxTokens: number
  ): {
    content: string;
    sectionsKept: number;
    sectionsDropped: number;
    duplicatesRemoved: number;
  } {
    const cleanInput = markdown
      .replace(/\n*<!--\s*(?:Truncated to|Compacted:)[\s\S]*?-->\s*/g, '\n')
      .trim();
    if (!cleanInput) {
      return { content: '', sectionsKept: 0, sectionsDropped: 0, duplicatesRemoved: 0 };
    }

    const lines = cleanInput.split(/\r?\n/);
    const preambleLines: string[] = [];
    const rawSections: Array<{ heading: string; bodyLines: string[]; originalIndex: number }> = [];

    let current: { heading: string; bodyLines: string[]; originalIndex: number } | null = null;
    for (const line of lines) {
      if (line.startsWith('## ')) {
        if (current) rawSections.push(current);
        current = { heading: line.trim(), bodyLines: [], originalIndex: rawSections.length };
      } else if (current) {
        current.bodyLines.push(line);
      } else {
        preambleLines.push(line);
      }
    }
    if (current) rawSections.push(current);

    const preamble = preambleLines.join('\n').trim();
    const datedRe = /^##\s+(\d{4}-\d{2}-\d{2})\s*[·-]\s*(.+)$/;

    // Deduplicate sections by normalised heading (keep latest occurrence) & dedupe bullets inside each section
    const dedupedMap = new Map<string, { heading: string; bodyLines: string[]; isDated: boolean; dateStamp: string; order: number }>();
    let duplicatesRemoved = 0;

    rawSections.forEach((sec, idx) => {
      const datedMatch = sec.heading.match(datedRe);
      const isDated = Boolean(datedMatch);
      const dateStamp = datedMatch ? datedMatch[1] : '';
      const normKey = (datedMatch ? datedMatch[2] : sec.heading.replace(/^##\s+/, ''))
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();

      const seenBullets = new Set<string>();
      const cleanedBody: string[] = [];
      for (const bLine of sec.bodyLines) {
        const trimmed = bLine.trim();
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          const bKey = trimmed.toLowerCase().replace(/\s+/g, ' ');
          if (seenBullets.has(bKey)) {
            duplicatesRemoved++;
            continue;
          }
          seenBullets.add(bKey);
        }
        cleanedBody.push(bLine);
      }

      if (dedupedMap.has(normKey)) {
        duplicatesRemoved++;
        // Delete and re-insert so newest occurrence wins
        dedupedMap.delete(normKey);
      }
      dedupedMap.set(normKey, {
        heading: sec.heading,
        bodyLines: cleanedBody,
        isDated,
        dateStamp,
        order: idx,
      });
    });

    const allSections = Array.from(dedupedMap.values());
    const staticSections = allSections.filter((s) => !s.isDated);
    const datedSections = allSections
      .filter((s) => s.isDated)
      .sort((a, b) => {
        if (b.dateStamp !== a.dateStamp) return b.dateStamp.localeCompare(a.dateStamp);
        return b.order - a.order;
      });

    const formatSec = (s: { heading: string; bodyLines: string[] }) =>
      `${s.heading}\n${s.bodyLines.join('\n').trim()}`.trim();

    const staticBlockParts = [
      ...(preamble ? [preamble] : []),
      ...staticSections.map(formatSec),
    ];
    let runningText = staticBlockParts.join('\n\n').trim();
    const keptDated: string[] = [];
    let sectionsDropped = 0;

    // Keep newest dated sections first while staying within maxTokens
    const reserveFooterTokens = 18;
    const effectiveLimit = Math.max(200, maxTokens - reserveFooterTokens);

    for (const sec of datedSections) {
      const formatted = formatSec(sec);
      const candidate = runningText ? `${runningText}\n\n${formatted}` : formatted;
      if (estimateTokens(candidate) <= effectiveLimit || keptDated.length === 0) {
        runningText = candidate;
        keptDated.push(formatted);
      } else {
        sectionsDropped++;
      }
    }

    const finalParts: string[] = [];
    if (preamble) finalParts.push(preamble);
    // Place newest dated lessons immediately after preamble so top-down readers see fresh evidence first
    finalParts.push(...keptDated);
    finalParts.push(...staticSections.map(formatSec));

    let finalContent = finalParts.filter(Boolean).join('\n\n').trim();
    if (sectionsDropped > 0) {
      finalContent += `\n\n<!-- Compacted: dropped ${sectionsDropped} oldest section(s) to stay within ${maxTokens}-token budget -->`;
    }

    return {
      content: `${finalContent}\n`,
      sectionsKept: keptDated.length + staticSections.length,
      sectionsDropped,
      duplicatesRemoved,
    };
  }

  /**
   * Appends distilled Auto-Digest entries to the corresponding `.md` files in
   * `data/agent-memory/graph2/` and automatically compacts each modified file
   * within its token budget (newest lessons kept first, duplicates merged).
   * Intended ONLY for a feature branch opened as an Auto-Digest PR — NEVER
   * direct-committed to `main`, NEVER touches `program.md`.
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

      const combined = `${existing.trimEnd()}\n${block}`;
      const compacted = this.compactMarkdownToBudget(combined, spec.maxTokens);
      SafeFs.writeFileSyncSafe(fullPath, compacted.content, 'utf-8');
      modifiedSet.add(`data/agent-memory/graph2/${spec.filename}`);
    }

    return {
      filesModified: Array.from(modifiedSet),
      prBodyMarkdown: this.formatAutoDigestPrBody(entries),
    };
  }
}
