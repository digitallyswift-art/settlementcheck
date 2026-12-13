import { AIServiceRequest, AIServiceResponse, AIProvider } from './types';
import { callGemini } from './providers/gemini';
import { callAnthropic } from './providers/anthropic';
import { callOpenAI } from './providers/openai';
import { callMock } from './providers/mock';
import { sanitizePiiAndSpecialCategoryData } from './sanitizer';

/**
 * SettlementCheck Unified AI Gateway
 * Provides vendor-agnostic routing, concurrency throttling, transient-error retries,
 * ordered provider failover, and pre-gateway PII scrubbing.
 */

export interface AiGatewayStats {
  liveCalls: number;
  retries: number;
  providerFailures: number;
  mockFallbacks: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  lastModelUsed?: string;
  providerSuccesses: Record<AIProvider, number>;
}

const gatewayStats: AiGatewayStats = {
  liveCalls: 0,
  retries: 0,
  providerFailures: 0,
  mockFallbacks: 0,
  promptTokens: 0,
  completionTokens: 0,
  totalTokens: 0,
  providerSuccesses: {
    gemini: 0,
    anthropic: 0,
    openai: 0,
    mock: 0,
  },
};

export function getAiGatewayStats(): AiGatewayStats {
  return {
    ...gatewayStats,
    providerSuccesses: { ...gatewayStats.providerSuccesses },
  };
}

export function resetAiGatewayStats(): void {
  gatewayStats.liveCalls = 0;
  gatewayStats.retries = 0;
  gatewayStats.providerFailures = 0;
  gatewayStats.mockFallbacks = 0;
  gatewayStats.promptTokens = 0;
  gatewayStats.completionTokens = 0;
  gatewayStats.totalTokens = 0;
  gatewayStats.lastModelUsed = undefined;
  gatewayStats.providerSuccesses = {
    gemini: 0,
    anthropic: 0,
    openai: 0,
    mock: 0,
  };
}

function getMaxConcurrency(): number {
  const parsed = Number(process.env.AI_MAX_CONCURRENCY ?? 2);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : 2;
}

let activeLiveCalls = 0;
const waitQueue: Array<() => void> = [];

async function withConcurrencyLimit<T>(fn: () => Promise<T>): Promise<T> {
  const limit = getMaxConcurrency();
  if (activeLiveCalls >= limit) {
    await new Promise<void>(resolve => waitQueue.push(resolve));
  }
  activeLiveCalls++;
  try {
    return await fn();
  } finally {
    activeLiveCalls--;
    const next = waitQueue.shift();
    if (next) next();
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function isRetryableAiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  if (/\((429|500|502|503|504)\)/.test(msg)) {
    return true;
  }
  return /fetch failed|ECONNRESET|ETIMEDOUT|socket hang up|AbortError/i.test(msg);
}

function resolveProvider(requested?: AIProvider): AIProvider {
  if (requested) return requested;
  if (process.env.DEFAULT_AI_PROVIDER) {
    return process.env.DEFAULT_AI_PROVIDER as AIProvider;
  }
  if (process.env.GEMINI_API_KEY) return 'gemini';
  if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
  if (process.env.OPENAI_API_KEY) return 'openai';
  return 'mock';
}

function buildCandidateProviders(primary: AIProvider): Array<Exclude<AIProvider, 'mock'>> {
  const configured: Array<Exclude<AIProvider, 'mock'>> = [];
  const pushIfConfigured = (p: Exclude<AIProvider, 'mock'>, hasKey: boolean) => {
    if (hasKey && !configured.includes(p)) {
      configured.push(p);
    }
  };

  if (primary === 'gemini') pushIfConfigured('gemini', Boolean(process.env.GEMINI_API_KEY));
  if (primary === 'anthropic') pushIfConfigured('anthropic', Boolean(process.env.ANTHROPIC_API_KEY));
  if (primary === 'openai') pushIfConfigured('openai', Boolean(process.env.OPENAI_API_KEY));

  pushIfConfigured('gemini', Boolean(process.env.GEMINI_API_KEY));
  pushIfConfigured('anthropic', Boolean(process.env.ANTHROPIC_API_KEY));
  pushIfConfigured('openai', Boolean(process.env.OPENAI_API_KEY));

  return configured;
}

async function invokeSingleProvider(
  provider: Exclude<AIProvider, 'mock'>,
  request: AIServiceRequest
): Promise<AIServiceResponse> {
  switch (provider) {
    case 'gemini':
      return callGemini(request);
    case 'anthropic':
      return callAnthropic(request);
    case 'openai':
      return callOpenAI(request);
  }
}

async function callWithRetry(
  provider: Exclude<AIProvider, 'mock'>,
  request: AIServiceRequest,
  maxRetries = 2
): Promise<AIServiceResponse> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await invokeSingleProvider(provider, request);
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries && isRetryableAiError(err)) {
        gatewayStats.retries++;
        const backoffMs = 600 * Math.pow(2, attempt) + Math.floor(Math.random() * 250);
        await sleep(backoffMs);
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

export async function callAI(request: AIServiceRequest): Promise<AIServiceResponse> {
  const provider = resolveProvider(request.provider);

  // SC-B-003: Pre-gateway edge scrubbing for any external AI call
  const sanitizedRequest: AIServiceRequest = {
    ...request,
    messages: request.messages?.map(m => ({
      ...m,
      content: sanitizePiiAndSpecialCategoryData(m.content).sanitizedText,
    })) || [],
    systemPrompt: request.systemPrompt
      ? sanitizePiiAndSpecialCategoryData(request.systemPrompt).sanitizedText
      : undefined,
  };

  if (provider === 'mock') {
    gatewayStats.providerSuccesses.mock++;
    return await callMock(sanitizedRequest);
  }

  const candidateProviders = buildCandidateProviders(provider);
  const errors: string[] = [];

  for (const candidate of candidateProviders) {
    try {
      const response = await withConcurrencyLimit(() => callWithRetry(candidate, sanitizedRequest));
      gatewayStats.liveCalls++;
      gatewayStats.providerSuccesses[candidate]++;
      gatewayStats.promptTokens += response.usage?.promptTokens || 0;
      gatewayStats.completionTokens += response.usage?.completionTokens || 0;
      gatewayStats.totalTokens +=
        response.usage?.totalTokens ||
        (response.usage?.promptTokens || 0) + (response.usage?.completionTokens || 0);
      gatewayStats.lastModelUsed = response.modelUsed;
      return response;
    } catch (err: any) {
      gatewayStats.providerFailures++;
      const msg = err?.message || String(err);
      errors.push(`${candidate}: ${msg}`);
      console.error(`AI provider (${candidate}) failed:`, msg);
    }
  }

  const shouldFailLoud =
    request.allowMockFallback === false ||
    (request.allowMockFallback === undefined &&
      (process.env.CI === 'true' || process.env.NODE_ENV === 'production'));

  if (shouldFailLoud) {
    throw new Error(
      `All live AI providers failed (${errors.join(' | ') || 'no API keys configured'}).`
    );
  }

  console.warn(
    `[AI Gateway] WARNING: All live providers failed (${errors.join(' | ') || 'no keys configured'}). Falling back to mock.`
  );
  gatewayStats.mockFallbacks++;
  gatewayStats.providerSuccesses.mock++;
  return await callMock(sanitizedRequest);
}
