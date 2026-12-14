/**
 * Durable Supabase Checkpointer for LangGraph (`@langchain/langgraph` v1.8+)
 *
 * Implements `BaseCheckpointSaver` over Supabase PostgREST (`@supabase/supabase-js`)
 * instead of raw TCP `pg` pools so it runs cleanly on Vercel serverless functions,
 * GitHub Actions, and local dev with zero new npm dependencies or extra env vars.
 *
 * Spec compliance:
 * - Uses `this.serde.dumpsTyped` / `this.serde.loadsTyped` (preserves `Uint8Array`,
 *   `Send`, `Interrupt`, and `Command` payloads cleanly).
 * - Preserves `checkpoint_ns` so parent graphs and `Send`-fanned subgraphs never collide.
 * - Persists `task_path` and returns `pendingWrites` sorted by `(task_path, task_id, idx)`
 *   using code-point string ordering (matching LangGraph's `compareWritesSortKeys`).
 * - Supports an injectable `CheckpointStorageAdapter` so deterministic trajectory evals
 *   test the *real* `SupabaseCheckpointSaver` class with zero network calls.
 *
 * GDPR Boundary:
 * - Use ONLY for internal SEO/content workflows (Graph 1 & Graph 2).
 * - NEVER attach to Graph 4 (Case Dossier), which handles live employee PII / Art. 9 data.
 */

import {
  BaseCheckpointSaver,
  MemorySaver,
  type Checkpoint,
  type CheckpointMetadata,
  type CheckpointTuple,
} from '@langchain/langgraph';
import type { RunnableConfig } from '@langchain/core/runnables';
import { supabase } from '../../../supabase';

const WRITES_IDX_MAP: Record<string, number> = {
  __error__: -1,
  __scheduled__: -2,
  __interrupt__: -3,
  __resume__: -4,
};

export interface StoredCheckpointRow {
  thread_id: string;
  checkpoint_ns: string;
  checkpoint_id: string;
  parent_checkpoint_id: string | null;
  type: string;
  checkpoint_base64: string;
  metadata_type: string;
  metadata_base64: string;
  created_at?: string;
}

export interface StoredWriteRow {
  thread_id: string;
  checkpoint_ns: string;
  checkpoint_id: string;
  task_id: string;
  idx: number;
  channel: string;
  type: string;
  value_base64: string;
  task_path: string;
  created_at?: string;
}

export interface CheckpointStorageAdapter {
  getCheckpoint(
    threadId: string,
    checkpointNs: string,
    checkpointId?: string
  ): Promise<StoredCheckpointRow | null>;
  listCheckpoints(options: {
    threadId?: string;
    checkpointNs?: string;
    beforeCheckpointId?: string;
    limit?: number;
  }): Promise<StoredCheckpointRow[]>;
  upsertCheckpoint(row: StoredCheckpointRow): Promise<void>;
  getWrites(
    threadId: string,
    checkpointNs: string,
    checkpointId: string
  ): Promise<StoredWriteRow[]>;
  upsertWrites(rows: StoredWriteRow[], overwriteExisting: boolean): Promise<void>;
  deleteThread(threadId: string): Promise<void>;
  pruneOlderThan?(cutoffIso: string): Promise<number>;
}

/**
 * Code-point string comparison matching LangGraph's `compareWritesSortKeys`
 * (Python `str` order rather than locale-dependent UTF-16 `localeCompare`).
 */
function compareCodePoints(a: string, b: string): number {
  const iterA = a[Symbol.iterator]();
  const iterB = b[Symbol.iterator]();
  while (true) {
    const nextA = iterA.next();
    const nextB = iterB.next();
    if (nextA.done && nextB.done) return 0;
    if (nextA.done) return -1;
    if (nextB.done) return 1;
    const cpA = nextA.value.codePointAt(0) ?? 0;
    const cpB = nextB.value.codePointAt(0) ?? 0;
    if (cpA !== cpB) return cpA - cpB;
  }
}

export function sortStoredWriteRows(rows: StoredWriteRow[]): StoredWriteRow[] {
  return [...rows].sort((a, b) => {
    const pathCmp = compareCodePoints(a.task_path || '', b.task_path || '');
    if (pathCmp !== 0) return pathCmp;
    const taskCmp = compareCodePoints(a.task_id || '', b.task_id || '');
    if (taskCmp !== 0) return taskCmp;
    return a.idx - b.idx;
  });
}

function bytesToBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64');
}

function base64ToBytes(b64: string): Uint8Array {
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

/**
 * Production storage adapter backed by Supabase (`langgraph_checkpoints` &
 * `langgraph_checkpoint_writes` via `service_role`).
 */
export class SupabasePostgrestCheckpointAdapter implements CheckpointStorageAdapter {
  async getCheckpoint(
    threadId: string,
    checkpointNs: string,
    checkpointId?: string
  ): Promise<StoredCheckpointRow | null> {
    let query = supabase
      .from('langgraph_checkpoints')
      .select('*')
      .eq('thread_id', threadId)
      .eq('checkpoint_ns', checkpointNs);

    if (checkpointId) {
      query = query.eq('checkpoint_id', checkpointId);
    } else {
      query = query.order('checkpoint_id', { ascending: false }).limit(1);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`SupabaseCheckpointSaver.getCheckpoint failed: ${error.message}`);
    }
    return (data?.[0] as StoredCheckpointRow | undefined) ?? null;
  }

  async listCheckpoints(options: {
    threadId?: string;
    checkpointNs?: string;
    beforeCheckpointId?: string;
    limit?: number;
  }): Promise<StoredCheckpointRow[]> {
    let query = supabase
      .from('langgraph_checkpoints')
      .select('*')
      .order('checkpoint_id', { ascending: false });

    if (options.threadId !== undefined) {
      query = query.eq('thread_id', options.threadId);
    }
    if (options.checkpointNs !== undefined) {
      query = query.eq('checkpoint_ns', options.checkpointNs);
    }
    if (options.beforeCheckpointId) {
      query = query.lt('checkpoint_id', options.beforeCheckpointId);
    }
    if (options.limit && options.limit > 0) {
      query = query.limit(options.limit);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`SupabaseCheckpointSaver.listCheckpoints failed: ${error.message}`);
    }
    return (data ?? []) as StoredCheckpointRow[];
  }

  async upsertCheckpoint(row: StoredCheckpointRow): Promise<void> {
    const { error } = await supabase
      .from('langgraph_checkpoints')
      .upsert(row, { onConflict: 'thread_id,checkpoint_ns,checkpoint_id' });
    if (error) {
      throw new Error(`SupabaseCheckpointSaver.upsertCheckpoint failed: ${error.message}`);
    }
  }

  async getWrites(
    threadId: string,
    checkpointNs: string,
    checkpointId: string
  ): Promise<StoredWriteRow[]> {
    const { data, error } = await supabase
      .from('langgraph_checkpoint_writes')
      .select('*')
      .eq('thread_id', threadId)
      .eq('checkpoint_ns', checkpointNs)
      .eq('checkpoint_id', checkpointId);

    if (error) {
      throw new Error(`SupabaseCheckpointSaver.getWrites failed: ${error.message}`);
    }
    return (data ?? []) as StoredWriteRow[];
  }

  async upsertWrites(rows: StoredWriteRow[], overwriteExisting: boolean): Promise<void> {
    if (rows.length === 0) return;
    const { error } = await supabase
      .from('langgraph_checkpoint_writes')
      .upsert(rows, {
        onConflict: 'thread_id,checkpoint_ns,checkpoint_id,task_id,idx',
        ignoreDuplicates: !overwriteExisting,
      });
    if (error) {
      throw new Error(`SupabaseCheckpointSaver.upsertWrites failed: ${error.message}`);
    }
  }

  async deleteThread(threadId: string): Promise<void> {
    const writesRes = await supabase
      .from('langgraph_checkpoint_writes')
      .delete()
      .eq('thread_id', threadId);
    if (writesRes.error) {
      throw new Error(`SupabaseCheckpointSaver.deleteThread (writes) failed: ${writesRes.error.message}`);
    }
    const cpRes = await supabase
      .from('langgraph_checkpoints')
      .delete()
      .eq('thread_id', threadId);
    if (cpRes.error) {
      throw new Error(`SupabaseCheckpointSaver.deleteThread (checkpoints) failed: ${cpRes.error.message}`);
    }
  }

  async pruneOlderThan(cutoffIso: string): Promise<number> {
    const { data: deletedCheckpoints, error } = await supabase
      .from('langgraph_checkpoints')
      .delete()
      .lt('created_at', cutoffIso)
      .select('checkpoint_id');
    if (error) {
      throw new Error(`SupabaseCheckpointSaver.pruneOlderThan failed: ${error.message}`);
    }
    await supabase
      .from('langgraph_checkpoint_writes')
      .delete()
      .lt('created_at', cutoffIso);
    return deletedCheckpoints?.length ?? 0;
  }
}

