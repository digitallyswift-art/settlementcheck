/**
 * AEO Citation Checker
 *
 * Asks search-grounded AI engines (OpenAI web search, Gemini Google Search grounding, Claude web
 * search) each tracked money question and records which URLs the answer actually cites.
 *
 * Honesty rules (EBIAP):
 * - `cited` is true/false only when the engine answered and returned its sources. When the key is
 *   missing or the call fails, `cited` is null and `status` explains why. Never a silent `false`.
 * - These are API answers with live search, a proxy for consumer ChatGPT / Gemini / Claude answers.
 *   They are not Google AI Overviews, and one weekly sample per query is noisy: read trends over
 *   several weeks, not single flips.
 */
import Anthropic from '@anthropic-ai/sdk';
import { resolveProviderModel } from '../../ai/model-registry';

export const OUR_DOMAIN = 'settlementcheck.co.uk';

export type AeoEngine = 'openai' | 'gemini' | 'claude';

export interface AeoMoneyQuery {
  id: string;
  query: string;
  targetPath: string;
  prompt: string;
}

export interface AeoEngineResult {
  engine: AeoEngine;
  model: string;
  status: 'OK' | 'NOT_CONFIGURED' | 'ERROR';
  reason?: string;
  /** Our domain appears among the answer's cited sources. Null when status is not OK. */
  cited: boolean | null;
  /** 1-based position of our first citation in the source list. */
  ourRank: number | null;
  ourUrls: string[];
  /** The cited URL matches the page we want to rank for this query. */
  targetPageCited: boolean | null;
  /** Answer text names "SettlementCheck" (a mention without a link still counts as visibility). */
  brandMentioned: boolean | null;
  citedDomains: string[];
  totalCitations: number;
}

export interface AeoQueryResult {
  id: string;
  query: string;
  prompt: string;
  targetPath: string;
  engines: AeoEngineResult[];
}

const SYSTEM_CONTEXT =
  'The user is an employee in the United Kingdom. Search the web and answer briefly, citing your sources.';

export function normaliseUrl(raw: string): { host: string; path: string; url: string } | null {
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    let path = u.pathname || '/';
    if (!path.endsWith('/') && !/\.[a-z0-9]{2,5}$/i.test(path)) path = `${path}/`;
    return { host, path, url: `https://${host}${path}` };
  } catch {
    return null;
  }
}

const isOurs = (host: string) => host === OUR_DOMAIN || host.endsWith(`.${OUR_DOMAIN}`);

/** Builds a result from an ordered list of cited URLs. Exported for tests. */
export function summariseCitations(
  engine: AeoEngine,
  model: string,
  citedUrls: string[],
  answerText: string,
  targetPath: string
): AeoEngineResult {
  const seen = new Set<string>();
  const ordered: { host: string; path: string; url: string }[] = [];
  for (const raw of citedUrls) {
    const n = normaliseUrl(raw);
    if (!n || seen.has(n.url)) continue;
    seen.add(n.url);
    ordered.push(n);
  }
  const oursIdx = ordered.findIndex((c) => isOurs(c.host));
  const ourUrls = ordered.filter((c) => isOurs(c.host)).map((c) => c.url);
  const citedDomains = [...new Set(ordered.map((c) => c.host))];
  return {
    engine,
    model,
    status: 'OK',
    cited: oursIdx >= 0,
    ourRank: oursIdx >= 0 ? oursIdx + 1 : null,
    ourUrls,
    targetPageCited: ordered.some((c) => isOurs(c.host) && c.path === targetPath),
    brandMentioned: /settlement\s?check/i.test(answerText),
    citedDomains,
    totalCitations: ordered.length,
  };
}

function unavailable(engine: AeoEngine, model: string, status: 'NOT_CONFIGURED' | 'ERROR', reason: string): AeoEngineResult {
  return {
    engine,
    model,
    status,
    reason: reason.replace(/\s+/g, ' ').slice(0, 300),
    cited: null,
    ourRank: null,
    ourUrls: [],
    targetPageCited: null,
    brandMentioned: null,
    citedDomains: [],
    totalCitations: 0,
  };
}

async function checkOpenAI(q: AeoMoneyQuery): Promise<AeoEngineResult> {
  const model = process.env.AEO_OPENAI_MODEL || resolveProviderModel('openai', 'frontier').model;
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return unavailable('openai', model, 'NOT_CONFIGURED', 'OPENAI_API_KEY not set');
  try {
    const res = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        instructions: SYSTEM_CONTEXT,
        input: q.prompt,
        tools: [{ type: 'web_search_preview', user_location: { type: 'approximate', country: 'GB' } }],
      }),
    });
    if (!res.ok) return unavailable('openai', model, 'ERROR', `HTTP ${res.status}: ${await res.text().catch(() => '')}`);
    const data: any = await res.json();
    const urls: string[] = [];
    let text = '';
    for (const item of data?.output || []) {
      if (item?.type !== 'message') continue;
      for (const part of item.content || []) {
        if (part?.type !== 'output_text') continue;
        text += part.text || '';
        for (const a of part.annotations || []) if (a?.type === 'url_citation' && a.url) urls.push(a.url);
      }
    }
    if (!text) return unavailable('openai', model, 'ERROR', 'No answer text returned');
    return summariseCitations('openai', model, urls, text, q.targetPath);
  } catch (err) {
    return unavailable('openai', model, 'ERROR', err instanceof Error ? err.message : String(err));
  }
}

