/**
 * Central AI Model Registry, Permanent-Failure Classifier & 0-Token Provider Health Checker
 *
 * Single source of truth for all Gemini, Anthropic, and OpenAI model IDs so:
 * 1. Retired models can be swapped in seconds via env vars without a code deploy.
 * 2. Permanent failures (404 MODEL_RETIRED, 401/403 AUTH_INVALID, 402 QUOTA_EXHAUSTED)
 *    are classified loudly and surfaced in Cockpit UI instead of failing silently.
 * 3. Free, 0-token metadata health checks verify all configured providers before jobs run.
 */

export type LiveAiProvider = 'gemini' | 'anthropic' | 'openai';
export type AiModelTier = 'fast' | 'frontier' | 'reasoning';

export type AiProviderFailureKind =
  | 'MODEL_RETIRED'
  | 'AUTH_INVALID'
  | 'QUOTA_EXHAUSTED'
  | 'TRANSIENT'
  | 'UNKNOWN';

export interface AiProviderAlert {
  provider: LiveAiProvider;
  model: string;
  kind: Exclude<AiProviderFailureKind, 'TRANSIENT' | 'UNKNOWN'>;
  httpStatus: number | null;
  message: string;
  recommendedEnvVar: string;
  timestamp: string;
}

export interface ResolvedProviderModel {
  provider: LiveAiProvider;
  tier: AiModelTier;
  model: string;
  envVar: string;
  fallbackEnvVar: string;
}

export interface ProviderHealthCheckResult {
  provider: LiveAiProvider;
  status: 'HEALTHY' | 'MODEL_RETIRED' | 'AUTH_INVALID' | 'QUOTA_EXHAUSTED' | 'UNCONFIGURED' | 'ERROR';
  frontierModel: string;
  fastModel: string;
  envVar: string;
  httpStatus: number | null;
  latencyMs: number;
  message: string;
}

export interface AiProviderHealthReport {
  checkedAt: string;
  allConfiguredHealthy: boolean;
  healthyCount: number;
  configuredCount: number;
  providers: ProviderHealthCheckResult[];
}

export const DEFAULT_AI_MODELS: Record<LiveAiProvider, { frontier: string; fast: string }> = {
  gemini: {
    frontier: 'gemini-3.8-flash',
    fast: 'gemini-3.5-flash-lite',
  },
  anthropic: {
    frontier: 'claude-sonnet-4-6',
    fast: 'claude-haiku-4-5',
  },
  openai: {
    frontier: 'gpt-4o',
    fast: 'gpt-4o-mini',
  },
};

export function resolveProviderModel(
  provider: LiveAiProvider,
  tier: AiModelTier = 'frontier'
): ResolvedProviderModel {
  const isFast = tier === 'fast';

  if (provider === 'gemini') {
    const envVar = isFast ? 'GEMINI_FAST_MODEL' : 'GEMINI_FRONTIER_MODEL';
    const fallbackEnvVar = 'GEMINI_MODEL';
    const model = isFast
      ? (process.env.GEMINI_FAST_MODEL || DEFAULT_AI_MODELS.gemini.fast).trim()
      : (process.env.GEMINI_FRONTIER_MODEL || process.env.GEMINI_MODEL || DEFAULT_AI_MODELS.gemini.frontier).trim();
    return { provider, tier, model, envVar, fallbackEnvVar };
  }

  if (provider === 'anthropic') {
    const envVar = isFast ? 'ANTHROPIC_FAST_MODEL' : 'ANTHROPIC_FRONTIER_MODEL';
    const fallbackEnvVar = 'ANTHROPIC_MODEL';
    const model = isFast
      ? (process.env.ANTHROPIC_FAST_MODEL || DEFAULT_AI_MODELS.anthropic.fast).trim()
      : (process.env.ANTHROPIC_FRONTIER_MODEL || process.env.ANTHROPIC_MODEL || DEFAULT_AI_MODELS.anthropic.frontier).trim();
    return { provider, tier, model, envVar, fallbackEnvVar };
  }

  const envVar = isFast ? 'OPENAI_FAST_MODEL' : 'OPENAI_FRONTIER_MODEL';
  const fallbackEnvVar = 'OPENAI_MODEL';
  const model = isFast
    ? (process.env.OPENAI_FAST_MODEL || DEFAULT_AI_MODELS.openai.fast).trim()
    : (process.env.OPENAI_FRONTIER_MODEL || process.env.OPENAI_MODEL || DEFAULT_AI_MODELS.openai.frontier).trim();
  return { provider, tier, model, envVar, fallbackEnvVar };
}