/**
 * Deterministic in-memory adapter matching the exact table schema & semantics of
 * `SupabasePostgrestCheckpointAdapter`. Used by trajectory evals to verify real
 * `SupabaseCheckpointSaver` serialization, `checkpoint_ns`, `task_path` sorting,
 * and cold-restart `interrupt()` / `Command({ resume })` without network calls.
 */
export class InMemoryCheckpointTableAdapter implements CheckpointStorageAdapter {
  public checkpoints = new Map<string, StoredCheckpointRow>();
  public writes = new Map<string, StoredWriteRow>();

  private cpKey(threadId: string, checkpointNs: string, checkpointId: string): string {
    return `${threadId}::${checkpointNs}::${checkpointId}`;
  }

  private writeKey(
    threadId: string,
    checkpointNs: string,
    checkpointId: string,
    taskId: string,
    idx: number
  ): string {
    return `${threadId}::${checkpointNs}::${checkpointId}::${taskId}::${idx}`;
  }

  async getCheckpoint(
    threadId: string,
    checkpointNs: string,
    checkpointId?: string
  ): Promise<StoredCheckpointRow | null> {
    if (checkpointId) {
      return this.checkpoints.get(this.cpKey(threadId, checkpointNs, checkpointId)) ?? null;
    }
    const matches = Array.from(this.checkpoints.values())
      .filter((r) => r.thread_id === threadId && r.checkpoint_ns === checkpointNs)
      .sort((a, b) => compareCodePoints(b.checkpoint_id, a.checkpoint_id));
    return matches[0] ?? null;
  }

  async listCheckpoints(options: {
    threadId?: string;
    checkpointNs?: string;
    beforeCheckpointId?: string;
    limit?: number;
  }): Promise<StoredCheckpointRow[]> {
    let matches = Array.from(this.checkpoints.values()).filter((r) => {
      if (options.threadId !== undefined && r.thread_id !== options.threadId) return false;
      if (options.checkpointNs !== undefined && r.checkpoint_ns !== options.checkpointNs) return false;
      if (options.beforeCheckpointId && compareCodePoints(r.checkpoint_id, options.beforeCheckpointId) >= 0) {
        return false;
      }
      return true;
    });
    matches = matches.sort((a, b) => compareCodePoints(b.checkpoint_id, a.checkpoint_id));
    if (options.limit && options.limit > 0) {
      matches = matches.slice(0, options.limit);
    }
    return matches;
  }

  async upsertCheckpoint(row: StoredCheckpointRow): Promise<void> {
    this.checkpoints.set(
      this.cpKey(row.thread_id, row.checkpoint_ns, row.checkpoint_id),
      { ...row, created_at: row.created_at || new Date().toISOString() }
    );
  }

  async getWrites(
    threadId: string,
    checkpointNs: string,
    checkpointId: string
  ): Promise<StoredWriteRow[]> {
    return Array.from(this.writes.values()).filter(
      (w) =>
        w.thread_id === threadId &&
        w.checkpoint_ns === checkpointNs &&
        w.checkpoint_id === checkpointId
    );
  }

  async upsertWrites(rows: StoredWriteRow[], overwriteExisting: boolean): Promise<void> {
    for (const row of rows) {
      const key = this.writeKey(
        row.thread_id,
        row.checkpoint_ns,
        row.checkpoint_id,
        row.task_id,
        row.idx
      );
      if (!overwriteExisting && this.writes.has(key)) continue;
      this.writes.set(key, { ...row, created_at: row.created_at || new Date().toISOString() });
    }
  }