/** Gemini grounding chunks point at vertexaisearch redirect URLs; resolve them to the real page. */
async function resolveGroundingUri(uri: string, title?: string): Promise<string | null> {
  try {
    const res = await fetch(uri, { method: 'GET', redirect: 'manual' });
    const loc = res.headers.get('location');
    if (loc) return loc;
  } catch {
    // fall through to title
  }
  // Gemini sets chunk title to the source domain; use it only if it looks like one.
  if (title && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(title.trim())) return `https://${title.trim()}/`;
  return null;
}

async function checkGemini(q: AeoMoneyQuery): Promise<AeoEngineResult> {
  const model = process.env.AEO_GEMINI_MODEL || resolveProviderModel('gemini', 'frontier').model;
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return unavailable('gemini', model, 'NOT_CONFIGURED', 'GEMINI_API_KEY not set');
  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_CONTEXT }] },
        contents: [{ role: 'user', parts: [{ text: q.prompt }] }],
        tools: [{ google_search: {} }],
      }),
    });
    if (!res.ok) return unavailable('gemini', model, 'ERROR', `HTTP ${res.status}: ${await res.text().catch(() => '')}`);
    const data: any = await res.json();
    const cand = data?.candidates?.[0];
    const text = (cand?.content?.parts || []).map((p: any) => p?.text || '').join('');
    if (!text) return unavailable('gemini', model, 'ERROR', `No answer text (finishReason ${cand?.finishReason ?? 'unknown'})`);
    const chunks: any[] = cand?.groundingMetadata?.groundingChunks || [];
    const urls: string[] = [];
    for (const c of chunks) {
      if (!c?.web?.uri) continue;
      const resolved = await resolveGroundingUri(c.web.uri, c.web.title);
      if (resolved) urls.push(resolved);
    }
    return summariseCitations('gemini', model, urls, text, q.targetPath);
  } catch (err) {
    return unavailable('gemini', model, 'ERROR', err instanceof Error ? err.message : String(err));
  }
}

async function checkClaude(q: AeoMoneyQuery): Promise<AeoEngineResult> {
  const model = process.env.AEO_CLAUDE_MODEL || 'claude-opus-5-5';
  if (!process.env.ANTHROPIC_API_KEY) return unavailable('claude', model, 'NOT_CONFIGURED', 'ANTHROPIC_API_KEY not set');
  try {
    const client = new Anthropic();
    const messages: Anthropic.MessageParam[] = [{ role: 'user', content: q.prompt }];
    const urls: string[] = [];
    let text = '';
    // Server tools can return pause_turn on long searches; resume a bounded number of times.
    for (let turn = 0; turn < 3; turn++) {
      const response = await client.messages.create({
        model,
        max_tokens: 4000,
        system: SYSTEM_CONTEXT,
        output_config: { effort: 'low' },
        tools: [
          {
            type: 'web_search_20260318',
            name: 'web_search',
            max_uses: 3,
            user_location: { type: 'approximate', country: 'GB' },
          },
        ],
        messages,
      });
      if (response.stop_reason === 'refusal') {
        return unavailable('claude', model, 'ERROR', `Refused (${response.stop_details?.category ?? 'no category'})`);
      }
      for (const block of response.content) {
        if (block.type === 'text') {
          text += block.text;
          for (const c of block.citations || []) {
            if (c.type === 'web_search_result_location' && c.url) urls.push(c.url);
          }
        }
      }
      if (response.stop_reason !== 'pause_turn') break;
      messages.push({ role: 'assistant', content: response.content });
    }
    if (!text) return unavailable('claude', model, 'ERROR', 'No answer text returned');
    return summariseCitations('claude', model, urls, text, q.targetPath);
  } catch (err) {
    if (err instanceof Anthropic.APIError) {
      return unavailable('claude', model, 'ERROR', `API error ${err.status ?? ''}: ${err.message}`);
    }
    return unavailable('claude', model, 'ERROR', err instanceof Error ? err.message : String(err));
  }
}

const ENGINE_RUNNERS: Record<AeoEngine, (q: AeoMoneyQuery) => Promise<AeoEngineResult>> = {
  openai: checkOpenAI,
  gemini: checkGemini,
  claude: checkClaude,
};

/** Runs every query against every engine, one query at a time (engines in parallel) to stay within rate limits. */
export async function runAeoCitationCheck(
  queries: AeoMoneyQuery[],
  engines: AeoEngine[] = ['openai', 'gemini', 'claude']
): Promise<AeoQueryResult[]> {
  const results: AeoQueryResult[] = [];
  for (const q of queries) {
    const engineResults = await Promise.all(engines.map((e) => ENGINE_RUNNERS[e](q)));
    for (const r of engineResults) {
      if (r.status !== 'OK') console.warn(`[AEO] ${q.id} / ${r.engine}: ${r.status} ${r.reason ?? ''}`);
    }
    results.push({ id: q.id, query: q.query, prompt: q.prompt, targetPath: q.targetPath, engines: engineResults });
  }
  return results;
}
