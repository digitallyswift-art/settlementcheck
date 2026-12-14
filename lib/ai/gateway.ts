import { AIServiceRequest, AIServiceResponse, AIProvider } from './types';
import {
  type AiProviderAlert,
  classifyProviderError,
  resolveProviderModel,
} from './model-registry';
import { callGemini } from './providers/gemini';
import { callAnthropic } from './providers/anthropic';
import { callOpenAI } from './providers/openai';
import { callMock } from './providers/mock';
import { sanitizePiiAndSpecialCategoryData } from './sanitizer';

/**
 * SettlementCheck Unified AI Gateway
 * Provides vendor-agnostic routing, concurrency throttling, per-call timeouts,
 * provider circuit breakers, transient-error retries, ordered provider failover,
 * structured output repair, model-aware USD cost estimation, and pre-gateway PII scrubbing.
 */

export interface AiGatewayStats {
  liveCalls: number;
  retries: number;
  providerFailures: number;
  circuitBreakerSkips: number;
  mockFallbacks: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cacheReadTokens: number;
  cacheCreationTokens: number;
  cacheHitRatePct: number;
  estimatedCostUsd: number;
  lastModelUsed?: string;
  providerSuccesses: Record<AIProvider, number>;
  providerAlerts: AiProviderAlert[];
}

const gatewayStats: AiGatewayStats = {
  liveCalls: 0,
  retries: 0,
  providerFailures: 0,
  circuitBreakerSkips: 0,
  mockFallbacks: 0,
  promptTokens: 0,
  completionTokens: 0,
  totalTokens: 0,
  cacheReadTokens: 0,
  cacheCreationTokens: 0,
  cacheHitRatePct: 0,
  estimatedCostUsd: 0,
  providerSuccesses: {
    gemini: 0,
    anthropic: 0,
    openai: 0,
    mock: 0,
  },
  providerAlerts: [],
};

export function getAiGatewayStats(): AiGatewayStats {
  return {
    ...gatewayStats,
    providerSuccesses: { ...gatewayStats.providerSuccesses },
    providerAlerts: [...gatewayStats.providerAlerts],
  };
}

export function resetAiGatewayStats(): void {
  gatewayStats.liveCalls = 0;
  gatewayStats.retries = 0;
  gatewayStats.providerFailures = 0;
  gatewayStats.circuitBreakerSkips = 0;
  gatewayStats.mockFallbacks = 0;
  gatewayStats.promptTokens = 0;
  gatewayStats.completionTokens = 0;
  gatewayStats.totalTokens = 0;
  gatewayStats.cacheReadTokens = 0;
  gatewayStats.cacheCreationTokens = 0;
  gatewayStats.cacheHitRatePct = 0;
  gatewayStats.estimatedCostUsd = 0;
  gatewayStats.lastModelUsed = undefined;
  gatewayStats.providerSuccesses = {
    gemini: 0,
    anthropic: 0,
    openai: 0,
    mock: 0,
  };
  gatewayStats.providerAlerts = [];
}

/**
 * Model-aware USD cost estimator (per 1M input / output tokens).
 * Supports specific model IDs (preferred) and vendor fallbacks.
 */