  async deleteThread(threadId: string): Promise<void> {
    for (const [k, v] of this.checkpoints.entries()) {
      if (v.thread_id === threadId) this.checkpoints.delete(k);
    }
    for (const [k, v] of this.writes.entries()) {
      if (v.thread_id === threadId) this.writes.delete(k);
    }
  }
}

export class SupabaseCheckpointSaver extends BaseCheckpointSaver {
  private readonly adapter: CheckpointStorageAdapter;

  constructor(adapter?: CheckpointStorageAdapter) {
    super();
    this.adapter = adapter ?? new SupabasePostgrestCheckpointAdapter();
  }

  private async rowToTuple(row: StoredCheckpointRow): Promise<CheckpointTuple> {
    const checkpoint = (await this.serde.loadsTyped(
      row.type,
      base64ToBytes(row.checkpoint_base64)
    )) as Checkpoint;

    const metadata = (await this.serde.loadsTyped(
      row.metadata_type,
      base64ToBytes(row.metadata_base64)
    )) as CheckpointMetadata;

    const rawWrites = await this.adapter.getWrites(
      row.thread_id,
      row.checkpoint_ns,
      row.checkpoint_id
    );
    const orderedWrites = sortStoredWriteRows(rawWrites);
    const pendingWrites: [string, string, unknown][] = [];

    for (const w of orderedWrites) {
      const value = await this.serde.loadsTyped(w.type, base64ToBytes(w.value_base64));
      pendingWrites.push([w.task_id, w.channel, value]);
    }

    const tuple: CheckpointTuple = {
      config: {
        configurable: {
          thread_id: row.thread_id,
          checkpoint_ns: row.checkpoint_ns,
          checkpoint_id: row.checkpoint_id,
        },
      },
      checkpoint,
      metadata,
      pendingWrites,
    };

    if (row.parent_checkpoint_id) {
      tuple.parentConfig = {
        configurable: {
          thread_id: row.thread_id,
          checkpoint_ns: row.checkpoint_ns,
          checkpoint_id: row.parent_checkpoint_id,
        },
      };
    }

    return tuple;
  }

  async getTuple(config: RunnableConfig): Promise<CheckpointTuple | undefined> {
    const threadId = config.configurable?.thread_id as string | undefined;
    if (!threadId) return undefined;
    const checkpointNs = (config.configurable?.checkpoint_ns as string | undefined) ?? '';
    const checkpointId = config.configurable?.checkpoint_id as string | undefined;

    const row = await this.adapter.getCheckpoint(threadId, checkpointNs, checkpointId);
    if (!row) return undefined;
    return this.rowToTuple(row);
  }

  async *list(
    config: RunnableConfig,
    options?: { limit?: number; before?: RunnableConfig; filter?: Record<string, unknown> }
  ): AsyncGenerator<CheckpointTuple> {
    const threadId = config.configurable?.thread_id as string | undefined;
    const checkpointNs = config.configurable?.checkpoint_ns as string | undefined;
    const beforeCheckpointId = options?.before?.configurable?.checkpoint_id as string | undefined;

    const rows = await this.adapter.listCheckpoints({
      threadId,
      checkpointNs,
      beforeCheckpointId,
      limit: options?.filter ? undefined : options?.limit,
    });

    let yielded = 0;
    for (const row of rows) {
      const tuple = await this.rowToTuple(row);
      if (options?.filter) {
        const meta = (tuple.metadata ?? {}) as Record<string, unknown>;
        const matches = Object.entries(options.filter).every(([k, v]) => meta[k] === v);
        if (!matches) continue;
      }
      yield tuple;
      yielded += 1;
      if (options?.limit && yielded >= options.limit) break;
    }
  }

