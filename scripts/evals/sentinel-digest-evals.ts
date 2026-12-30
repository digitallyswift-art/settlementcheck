/** SEO email evals: when it sends, what it asks for, and that it never shows invented figures. Offline. */
import assert from 'node:assert/strict';
import { buildDigest, type DigestInput } from '../sentinel/digest-content';
import { GoogleSearchConsoleClient, type GscRangeMetrics } from '../../lib/agentic-engine/services/gsc-client';
import { isRouteInCooldown } from '../../lib/agentic-engine/services/seo-opportunity-selector';

const gsc = (clicks: number, source: GscRangeMetrics['source'] = 'GSC_LIVE_API'): GscRangeMetrics => ({
  source,
  totalClicks: clicks,
  totalImpressions: clicks * 100,
  avgCtr: 1,
  avgPosition: 24,
  timeseries: [],
});
const empty = { runTimestamp: '2026-12-30T11:08:00Z', appliedActions: [], needsAttention: [] };
const wednesday = new Date('2026-12-30T11:09:00Z');
const base: DigestInput = {
  now: wednesday,
  summary: empty,
  current: gsc(168),
  prior: gsc(160),
  rangeLabel: '1 Dec to 28 Dec',
  autoMerged: false,
  prUrl: 'https://example.test/pr/1',
};

async function main() {
  // Today's real run: 4 dropped by our own checks, 2 optional ideas.
  const today = buildDigest({
    ...base,
    summary: {
      ...empty,
      autoRejected: ['redundancy cap', 'redundancy calculator', 'a', 'b'].map(query => ({ query })),
      optional: [{ query: 'fair work agency' }, { query: 'settlement agreement calculator' }],
    },
  });
  assert.equal(today.shouldSend, false, 'dropped drafts and optional ideas do not trigger an email');
  assert.match(today.html, /Nothing needs you/);
  assert.match(today.html, />168</);

  assert.equal(buildDigest({ ...base, now: new Date('2027-01-04T11:00:00Z') }).shouldSend, true, 'Monday summary');
  assert.equal(buildDigest({ ...base, force: true }).shouldSend, true);

  const decision = buildDigest({
    ...base,
    summary: { ...empty, needsAttention: [{ query: 'q', reason: 'Choose <one>' }] },
  });
  assert.equal(decision.shouldSend, true);
  assert.equal(decision.subject, 'SEO check: 1 decision for you');
  assert.match(decision.html, /Choose &lt;one&gt;/);

  const applied = { ...empty, appliedActions: [{ query: 'q', detail: 'Updated a link' }] };
  assert.match(buildDigest({ ...base, summary: applied, autoMerged: true }).subject, /1 small change went live/);
  assert.match(buildDigest({ ...base, summary: applied }).html, /waiting for your approval/);

  for (const source of ['UNAVAILABLE', 'LOCAL_ARCHIVE_FALLBACK'] as const) {
    const html = buildDigest({ ...base, current: gsc(284, source) }).html;
    assert.match(html, /could not reach Google Search Console/);
    assert.doesNotMatch(html, />284</, 'only live figures are shown');
  }

  // No credentials and no archive for the range: must say so, never invent numbers.
  const client = GoogleSearchConsoleClient as unknown as { isConfigured: () => boolean };
  const original = client.isConfigured;
  client.isConfigured = () => false;
  const none = await GoogleSearchConsoleClient.fetchPerformanceRange('2001-01-01', '2001-01-28');
  client.isConfigured = original;
  assert.equal(none.source, 'UNAVAILABLE');
  assert.equal(none.totalClicks, 0);

  // A cockpit approval read from Supabase keeps the page out for 28 days.
  const approved = [
    { targetUrl: 'https://settlementcheck.co.uk/guides/fair-work-agency/', appliedAt: '2026-12-24T01:31:42Z' },
  ];
  assert.equal(isRouteInCooldown('/guides/fair-work-agency/', approved, wednesday), true);
  assert.equal(isRouteInCooldown('/guides/fair-work-agency/', approved, new Date('2027-01-22T02:00:00Z')), false);

  console.log('Sentinel digest evals: PASS');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