export function estimateAiCostUsd(
  modelOrProvider: string | null | undefined,
  promptTokens: number,
  completionTokens: number,
  cacheUsage?: { cacheReadTokens?: number; cacheCreationTokens?: number }
): number {
  const key = (modelOrProvider || '').toLowerCase();
  const cacheReadTokens = Math.max(0, cacheUsage?.cacheReadTokens ?? 0);
  const cacheCreationTokens = Math.max(0, cacheUsage?.cacheCreationTokens ?? 0);
  if (
    !key ||
    key === 'mock' ||
    (promptTokens <= 0 && completionTokens <= 0 && cacheReadTokens <= 0 && cacheCreationTokens <= 0)
  ) {
    return 0;
  }

  let inPerM = 0;
  let outPerM = 0;
  let vendor: 'anthropic' | 'gemini' | 'openai' = 'gemini';

  if (key.includes('haiku')) {
    inPerM = 0.8;
    outPerM = 4.0;
    vendor = 'anthropic';
  } else if (key.includes('opus')) {
    inPerM = 15.0;
    outPerM = 75.0;
    vendor = 'anthropic';
  } else if (key.includes('sonnet') || key.includes('anthropic') || key.includes('claude')) {
    inPerM = 3.0;
    outPerM = 15.0;
    vendor = 'anthropic';
  } else if (key.includes('flash-lite')) {
    inPerM = 0.1;
    outPerM = 0.4;
    vendor = 'gemini';
  } else if (key.includes('flash')) {
    inPerM = 0.3;
    outPerM = 2.5;
    vendor = 'gemini';
  } else if (key.includes('gemini')) {
    // Gemini Pro tier default
    inPerM = 1.25;
    outPerM = 10.0;
    vendor = 'gemini';
  } else if (key.includes('gpt-4o-mini') || key.includes('o3-mini') || key.includes('o4-mini')) {
    inPerM = 0.15;
    outPerM = 0.6;
    vendor = 'openai';
  } else if (key.includes('gpt-4o') || key.includes('openai')) {
    inPerM = 2.5;
    outPerM = 10.0;
    vendor = 'openai';
  } else {
    return 0;
  }

  let inputCost = 0;
  if (vendor === 'anthropic') {
    // Anthropic reports uncached `input_tokens` separately from cache write (1.25x) and cache read (0.10x)
    inputCost =
      (promptTokens / 1_000_000) * inPerM +
      (cacheCreationTokens / 1_000_000) * (inPerM * 1.25) +
      (cacheReadTokens / 1_000_000) * (inPerM * 0.1);
  } else if (vendor === 'gemini') {
    // Gemini `promptTokenCount` includes `cachedContentTokenCount` (billed at 0.25x)
    const uncached = Math.max(0, promptTokens - cacheReadTokens);
    inputCost =
      (uncached / 1_000_000) * inPerM + (cacheReadTokens / 1_000_000) * (inPerM * 0.25);
  } else {
    // OpenAI `prompt_tokens` includes `cached_tokens` (billed at 0.50x)
    const uncached = Math.max(0, promptTokens - cacheReadTokens);
    inputCost =
      (uncached / 1_000_000) * inPerM + (cacheReadTokens / 1_000_000) * (inPerM * 0.5);
  }

  const outputCost = (completionTokens / 1_000_000) * outPerM;
  return Number((inputCost + outputCost).toFixed(5));
}

// ─── Provider Circuit Breaker ─────────────────────────────────────────────────
type LiveProvider = Exclude<AIProvider, 'mock'>;

interface CircuitBreakerState {
  consecutiveFailures: number;
  openUntilMs: number;
}

const CIRCUIT_BREAKER_THRESHOLD = 3;
const CIRCUIT_BREAKER_COOLDOWN_MS = 60_000;

const circuitBreakers: Record<LiveProvider, CircuitBreakerState> = {
  gemini: { consecutiveFailures: 0, openUntilMs: 0 },
  anthropic: { consecutiveFailures: 0, openUntilMs: 0 },
  openai: { consecutiveFailures: 0, openUntilMs: 0 },
};

export function resetAiCircuitBreakers(): void {
  for (const key of Object.keys(circuitBreakers) as LiveProvider[]) {
    circuitBreakers[key] = { consecutiveFailures: 0, openUntilMs: 0 };
  }
}

function isCircuitOpen(provider: LiveProvider): boolean {
  const cb = circuitBreakers[provider];
  return cb.openUntilMs > Date.now();
}

function recordProviderSuccess(provider: LiveProvider): void {
  circuitBreakers[provider] = { consecutiveFailures: 0, openUntilMs: 0 };
}

const PERMANENT_FAILURE_COOLDOWN_MS = 10 * 60_000;