  async put(
    config: RunnableConfig,
    checkpoint: Checkpoint,
    metadata: CheckpointMetadata
  ): Promise<RunnableConfig> {
    const threadId = config.configurable?.thread_id as string | undefined;
    if (!threadId) {
      throw new Error('SupabaseCheckpointSaver.put requires configurable.thread_id');
    }
    const checkpointNs = (config.configurable?.checkpoint_ns as string | undefined) ?? '';
    const parentCheckpointId = (config.configurable?.checkpoint_id as string | undefined) ?? null;

    const [cpType, cpBytes] = await this.serde.dumpsTyped(checkpoint);
    const [metaType, metaBytes] = await this.serde.dumpsTyped(metadata);

    await this.adapter.upsertCheckpoint({
      thread_id: threadId,
      checkpoint_ns: checkpointNs,
      checkpoint_id: checkpoint.id,
      parent_checkpoint_id: parentCheckpointId,
      type: cpType,
      checkpoint_base64: bytesToBase64(cpBytes),
      metadata_type: metaType,
      metadata_base64: bytesToBase64(metaBytes),
    });

    return {
      configurable: {
        thread_id: threadId,
        checkpoint_ns: checkpointNs,
        checkpoint_id: checkpoint.id,
      },
    };
  }

  async putWrites(
    config: RunnableConfig,
    writes: [string, unknown][],
    taskId: string,
    taskPath = ''
  ): Promise<void> {
    const threadId = config.configurable?.thread_id as string | undefined;
    const checkpointId = config.configurable?.checkpoint_id as string | undefined;
    if (!threadId || !checkpointId) {
      throw new Error('SupabaseCheckpointSaver.putWrites requires thread_id and checkpoint_id');
    }
    const checkpointNs = (config.configurable?.checkpoint_ns as string | undefined) ?? '';

    const specialRows: StoredWriteRow[] = [];
    const regularRows: StoredWriteRow[] = [];

    for (let i = 0; i < writes.length; i += 1) {
      const [channel, value] = writes[i];
      const [valType, valBytes] = await this.serde.dumpsTyped(value);
      const mappedIdx = WRITES_IDX_MAP[channel];
      const idx = mappedIdx !== undefined ? mappedIdx : i;
      const row: StoredWriteRow = {
        thread_id: threadId,
        checkpoint_ns: checkpointNs,
        checkpoint_id: checkpointId,
        task_id: taskId,
        idx,
        channel,
        type: valType,
        value_base64: bytesToBase64(valBytes),
        task_path: taskPath || '',
      };
      if (mappedIdx !== undefined) {
        specialRows.push(row);
      } else {
        regularRows.push(row);
      }
    }

    if (specialRows.length > 0) {
      await this.adapter.upsertWrites(specialRows, true);
    }
    if (regularRows.length > 0) {
      await this.adapter.upsertWrites(regularRows, false);
    }
  }

  async deleteThread(threadId: string): Promise<void> {
    await this.adapter.deleteThread(threadId);
  }

  async pruneOlderThan(days = 30): Promise<number> {
    if (!this.adapter.pruneOlderThan) return 0;
    const cutoffIso = new Date(Date.now() - Math.max(1, days) * 24 * 60 * 60 * 1000).toISOString();
    return this.adapter.pruneOlderThan(cutoffIso);
  }
}

/**
 * Factory returning `SupabaseCheckpointSaver` for live runs when Supabase credentials
 * are present, and safely falling back to `MemorySaver` in `--dry-run` or offline mode.
 */
export function createDurableCheckpointer(options?: {
  dryRun?: boolean;
  forceMemory?: boolean;
}): { checkpointer: BaseCheckpointSaver; backend: 'supabase' | 'memory' } {
  const hasSupabase = Boolean(
    (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL)?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );

  if (options?.dryRun || options?.forceMemory || !hasSupabase) {
    return { checkpointer: new MemorySaver(), backend: 'memory' };
  }

  return { checkpointer: new SupabaseCheckpointSaver(), backend: 'supabase' };
}

export type Graph2ResumeStage = 'step4_draft' | 'step5_patch';

export interface Graph2SubgraphResumeSeed {
  resumeStage: Graph2ResumeStage;
  sourceThreadId: string;
  sourceCheckpointId: string;
  sourceCheckpointNs: string;
  topic: Record<string, unknown>;
  researchBrief: Record<string, unknown> | null;
  draft: Record<string, unknown> | null;
  deterministicAudit: Record<string, unknown> | null;
  criticVerdict: Record<string, unknown> | null;
  verifyErrors: string[];
  verifyPatchInstructions: Array<Record<string, unknown>>;
  inferredPatchSource: 'deterministic' | 'critic' | 'verify';
}

