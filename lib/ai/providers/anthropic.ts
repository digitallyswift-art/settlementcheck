import { AIServiceRequest, AIServiceResponse } from '../types';
import { resolveProviderModel } from '../model-registry';
import { extractJsonFromAiContent } from '../extract-json';

/**
 * Anthropic Claude Provider Adapter
 * Works directly with Anthropic Messages API (claude-3-7-sonnet, claude-3-5-haiku, etc.)
 */
/**
 * Builds Anthropic's `system` payload with threshold-safe prompt caching.
 *
 * Anthropic minimum cacheable prefix floors:
 * - Haiku (`claude-haiku-*`): 2,048 tokens (~8,000 chars)
 * - Sonnet / Opus: 1,024 tokens (~4,000 chars)
 *
 * Separating `staticSystemPrompt` (immutable legal/brand rules) from
 * `dynamicSystemContext` (per-topic memory) prevents cache-busting and avoids
 * paying the 1.25x cache-write surcharge on short or one-off prompts.
 */
export function buildAnthropicSystemPayload(
  request: Pick<AIServiceRequest, 'systemPrompt' | 'staticSystemPrompt' | 'dynamicSystemContext' | 'enablePromptCache'>,
  model: string
): string | Array<{ type: 'text'; text: string; cache_control?: { type: 'ephemeral' } }> | undefined {
  const staticPart = (request.staticSystemPrompt ?? request.systemPrompt ?? '').trim();
  const dynamicPart = (request.dynamicSystemContext ?? '').trim();
  if (!staticPart && !dynamicPart) return undefined;

  const isHaiku = model.toLowerCase().includes('haiku');
  const minCharsForCache = isHaiku ? 8000 : 4000;
  const shouldCacheStatic =
    request.enablePromptCache === false
      ? false
      : request.enablePromptCache === true
      ? staticPart.length > 0
      : staticPart.length >= minCharsForCache;

  if (!shouldCacheStatic && !dynamicPart) {
    return staticPart;
  }

  const blocks: Array<{ type: 'text'; text: string; cache_control?: { type: 'ephemeral' } }> = [];
  if (staticPart) {
    blocks.push(
      shouldCacheStatic
        ? { type: 'text', text: staticPart, cache_control: { type: 'ephemeral' } }
        : { type: 'text', text: staticPart }
    );
  }
  if (dynamicPart) {
    blocks.push({ type: 'text', text: dynamicPart });
  }
  return blocks;
}

export async function callAnthropic(request: AIServiceRequest): Promise<AIServiceResponse> {
  const startTime = Date.now();
  const apiKey = process.env.ANTHROPIC_API_KEY;

  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY environment variable is not set');
  }

  const { model } = resolveProviderModel('anthropic', request.tier);

  const messages = request.messages
    .filter(m => m.role !== 'system')
    .map(m => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    }));

  const payload: Record<string, unknown> = {
    model,
    max_tokens: request.maxTokens ?? 2048,
    temperature: request.temperature ?? 0.2,
    messages,
  };

  const systemPayload = buildAnthropicSystemPayload(request, model);
  if (systemPayload) {
    payload.system = systemPayload;
  }

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(payload),
    signal: request.signal,
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Anthropic API error (${res.status}): ${errorText}`);
  }

  const data = await res.json();
  const rawText = data?.content?.[0]?.text || '';
  let structuredData = undefined;

  if (request.jsonMode && rawText) {
    try {
      structuredData = extractJsonFromAiContent(rawText);
    } catch {
      // Leave structuredData undefined if not strict JSON
    }
  }

  return {
    content: rawText,
    structuredData,
    modelUsed: model,
    provider: 'anthropic',
    usage: {
      promptTokens: data?.usage?.input_tokens || 0,
      completionTokens: data?.usage?.output_tokens || 0,
      totalTokens:
        (data?.usage?.input_tokens || 0) +
        (data?.usage?.output_tokens || 0) +
        (data?.usage?.cache_read_input_tokens || 0) +
        (data?.usage?.cache_creation_input_tokens || 0),
      cacheReadTokens: data?.usage?.cache_read_input_tokens || 0,
      cacheCreationTokens: data?.usage?.cache_creation_input_tokens || 0,
    },
    durationMs: Date.now() - startTime,
  };
}