function recordProviderFailure(provider: LiveProvider, isPermanent = false): void {
  const cb = circuitBreakers[provider];
  cb.consecutiveFailures += 1;
  if (isPermanent) {
    cb.openUntilMs = Date.now() + PERMANENT_FAILURE_COOLDOWN_MS;
    console.warn(
      `[AI Gateway] Circuit breaker OPEN immediately for "${provider}" due to permanent config/deprecation error (cooldown ${PERMANENT_FAILURE_COOLDOWN_MS / 1000}s).`
    );
    return;
  }
  if (cb.consecutiveFailures >= CIRCUIT_BREAKER_THRESHOLD) {
    cb.openUntilMs = Date.now() + CIRCUIT_BREAKER_COOLDOWN_MS;
    console.warn(
      `[AI Gateway] Circuit breaker OPEN for "${provider}" after ${cb.consecutiveFailures} consecutive failures (cooldown ${CIRCUIT_BREAKER_COOLDOWN_MS / 1000}s).`
    );
  }
}

function recordPermanentProviderAlert(alert: AiProviderAlert): void {
  const exists = gatewayStats.providerAlerts.some(
    (a) => a.provider === alert.provider && a.model === alert.model && a.kind === alert.kind
  );
  if (!exists) {
    gatewayStats.providerAlerts.push(alert);
  }
}

function resolveCallTimeoutMs(requestTimeoutMs?: number): number {
  if (typeof requestTimeoutMs === 'number' && Number.isFinite(requestTimeoutMs) && requestTimeoutMs >= 1000) {
    return Math.floor(requestTimeoutMs);
  }
  const envParsed = Number(process.env.AI_CALL_TIMEOUT_MS ?? 60_000);
  return Number.isFinite(envParsed) && envParsed >= 1000 ? Math.floor(envParsed) : 60_000;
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
  const timeoutMs = resolveCallTimeoutMs(request.timeoutMs);
  const controller = new AbortController();
  const externalSignal = request.signal;
  const onExternalAbort = () => controller.abort(externalSignal?.reason);
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  const timer = setTimeout(() => {
    controller.abort(new Error(`AI call timed out after ${timeoutMs}ms (${provider})`));
  }, timeoutMs);

  const reqWithSignal: AIServiceRequest = { ...request, signal: controller.signal };
  try {
    switch (provider) {
      case 'gemini':
        return await callGemini(reqWithSignal);
      case 'anthropic':
        return await callAnthropic(reqWithSignal);
      case 'openai':
        return await callOpenAI(reqWithSignal);
      default: {
        const exhaustive: never = provider;
        throw new Error(`Unsupported AI provider: ${String(exhaustive)}`);
      }
    }
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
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
    staticSystemPrompt: request.staticSystemPrompt
      ? sanitizePiiAndSpecialCategoryData(request.staticSystemPrompt).sanitizedText
      : undefined,
    dynamicSystemContext: request.dynamicSystemContext
      ? sanitizePiiAndSpecialCategoryData(request.dynamicSystemContext).sanitizedText
      : undefined,
  };

  if (provider === 'mock') {
    gatewayStats.providerSuccesses.mock++;
    return await callMock(sanitizedRequest);
  }

  const candidateProviders = buildCandidateProviders(provider);
  const errors: string[] = [];

  for (const candidate of candidateProviders) {
    if (isCircuitOpen(candidate)) {
      gatewayStats.circuitBreakerSkips++;
      errors.push(`${candidate}: circuit breaker open`);
      continue;
    }
    try {
      const response = await withConcurrencyLimit(() => callWithRetry(candidate, sanitizedRequest));
      recordProviderSuccess(candidate);
      gatewayStats.liveCalls++;
      gatewayStats.providerSuccesses[candidate]++;
      const promptTokens = response.usage?.promptTokens || 0;
      const completionTokens = response.usage?.completionTokens || 0;
      const cacheReadTokens = response.usage?.cacheReadTokens || 0;
      const cacheCreationTokens = response.usage?.cacheCreationTokens || 0;
      gatewayStats.promptTokens += promptTokens;
      gatewayStats.completionTokens += completionTokens;
      gatewayStats.cacheReadTokens += cacheReadTokens;
      gatewayStats.cacheCreationTokens += cacheCreationTokens;
      gatewayStats.totalTokens +=
        response.usage?.totalTokens ||
        promptTokens + completionTokens + cacheReadTokens + cacheCreationTokens;
      const totalInputDenominator =
        gatewayStats.promptTokens + gatewayStats.cacheReadTokens + gatewayStats.cacheCreationTokens;
      gatewayStats.cacheHitRatePct =
        totalInputDenominator > 0
          ? Number(((gatewayStats.cacheReadTokens / totalInputDenominator) * 100).toFixed(1))
          : 0;
      gatewayStats.estimatedCostUsd = Number(
        (
          gatewayStats.estimatedCostUsd +
          estimateAiCostUsd(response.modelUsed || candidate, promptTokens, completionTokens, {
            cacheReadTokens,
            cacheCreationTokens,
          })
        ).toFixed(5)
      );
      gatewayStats.lastModelUsed = response.modelUsed;
      return response;
    } catch (err: any) {
      const resolvedModel = resolveProviderModel(candidate, sanitizedRequest.tier);
      const classified = classifyProviderError(candidate, resolvedModel, err);
      recordProviderFailure(candidate, classified.isPermanent);
      gatewayStats.providerFailures++;
      if (
        classified.isPermanent &&
        (classified.kind === 'MODEL_RETIRED' ||
          classified.kind === 'AUTH_INVALID' ||
          classified.kind === 'QUOTA_EXHAUSTED')
      ) {
        recordPermanentProviderAlert({
          provider: candidate,
          model: resolvedModel.model,
          kind: classified.kind,
          httpStatus: classified.httpStatus,
          message: classified.summary,
          recommendedEnvVar: classified.recommendedEnvVar,
          timestamp: new Date().toISOString(),
        });
      }
      const msg = err?.message || String(err);
      errors.push(`${candidate} (${classified.kind}): ${msg}`);
      console.error(`AI provider (${candidate} / ${resolvedModel.model} / ${classified.kind}) failed:`, msg);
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

// ─── Structured Output Helper with 1-Shot Schema-Repair Retry ─────────────────
export type StructuredValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; errors: string[] };

export function extractJsonFromAiContent(raw: string): unknown {
  const trimmed = (raw || '').trim();
  if (!trimmed) throw new Error('Empty AI response content');
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      return JSON.parse(fenced[1].trim());
    }
    const firstObj = trimmed.indexOf('{');
    const lastObj = trimmed.lastIndexOf('}');
    if (firstObj >= 0 && lastObj > firstObj) {
      return JSON.parse(trimmed.slice(firstObj, lastObj + 1));
    }
    throw new Error('Could not locate valid JSON object in AI response');
  }
}

