/**
 * Models sometimes wrap JSON replies in a ```json fence, which broke plain JSON.parse
 * and silently discarded guide briefs and patches. Runs offline: fetch is stubbed.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { extractJsonFromAiContent } from '../../lib/ai/extract-json';
import { callAnthropic } from '../../lib/ai/providers/anthropic';
import { callGemini } from '../../lib/ai/providers/gemini';
import { callOpenAI } from '../../lib/ai/providers/openai';
import type { AIServiceRequest } from '../../lib/ai/types';

const payload = { title: 'Notice pay', sections: [{ paragraphs: ['Use ``` for code.'] }] };
const json = JSON.stringify(payload, null, 2);
const simple = { decision: 'APPROVE' };
const fence = (body: string, tag = 'json') => '```' + tag + '\n' + body + '\n```';

async function main() {
  console.log('AI JSON extraction evals');

  const replies: Array<[string, string, unknown]> = [
    ['plain JSON', JSON.stringify(simple), simple],
    ['json fence', fence(JSON.stringify(simple)), simple],
    ['untagged fence', fence(JSON.stringify(simple), ''), simple],
    ['sentence around a fence', `Here it is:\n${fence(JSON.stringify(simple))}\nDone.`, simple],
    ['sentence around bare braces', `Verdict: ${JSON.stringify(simple)} Done.`, simple],
    ['fence whose values contain ```', fence(json), payload],
    ['fenced array', fence('[1, 2]'), [1, 2]],
  ];
  for (const [name, raw, expected] of replies) {
    assert.deepEqual(extractJsonFromAiContent(raw), expected, name);
  }
  assert.throws(() => extractJsonFromAiContent(''), /Empty AI response/);
  assert.throws(() => extractJsonFromAiContent('```json\n{"title": "cut off'), /valid JSON/);
  console.log('  PASS helper reads fenced and wrapped replies, rejects truncated ones');

  // Agents that read `structuredData` rely on each provider handling fences too.
  const reply = fence(JSON.stringify(simple));
  const request: AIServiceRequest = {
    tier: 'reasoning',
    jsonMode: true,
    messages: [{ role: 'user', content: 'test' }],
  };
  const realFetch = globalThis.fetch;
  const providers = [
    ['GEMINI_API_KEY', callGemini, { candidates: [{ content: { parts: [{ text: reply }] } }] }],
    ['ANTHROPIC_API_KEY', callAnthropic, { content: [{ text: reply }] }],
    ['OPENAI_API_KEY', callOpenAI, { choices: [{ message: { content: reply } }] }],
  ] as const;
  try {
    for (const [envKey, call, body] of providers) {
      const previous = process.env[envKey];
      process.env[envKey] = 'eval-placeholder';
      globalThis.fetch = async () => new Response(JSON.stringify(body), { status: 200 });
      try {
        const response = await call(request);
        assert.deepEqual(response.structuredData, simple, envKey);
      } finally {
        if (previous === undefined) delete process.env[envKey];
        else process.env[envKey] = previous;
      }
    }
  } finally {
    globalThis.fetch = realFetch;
  }
  console.log('  PASS all three providers fill structuredData from a fenced reply');

  // Stop a new agent going back to plain JSON.parse on a model reply.
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (
        entry.name.endsWith('.ts') &&
        /JSON\.parse\((response\.content|textBlock\.text|rawText)\b/.test(fs.readFileSync(full, 'utf8'))
      ) {
        offenders.push(full);
      }
    }
  };
  walk(path.resolve('lib'));
  assert.deepEqual(offenders, [], 'parse AI replies with extractJsonFromAiContent');
  console.log('  PASS no agent parses a raw AI reply with JSON.parse');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
