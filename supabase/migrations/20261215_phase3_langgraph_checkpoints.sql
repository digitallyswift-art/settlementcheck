-- Phase 3: Durable LangGraph Checkpoint Storage (Supabase REST / service_role only)
-- Additive migration: safe to run multiple times (IF NOT EXISTS).
-- Used by Graph 1 (SEO Workflow) and Graph 2 (Research & New Page Publisher) for
-- durable pause/resume (HITL interrupt()) across Vercel serverless & GitHub Actions.
-- NOTE: Graph 4 (Case Dossier) intentionally runs stateless without checkpointing to
-- prevent UK GDPR / Article 9 Special Category Data duplication.

CREATE TABLE IF NOT EXISTS public.langgraph_checkpoints (
  thread_id TEXT NOT NULL,
  checkpoint_ns TEXT NOT NULL DEFAULT '',
  checkpoint_id TEXT NOT NULL,
  parent_checkpoint_id TEXT,
  type TEXT NOT NULL,
  checkpoint_base64 TEXT NOT NULL,
  metadata_type TEXT NOT NULL,
  metadata_base64 TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id)
);

CREATE INDEX IF NOT EXISTS idx_langgraph_checkpoints_thread_ns_id
  ON public.langgraph_checkpoints (thread_id, checkpoint_ns, checkpoint_id DESC);

CREATE INDEX IF NOT EXISTS idx_langgraph_checkpoints_created_at
  ON public.langgraph_checkpoints (created_at);

CREATE TABLE IF NOT EXISTS public.langgraph_checkpoint_writes (
  thread_id TEXT NOT NULL,
  checkpoint_ns TEXT NOT NULL DEFAULT '',
  checkpoint_id TEXT NOT NULL,
  task_id TEXT NOT NULL,
  idx INTEGER NOT NULL,
  channel TEXT NOT NULL,
  type TEXT NOT NULL,
  value_base64 TEXT NOT NULL,
  task_path TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id, task_id, idx)
);

CREATE INDEX IF NOT EXISTS idx_langgraph_checkpoint_writes_lookup
  ON public.langgraph_checkpoint_writes (thread_id, checkpoint_ns, checkpoint_id);

CREATE INDEX IF NOT EXISTS idx_langgraph_checkpoint_writes_created_at
  ON public.langgraph_checkpoint_writes (created_at);

-- Lock down both tables to service_role only (zero anon/authenticated public access)
ALTER TABLE public.langgraph_checkpoints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.langgraph_checkpoint_writes ENABLE ROW LEVEL SECURITY;