/**
 * Calls `callAI` with `jsonMode: true`, parses & validates the JSON payload, and
 * performs up to `maxRepairRetries` (default 1) targeted schema-repair retries on failure.
 */
export async function callStructuredAI<T>(
  request: AIServiceRequest,
  validator: (raw: unknown) => StructuredValidationResult<T>,
  options?: { maxRepairRetries?: number }
): Promise<AIServiceResponse<T> & { structuredData: T }> {
  const maxRepairs = Math.max(0, options?.maxRepairRetries ?? 1);
  let lastErrors: string[] = [];
  let lastRawContent = '';

  for (let attempt = 0; attempt <= maxRepairs; attempt++) {
    const messages =
      attempt === 0
        ? request.messages
        : [
            ...request.messages,
            { role: 'assistant' as const, content: lastRawContent.slice(0, 4000) },
            {
              role: 'user' as const,
              content:
                `Your previous JSON output failed schema validation:\n` +
                lastErrors.map((e) => `- ${e}`).join('\n') +
                `\nReturn ONLY a corrected, valid JSON object matching the required schema with no markdown fences.`,
            },
          ];

    const res = await callAI({ ...request, jsonMode: true, messages });
    lastRawContent = res.content;

    try {
      const parsed =
        res.structuredData !== undefined
          ? res.structuredData
          : extractJsonFromAiContent(res.content);
      const checked = validator(parsed);
      if (checked.ok) {
        return { ...res, structuredData: checked.value };
      }
      lastErrors = checked.errors;
    } catch (parseErr: any) {
      lastErrors = [parseErr?.message || 'Invalid JSON syntax'];
    }
  }

  throw new Error(`Structured AI output failed validation after ${maxRepairs + 1} attempt(s): ${lastErrors.join('; ')}`);
}
