-- ─── Phase 1 Agentic Harness Reliability: Topic Queue Compliance Status & Leases ───
-- 1. Adds distinct `FAILED_COMPLIANCE` status so automated AI compliance/critic
--    rejections are never conflated with real `HUMAN_REJECTED` editorial decisions.
-- 2. Adds `lease_expires_at` and `attempt_count` so crashed or timed-out runners
--    cannot leave `seo_topic_queue` rows permanently stuck in `IN_PROGRESS`.

alter table if exists seo_topic_queue
  drop constraint if exists seo_topic_queue_status_check;

alter table if exists seo_topic_queue
  add constraint seo_topic_queue_status_check check (
    status in (
      'QUEUED',
      'IN_PROGRESS',
      'DUPLICATE_REDIRECT_G1',
      'AWAITING_SIGN_OFF',
      'PUBLISHED',
      'HUMAN_REJECTED',
      'FAILED_COMPLIANCE'
    )
  );

alter table if exists seo_topic_queue
  add column if not exists lease_expires_at timestamptz,
  add column if not exists attempt_count integer not null default 0;

create index if not exists idx_seo_topic_queue_in_progress_lease
  on seo_topic_queue (status, lease_expires_at)
  where status = 'IN_PROGRESS';
