/**
 * AEO Weekly Check
 *
 * 1. GA4: sessions, calculator users and lead events from AI assistant referrers
 *    (last 7 complete days vs the 7 days before).
 * 2. Citations: asks OpenAI / Gemini / Claude (live web search) the tracked money questions in
 *    data/aeo/money-queries.json and records whether settlementcheck.co.uk is cited.
 * 3. Writes data/aeo/snapshots/<date>.json and a dated section in data/PERFORMANCE_LOG.md.
 *
 * Usage:
 *   npx tsx scripts/sentinel/run-aeo-weekly-check.ts            # print only, writes nothing
 *   npx tsx scripts/sentinel/run-aeo-weekly-check.ts --write    # persist snapshot + log section
 *   flags: --skip-ga4  --skip-citations  --engines=openai,gemini,claude  --limit=N
 *
 * Exits 1 when nothing could be measured at all (every source unavailable), so a broken
 * configuration shows as a failed run instead of a quiet empty report.
 */
import fs from 'fs';
import path from 'path';
import { GoogleAnalytics4Client, type Ga4AiReferralReport } from '../../lib/agentic-engine/services/ga4-client';
import {
  runAeoCitationCheck,
  type AeoEngine,
  type AeoMoneyQuery,
  type AeoQueryResult,
} from '../../lib/agentic-engine/services/aeo-citation-checker';

const ROOT = process.cwd();
const QUERIES_FILE = path.join(ROOT, 'data/aeo/money-queries.json');
const SNAPSHOT_DIR = path.join(ROOT, 'data/aeo/snapshots');
const PERF_LOG = path.join(ROOT, 'data/PERFORMANCE_LOG.md');

interface AeoSnapshot {
  generatedAt: string;
  runDate: string;
  ga4: { current: Ga4AiReferralReport | null; previous: Ga4AiReferralReport | null };
  citations: AeoQueryResult[] | null;
}

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const opt = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];

const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const daysAgo = (base: Date, n: number) => {
  const d = new Date(base);
  d.setUTCDate(d.getUTCDate() - n);
  return d;
};

function loadPreviousSnapshot(runDate: string): AeoSnapshot | null {
  if (!fs.existsSync(SNAPSHOT_DIR)) return null;
  const files = fs
    .readdirSync(SNAPSHOT_DIR)
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f) && f.replace('.json', '') < runDate)
    .sort();
  const last = files[files.length - 1];
  if (!last) return null;
  try {
    return JSON.parse(fs.readFileSync(path.join(SNAPSHOT_DIR, last), 'utf-8'));
  } catch (err) {
    console.warn(`[AEO] Could not read previous snapshot ${last}:`, err);
    return null;
  }
}

const fmtDelta = (cur: number, prev: number | null | undefined) => {
  if (prev === null || prev === undefined) return 'n/a';
  const d = cur - prev;
  return d === 0 ? '0' : d > 0 ? `+${d}` : `${d}`;
};

function citedCount(results: AeoQueryResult[] | null, engine: AeoEngine) {
  if (!results) return null;
  const rows = results.map((r) => r.engines.find((e) => e.engine === engine)).filter(Boolean);
  const measured = rows.filter((e) => e!.status === 'OK');
  return {
    measured: measured.length,
    cited: measured.filter((e) => e!.cited).length,
    targetCited: measured.filter((e) => e!.targetPageCited).length,
    mentioned: measured.filter((e) => e!.brandMentioned).length,
    total: rows.length,
  };
}