function extractHttpStatus(message: string): number | null {
  const match = message.match(/\((\d{3})\)/);
  if (match?.[1]) return Number(match[1]);
  const codeMatch = message.match(/"code"\s*:\s*(\d{3})/);
  if (codeMatch?.[1]) return Number(codeMatch[1]);
  return null;
}

function extractVendorSummary(raw: string): string {
  const jsonMsgMatch = raw.match(/"message"\s*:\s*"([^"]+)"/);
  if (jsonMsgMatch?.[1]) {
    return jsonMsgMatch[1].replace(/\\n/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240);
  }
  return raw.replace(/\s+/g, ' ').trim().slice(0, 240);
}

/**
 * Distinguishes permanent configuration/deprecation errors (404 retired model, 401/403 auth, 402 quota)
 * from transient network/rate-limit glitches so the gateway never silently hides broken providers.
 */
export function classifyProviderError(
  provider: LiveAiProvider,
  resolved: ResolvedProviderModel,
  err: unknown
): {
  kind: AiProviderFailureKind;
  httpStatus: number | null;
  isPermanent: boolean;
  summary: string;
  recommendedEnvVar: string;
} {
  const raw = err instanceof Error ? err.message : String(err || '');
  const httpStatus = extractHttpStatus(raw);
  const summary = extractVendorSummary(raw);

  if (
    httpStatus === 404 ||
    /not_found_error|NOT_FOUND|was retired|no longer available|model.*not found|deprecated/i.test(raw)
  ) {
    return {
      kind: 'MODEL_RETIRED',
      httpStatus: httpStatus ?? 404,
      isPermanent: true,
      summary,
      recommendedEnvVar: resolved.envVar,
    };
  }

  if (
    httpStatus === 401 ||
    httpStatus === 403 ||
    /invalid_api_key|authentication_error|PERMISSION_DENIED|API_KEY_INVALID|Unauthorized/i.test(raw)
  ) {
    const keyEnv =
      provider === 'gemini'
        ? 'GEMINI_API_KEY'
        : provider === 'anthropic'
          ? 'ANTHROPIC_API_KEY'
          : 'OPENAI_API_KEY';
    return {
      kind: 'AUTH_INVALID',
      httpStatus: httpStatus ?? 401,
      isPermanent: true,
      summary,
      recommendedEnvVar: keyEnv,
    };
  }

  if (
    httpStatus === 402 ||
    /insufficient_quota|credit balance is too low|billing_not_active/i.test(raw)
  ) {
    return {
      kind: 'QUOTA_EXHAUSTED',
      httpStatus: httpStatus ?? 402,
      isPermanent: true,
      summary,
      recommendedEnvVar:
        provider === 'gemini'
          ? 'GEMINI_API_KEY'
          : provider === 'anthropic'
            ? 'ANTHROPIC_API_KEY'
            : 'OPENAI_API_KEY',
    };
  }

  if (
    httpStatus === 429 ||
    httpStatus === 500 ||
    httpStatus === 502 ||
    httpStatus === 503 ||
    httpStatus === 504 ||
    /fetch failed|ECONNRESET|ETIMEDOUT|socket hang up|AbortError|timed out/i.test(raw)
  ) {
    return {
      kind: 'TRANSIENT',
      httpStatus,
      isPermanent: false,
      summary,
      recommendedEnvVar: resolved.envVar,
    };
  }

  return {
    kind: 'UNKNOWN',
    httpStatus,
    isPermanent: false,
    summary,
    recommendedEnvVar: resolved.envVar,
  };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 8000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error(`Health check timed out after ${timeoutMs}ms`)), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: 'no-store' });
  } finally {
    clearTimeout(timer);
  }
}

