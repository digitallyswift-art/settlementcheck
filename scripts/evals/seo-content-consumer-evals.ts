/**
 * Evals for the two scheduled handshake consumers: seo.gap_topic and content.published.
 * Offline. The real workers, routes and Supabase client run against a small in-memory PostgREST.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { NextRequest } from 'next/server';

process.env.SUPABASE_URL = 'http://eval.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'eval-key';
process.env.CRON_SECRET = 'eval-secret';

type Row = Record<string, any>;
let db: Record<string, Row[]> = {};
let writes: string[] = [];
/** Return true to make that request fail. */
let failWhen: (method: string, table: string, body: any) => boolean = () => false;

function matches(row: Row, column: string, filter: string): boolean {
  const [, op, raw] = filter.match(/^(\w+)\.(.*)$/)!;
  const value = raw.replace(/^"|"$/g, '');
  if (op === 'eq') return String(row[column]) === value;
  if (op === 'lt') return row[column] != null && row[column] < value;
  if (op === 'in') return raw.slice(1, -1).split(',').map((v) => v.replace(/"/g, '')).includes(row[column]);
  throw new Error(`eval database: unsupported filter ${column}=${filter}`);
}

function matchesOr(row: Row, expression: string): boolean {
  const shape = expression.match(/^\(status\.eq\.pending,and\(status\.eq\.accepted,accepted_at\.(lt\..+)\)\)$/);
  if (!shape) throw new Error(`eval database: unsupported or=${expression}`);
  return row.status === 'pending' || (row.status === 'accepted' && matches(row, 'accepted_at', shape[1]));
}

globalThis.fetch = (async (input: any, init: any = {}) => {
  const url = new URL(String(input?.url ?? input));
  assert.equal(url.hostname, 'eval.invalid', 'evals must not reach the network');
  const table = url.pathname.split('/').pop()!;
  const method = init.method ?? 'GET';
  const headers = new Headers(init.headers);
  const body = init.body ? JSON.parse(init.body) : null;
  const reply = (status: number, data: unknown) =>
    new Response(status === 204 ? null : JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
  if (failWhen(method, table, body)) return reply(400, { message: 'eval outage', code: 'XX000' });

  const all = (db[table] ??= []);
  if (method === 'POST') {
    assert.match(headers.get('prefer') ?? '', /resolution=ignore-duplicates/, `${table}: inserts must never overwrite`);
    if (!all.some((row) => row.slug === body.slug)) all.push({ ...body });
    writes.push(`POST ${table}`);
    return reply(201, []);
  }

  let rows = all.filter((row) =>
    [...url.searchParams].every(([key, value]) => {
      if (['select', 'order', 'limit', 'columns'].includes(key)) return true;
      return key === 'or' ? matchesOr(row, value) : matches(row, key, value);
    }),
  );
  if (method === 'PATCH') {
    rows.forEach((row) => Object.assign(row, body));
    writes.push(`PATCH ${table}`);
  }
  const limit = url.searchParams.get('limit');
  if (limit) rows = rows.slice(0, Number(limit));
  return reply(200, rows);
}) as typeof fetch;

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const message = (id: string, kind: string, payload: Row, over: Row = {}): Row => ({
  id, kind, payload,
  to_segment: kind === 'seo.gap_topic' ? 'content' : 'seo',
  status: 'pending', created_at: ago(60), accepted_at: null, reject_reason: null, ...over,
});
const gap = (id: string, query: string, over: Row = {}) =>
  message(id, 'seo.gap_topic', { query, impressions: 100, position: 0, windowStart: '2026-12-01', windowEnd: '2026-12-28' }, over);
const published = (id: string, slug: string, over: Row = {}) =>
  message(id, 'content.published', { path: `/guides/${slug}/`, publishDate: '2026-12-20', targetQueries: ['q'] }, over);
const reset = (tables: Record<string, Row[]>) => {
  db = tables;
  writes = [];
  failWhen = () => false;
};
const status = (id: string) => db.segment_handshakes.find((row) => row.id === id)!.status;

async function main() {
  const { consumeSeoGapTopics } = await import('../../lib/agentic-engine/workers/seo-gap-topic-consumer-worker');
  const { runSeoHandshakeConsumer } = await import('../../lib/agentic-engine/workers/seo-handshake-consumer-worker');
  const { loadPublishedGuideRegistryEntries } = await import('../../lib/guides-registry');
  const quiet = console.error;
  console.error = () => {};

  const NEW = 'zebra crossing quokka';
  const scored = { slug: 'walrus-umbrella-notice', primary_query: 'walrus umbrella notice', status: 'QUEUED', priority_score: 900 };
  const gapFixture = () => ({
    segment_handshakes: [
      gap('new', NEW),
      gap('new-again', NEW),
      gap('queued', 'walrus umbrella notice'),
      gap('declined', 'marmalade giraffe policy'),
      gap('bad', '', {}),
      gap('crashed', 'penguin lighthouse rota', { status: 'accepted', accepted_at: ago(60) }),
      gap('in-flight', 'otter bagpipe clause', { status: 'accepted', accepted_at: ago(1) }),
    ],
    seo_topic_queue: [{ ...scored }, { slug: 'marmalade-giraffe-policy', primary_query: 'marmalade giraffe policy', status: 'HUMAN_REJECTED' }],
  });

  // seo.gap_topic: dry run
  reset(gapFixture());
  const dry = await consumeSeoGapTopics({ dryRun: true });
  assert.deepEqual(writes, [], 'a dry run writes nothing');
  assert.deepEqual([dry.claimed, dry.enqueued, dry.alreadyQueued, dry.rejected], [0, 2, 2, 2]);
  console.log('Dry run, seo.gap_topic (sample messages):');
  dry.details.forEach((d) => console.log(`  ${d.handshakeId}: ${d.outcome}. ${d.reason}`));

  // seo.gap_topic: live run does what the dry run said
  const live = await consumeSeoGapTopics();
  assert.deepEqual([live.enqueued, live.alreadyQueued, live.rejected, live.errors.length], [2, 2, 2, 0]);
  assert.equal(status('new'), 'done');
  assert.equal(status('crashed'), 'done', 'a message left by a crash is picked up again');
  assert.equal(status('in-flight'), 'accepted', 'a message another run holds is left alone');
  assert.equal(status('declined'), 'rejected', 'a past decision is not reopened');
  assert.deepEqual(db.seo_topic_queue[0], scored, 'the SEO graph\'s own scoring is never overwritten');
  const added = db.seo_topic_queue.find((row) => row.slug === 'zebra-crossing-quokka')!;
  assert.ok(!/position/.test(added.decision_reason), 'an unknown position is not reported as 0');

  // seo.gap_topic: second run, and a repeat of the same message
  const before = JSON.stringify(db.seo_topic_queue);
  assert.equal((await consumeSeoGapTopics()).claimed, 0);
  Object.assign(db.segment_handshakes[0], { status: 'accepted', accepted_at: ago(60) });
  assert.equal((await consumeSeoGapTopics()).alreadyQueued, 1);
  assert.equal(status('new'), 'done');
  assert.equal(JSON.stringify(db.seo_topic_queue), before, 'a repeat changes nothing');

  // seo.gap_topic: errors
  reset({ segment_handshakes: [gap('a', NEW)], seo_topic_queue: [] });
  failWhen = (method, table) => method === 'POST' && table === 'seo_topic_queue';
  const failed = await consumeSeoGapTopics();
  assert.equal(failed.errors.length, 1);
  assert.equal(status('a'), 'pending', 'a failed insert puts the message back');
  failWhen = (method, table) => method === 'GET' && table === 'seo_topic_queue';
  await assert.rejects(consumeSeoGapTopics(), /seo_topic_queue read failed/);
  assert.equal(status('a'), 'pending', 'nothing is claimed when the queue cannot be read');
  failWhen = (_m, _t, body) => body?.status === 'done';
  await consumeSeoGapTopics();
  failWhen = () => false;
  await consumeSeoGapTopics();
  assert.equal(status('a'), 'done');
  assert.equal(db.seo_topic_queue.length, 1, 'inserted once, even when marking it done failed');

  // content.published
  const liveSlug = loadPublishedGuideRegistryEntries()[0].slug;
  const cohort = { slug: 'tracked-guide', word_count: 1200, day7_impressions: 40 };
  const guideFixture = () => ({
    segment_handshakes: [
      published('tracked', 'tracked-guide'),
      published('unmerged', 'draft-guide'),
      published('turned-down', 'declined-guide'),
      published('old', 'forgotten-guide', { created_at: ago(31 * 24 * 60) }),
      published('untracked', liveSlug),
      published('crashed', 'tracked-guide', { status: 'accepted', accepted_at: ago(60) }),
      message('not-guide', 'content.published', { path: '/calculator/', publishDate: '2026-12-20', targetQueries: [] }),
      message('retired', 'seo.page_commercial_value', {}, { status: 'accepted', accepted_at: ago(60) }),
    ],
    seo_launch_cohorts: [{ ...cohort }],
    seo_topic_queue: [{ slug: 'declined-guide', status: 'HUMAN_REJECTED' }],
  });
  reset(guideFixture());
  const dryGuides = await runSeoHandshakeConsumer({ dryRun: true });
  assert.deepEqual(writes, [], 'a dry run writes nothing');
  console.log('Dry run, content.published (sample messages):');
  dryGuides.details.forEach((d) => console.log(`  ${d.handshakeId}: ${d.outcome}. ${d.reason}`));
  dryGuides.errors.forEach((e) => console.log(`  error: ${e}`));

  for (const run of [1, 2]) {
    const report = await runSeoHandshakeConsumer();
    assert.deepEqual([report.done, report.waiting, report.rejected], run === 1 ? [2, 1, 3] : [0, 1, 0], `run ${run}`);
    assert.equal(report.errors.length, 1, 'a live guide nobody tracks is reported on every run');
    assert.match(report.errors[0], /no launch record/);
    assert.equal(status('untracked'), 'pending');
    assert.equal(status('unmerged'), 'pending', 'an unmerged guide waits');
    assert.equal(status('retired'), 'accepted', 'retired kinds are never touched');
    assert.deepEqual(db.seo_launch_cohorts, [cohort], 'launch records are only read');
  }
  assert.equal(status('crashed'), 'done');

  reset({ segment_handshakes: [published('b', 'tracked-guide')], seo_launch_cohorts: [cohort] });
  failWhen = (_m, table) => table === 'seo_launch_cohorts';
  assert.equal((await runSeoHandshakeConsumer()).errors.length, 1);
  assert.equal(status('b'), 'pending', 'a failed lookup puts the message back');

  // Routes and schedules
  for (const slug of ['seo-gap-topic-consumer', 'content-published-consumer']) {
    const { GET } = await import(`../../app/api/cron/${slug}/route`);
    const call = (secret?: string, query = '') =>
      GET(new NextRequest(`http://localhost/api/cron/${slug}/${query}`, { headers: secret ? { authorization: `Bearer ${secret}` } : {} }));
    reset(slug.startsWith('seo') ? gapFixture() : guideFixture());
    assert.equal((await call()).status, 401, `${slug}: no secret`);
    assert.equal((await call('wrong')).status, 401, `${slug}: wrong secret`);
    await call('eval-secret', '?dryRun=1');
    assert.deepEqual(writes, [], `${slug}: refused calls and dry runs write nothing`);
    failWhen = () => true;
    assert.equal((await call('eval-secret')).status, 500, `${slug}: an outage fails the scheduled run`);
    reset({ segment_handshakes: [] });
    assert.equal((await call('eval-secret')).status, 200, `${slug}: nothing to do is a success`);

    const workflow = fs.readFileSync(`.github/workflows/${slug}-cron.yml`, 'utf8');
    assert.ok(workflow.includes(`/api/cron/${slug}/`) && /- cron: '/.test(workflow), `${slug}: scheduled`);
  }

  console.error = quiet;
  console.log('SEO and Content consumer evals passed.');
}

main().catch((err) => {
  console.log(err);
  process.exit(1);
});