function renderMarkdown(snap: AeoSnapshot, prev: AeoSnapshot | null): string {
  const L: string[] = [];
  L.push(`## AEO Weekly Check: ${snap.runDate}`);
  L.push('');
  L.push(
    '_Automated by `scripts/sentinel/run-aeo-weekly-check.ts`. AI referrals come from GA4 `sessionSource`. Citations come from API answers with live web search, which approximate (but are not) consumer ChatGPT, Gemini and Claude answers, and do not cover Google AI Overviews. One sample per query per week: read the trend over several weeks._'
  );
  L.push('');

  // GA4
  L.push('### A. AI assistant referrals (GA4)');
  L.push('');
  const cur = snap.ga4.current;
  const prv = snap.ga4.previous;
  if (!cur) {
    L.push('- Skipped this run.');
  } else if (!cur.available) {
    L.push(`- **Unavailable:** ${cur.reason}`);
  } else {
    const prevOk = prv && prv.available ? prv : null;
    L.push(`Window ${cur.startDate} to ${cur.endDate}${prevOk ? `, compared with ${prevOk.startDate} to ${prevOk.endDate}` : ''}.`);
    L.push('');
    L.push('| Metric | This week | Previous week | Change |');
    L.push('| :--- | ---: | ---: | ---: |');
    L.push(`| AI referral sessions | ${cur.aiSessions} | ${prevOk ? prevOk.aiSessions : 'n/a'} | ${fmtDelta(cur.aiSessions, prevOk?.aiSessions)} |`);
    L.push(`| Share of all sessions | ${cur.aiShareOfSessionsPct ?? 'n/a'}% | ${prevOk ? `${prevOk.aiShareOfSessionsPct ?? 'n/a'}%` : 'n/a'} | |`);
    const sum = (r: typeof cur, k: 'calculatorUsers' | 'leadEventUsers') => r.bySource.reduce((s, x) => s + x[k], 0);
    L.push(`| Calculator users from AI | ${sum(cur, 'calculatorUsers')} | ${prevOk ? sum(prevOk, 'calculatorUsers') : 'n/a'} | ${fmtDelta(sum(cur, 'calculatorUsers'), prevOk ? sum(prevOk, 'calculatorUsers') : null)} |`);
    L.push(`| Lead-event users from AI | ${sum(cur, 'leadEventUsers')} | ${prevOk ? sum(prevOk, 'leadEventUsers') : 'n/a'} | ${fmtDelta(sum(cur, 'leadEventUsers'), prevOk ? sum(prevOk, 'leadEventUsers') : null)} |`);
    L.push('');
    if (cur.bySource.length) {
      L.push('| Assistant | Sessions | Engaged | Calculator users | Lead-event users |');
      L.push('| :--- | ---: | ---: | ---: | ---: |');
      for (const r of cur.bySource) L.push(`| ${r.assistant} | ${r.sessions} | ${r.engagedSessions} | ${r.calculatorUsers} | ${r.leadEventUsers} |`);
      L.push('');
      L.push('Top AI landing pages: ' + cur.topLandingPages.slice(0, 5).map((p) => `\`${p.landingPath}\` (${p.assistant}, ${p.sessions})`).join(', '));
    } else {
      L.push('- GA4 recorded no sessions from AI assistants in this window.');
    }
  }
  L.push('');

  // Citations
  L.push('### B. Cited in AI answers (top 10 money queries)');
  L.push('');
  if (!snap.citations) {
    L.push('- Skipped this run.');
  } else {
    const engines: AeoEngine[] = ['openai', 'gemini', 'claude'];
    L.push('| Engine | Model | Cited | Right page cited | Brand named | Last week cited |');
    L.push('| :--- | :--- | ---: | ---: | ---: | ---: |');
    for (const e of engines) {
      const c = citedCount(snap.citations, e);
      if (!c || c.total === 0) continue;
      const p = citedCount(prev?.citations ?? null, e);
      const model = snap.citations.flatMap((r) => r.engines).find((x) => x.engine === e)?.model ?? '';
      const cell = (n: number) => (c.measured ? `${n}/${c.measured}` : 'unavailable');
      L.push(`| ${e} | ${model} | ${cell(c.cited)} | ${cell(c.targetCited)} | ${cell(c.mentioned)} | ${p && p.measured ? `${p.cited}/${p.measured}` : 'n/a'} |`);
    }
    L.push('');
    L.push('| Query | ' + engines.map((e) => e).join(' | ') + ' | Most-cited other domains |');
    L.push('| :--- | ' + engines.map(() => ':---:').join(' | ') + ' | :--- |');
    for (const r of snap.citations) {
      const cells = engines.map((e) => {
        const x = r.engines.find((y) => y.engine === e);
        if (!x) return '-';
        if (x.status !== 'OK') return 'n/a';
        if (!x.cited) return x.brandMentioned ? 'named' : 'no';
        return `yes #${x.ourRank}${x.targetPageCited ? '' : ' (other page)'}`;
      });
      const others = new Map<string, number>();
      for (const x of r.engines) for (const d of x.citedDomains) if (!d.endsWith('settlementcheck.co.uk')) others.set(d, (others.get(d) || 0) + 1);
      const top = [...others.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([d]) => d).join(', ');
      L.push(`| ${r.query} | ${cells.join(' | ')} | ${top || '-'} |`);
    }
    const errors = snap.citations.flatMap((r) => r.engines.filter((e) => e.status !== 'OK').map((e) => `${r.id}/${e.engine}: ${e.status} ${e.reason ?? ''}`));
    if (errors.length) {
      L.push('');
      L.push(`**Not measured (${errors.length}):** ` + [...new Set(errors.map((e) => e.split(': ').slice(1).join(': ')))].slice(0, 5).join('; '));
    }
  }
  L.push('');
  return L.join('\n');
}