/**
 * Inspects saved `topic_publisher_subgraph:*` checkpoints for `threadId` (newest-first)
 * and extracts the furthest valid resumable state for `targetSlug` (if provided).
 *
 * - Prefers `step5_patch` when a non-null `draft` exists (skips Dedupe, Research & Draft).
 * - Falls back to `step4_draft` when `researchBrief` exists but `draft` is null (skips Dedupe & Research).
 * - Infers the true `inferredPatchSource` even when `lastPatchSource` was cleared to `null` on `REJECT_TOPIC`.
 */
export async function loadGraph2SubgraphResumeState(
  checkpointer: BaseCheckpointSaver,
  threadId: string,
  targetSlug?: string | null
): Promise<Graph2SubgraphResumeSeed | null> {
  const cleanThreadId = (threadId || '').trim();
  if (!cleanThreadId) return null;

  const cleanSlug = targetSlug
    ? targetSlug.trim().toLowerCase().replace(/^\/+|\/+$/g, '')
    : null;

  let bestStep4Fallback: Graph2SubgraphResumeSeed | null = null;

  for await (const tuple of checkpointer.list(
    { configurable: { thread_id: cleanThreadId } },
    { limit: 60 }
  )) {
    const checkpointNs = String(tuple.config.configurable?.checkpoint_ns ?? '');
    if (!checkpointNs.startsWith('topic_publisher_subgraph')) {
      continue;
    }

    const values = (tuple.checkpoint?.channel_values ?? {}) as Record<string, unknown>;
    const topic = values.topic as Record<string, unknown> | null | undefined;
    if (!topic || typeof topic !== 'object' || typeof topic.slug !== 'string') {
      continue;
    }

    if (cleanSlug && topic.slug.toLowerCase() !== cleanSlug) {
      continue;
    }

    const checkpointId = String(tuple.config.configurable?.checkpoint_id ?? tuple.checkpoint?.id ?? '');
    const researchBrief =
      values.researchBrief && typeof values.researchBrief === 'object'
        ? (values.researchBrief as Record<string, unknown>)
        : null;
    const draft =
      values.draft && typeof values.draft === 'object'
        ? (values.draft as Record<string, unknown>)
        : null;
    const deterministicAudit =
      values.deterministicAudit && typeof values.deterministicAudit === 'object'
        ? (values.deterministicAudit as Record<string, unknown>)
        : null;
    const criticVerdict =
      values.criticVerdict && typeof values.criticVerdict === 'object'
        ? (values.criticVerdict as Record<string, unknown>)
        : null;
    const verifyErrors = Array.isArray(values.verifyErrors)
      ? values.verifyErrors.map((e) => String(e))
      : [];
    const verifyPatchInstructions = Array.isArray(values.verifyPatchInstructions)
      ? (values.verifyPatchInstructions as Array<Record<string, unknown>>)
      : [];

    if (draft) {
      let inferredPatchSource: 'deterministic' | 'critic' | 'verify' = 'critic';
      if (verifyErrors.length > 0 || verifyPatchInstructions.length > 0) {
        inferredPatchSource = 'verify';
      } else if (deterministicAudit && deterministicAudit.passed === false) {
        inferredPatchSource = 'deterministic';
      }

      return {
        resumeStage: 'step5_patch',
        sourceThreadId: cleanThreadId,
        sourceCheckpointId: checkpointId,
        sourceCheckpointNs: checkpointNs,
        topic,
        researchBrief,
        draft,
        deterministicAudit,
        criticVerdict,
        verifyErrors,
        verifyPatchInstructions,
        inferredPatchSource,
      };
    }

    if (researchBrief && !bestStep4Fallback) {
      bestStep4Fallback = {
        resumeStage: 'step4_draft',
        sourceThreadId: cleanThreadId,
        sourceCheckpointId: checkpointId,
        sourceCheckpointNs: checkpointNs,
        topic,
        researchBrief,
        draft: null,
        deterministicAudit: null,
        criticVerdict: null,
        verifyErrors: [],
        verifyPatchInstructions: [],
        inferredPatchSource: 'critic',
      };
    }
  }

  return bestStep4Fallback;
}