async function checkSingleProviderHealth(provider: LiveAiProvider): Promise<ProviderHealthCheckResult> {
  const startedAt = Date.now();
  const frontier = resolveProviderModel(provider, 'frontier');
  const fast = resolveProviderModel(provider, 'fast');

  const apiKey =
    provider === 'gemini'
      ? (process.env.GEMINI_API_KEY || '').trim()
      : provider === 'anthropic'
        ? (process.env.ANTHROPIC_API_KEY || '').trim()
        : (process.env.OPENAI_API_KEY || '').trim();

  if (!apiKey) {
    return {
      provider,
      status: 'UNCONFIGURED',
      frontierModel: frontier.model,
      fastModel: fast.model,
      envVar: frontier.envVar,
      httpStatus: null,
      latencyMs: Date.now() - startedAt,
      message: `${provider.toUpperCase()}_API_KEY is not configured in this environment.`,
    };
  }

  try {
    let res: Response;
    if (provider === 'gemini') {
      res = await fetchWithTimeout(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(frontier.model)}?key=${encodeURIComponent(apiKey)}`,
        { method: 'GET' }
      );
    } else if (provider === 'anthropic') {
      res = await fetchWithTimeout(
        `https://api.anthropic.com/v1/models/${encodeURIComponent(frontier.model)}`,
        {
          method: 'GET',
          headers: {
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
          },
        }
      );
    } else {
      res = await fetchWithTimeout(
        `https://api.openai.com/v1/models/${encodeURIComponent(frontier.model)}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${apiKey}`,
          },
        }
      );
    }

    const latencyMs = Date.now() - startedAt;
    if (res.ok) {
      return {
        provider,
        status: 'HEALTHY',
        frontierModel: frontier.model,
        fastModel: fast.model,
        envVar: frontier.envVar,
        httpStatus: res.status,
        latencyMs,
        message: `Model "${frontier.model}" verified live (0 tokens).`,
      };
    }

    const bodyText = await res.text().catch(() => '');
    const classified = classifyProviderError(
      provider,
      frontier,
      new Error(`${provider} metadata check (${res.status}): ${bodyText}`)
    );

    const mappedStatus: ProviderHealthCheckResult['status'] =
      classified.kind === 'MODEL_RETIRED'
        ? 'MODEL_RETIRED'
        : classified.kind === 'AUTH_INVALID'
          ? 'AUTH_INVALID'
          : classified.kind === 'QUOTA_EXHAUSTED'
            ? 'QUOTA_EXHAUSTED'
            : 'ERROR';

    return {
      provider,
      status: mappedStatus,
      frontierModel: frontier.model,
      fastModel: fast.model,
      envVar: classified.recommendedEnvVar,
      httpStatus: res.status,
      latencyMs,
      message: classified.summary || `HTTP ${res.status} from ${provider} model endpoint.`,
    };
  } catch (err: any) {
    return {
      provider,
      status: 'ERROR',
      frontierModel: frontier.model,
      fastModel: fast.model,
      envVar: frontier.envVar,
      httpStatus: null,
      latencyMs: Date.now() - startedAt,
      message: err?.message || `Network error checking ${provider}.`,
    };
  }
}

/**
 * Verifies all 3 configured AI providers using free 0-token metadata GET endpoints.
 */
export async function checkAllAiProvidersHealth(): Promise<AiProviderHealthReport> {
  const providers = await Promise.all([
    checkSingleProviderHealth('gemini'),
    checkSingleProviderHealth('anthropic'),
    checkSingleProviderHealth('openai'),
  ]);

  const configured = providers.filter((p) => p.status !== 'UNCONFIGURED');
  const healthy = configured.filter((p) => p.status === 'HEALTHY');

  return {
    checkedAt: new Date().toISOString(),
    allConfiguredHealthy: configured.length > 0 && healthy.length === configured.length,
    healthyCount: healthy.length,
    configuredCount: configured.length,
    providers,
  };
}