function upsertLogSection(markdown: string, runDate: string) {
  const start = `<!-- AEO-WEEKLY:${runDate}:START -->`;
  const end = `<!-- AEO-WEEKLY:${runDate}:END -->`;
  const block = `${start}\n${markdown}\n${end}\n`;
  const existing = fs.existsSync(PERF_LOG) ? fs.readFileSync(PERF_LOG, 'utf-8') : '';
  const re = new RegExp(`${start.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?${end.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\n?`);
  const next = re.test(existing) ? existing.replace(re, block) : `${existing.replace(/\s*$/, '')}\n\n---\n\n${block}`;
  fs.writeFileSync(PERF_LOG, next, 'utf-8');
}

async function main() {
  const now = new Date();
  const runDate = isoDay(now);
  const write = flag('write');

  const end = daysAgo(now, 1);
  const window = { startDate: isoDay(daysAgo(end, 6)), endDate: isoDay(end) };
  const prevWindow = { startDate: isoDay(daysAgo(end, 13)), endDate: isoDay(daysAgo(end, 7)) };

  let ga4: AeoSnapshot['ga4'] = { current: null, previous: null };
  if (!flag('skip-ga4')) {
    const [current, previous] = await Promise.all([
      GoogleAnalytics4Client.getAiReferralReport(window),
      GoogleAnalytics4Client.getAiReferralReport(prevWindow),
    ]);
    ga4 = { current, previous };
  }

  let citations: AeoQueryResult[] | null = null;
  if (!flag('skip-citations')) {
    const cfg = JSON.parse(fs.readFileSync(QUERIES_FILE, 'utf-8')) as { queries: AeoMoneyQuery[] };
    const limit = Number(opt('limit')) || cfg.queries.length;
    const engines = (opt('engines')?.split(',').filter(Boolean) as AeoEngine[] | undefined) ?? undefined;
    citations = await runAeoCitationCheck(cfg.queries.slice(0, limit), engines);
  }

  const snap: AeoSnapshot = { generatedAt: now.toISOString(), runDate, ga4, citations };
  const prev = loadPreviousSnapshot(runDate);
  const markdown = renderMarkdown(snap, prev);
  console.log(markdown);

  if (write) {
    fs.mkdirSync(SNAPSHOT_DIR, { recursive: true });
    fs.writeFileSync(path.join(SNAPSHOT_DIR, `${runDate}.json`), JSON.stringify(snap, null, 2) + '\n', 'utf-8');
    upsertLogSection(markdown, runDate);
    console.log(`\n[AEO] Wrote data/aeo/snapshots/${runDate}.json and updated data/PERFORMANCE_LOG.md`);
  } else {
    console.log('\n[AEO] Print-only run. Pass --write to persist.');
  }

  const ga4Measured = Boolean(ga4.current && ga4.current.available);
  const citationsMeasured = Boolean(citations?.some((r) => r.engines.some((e) => e.status === 'OK')));
  const attempted = Boolean(ga4.current) || Boolean(citations);
  if (attempted && !ga4Measured && !citationsMeasured) {
    console.error('[AEO] Nothing could be measured: every source was unavailable. See reasons above.');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('[AEO] Fatal:', err);
  process.exit(1);
});
