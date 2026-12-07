import { getAccountSettingAsync, setAccountSettingAsync } from "@/lib/account-settings";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { safeOutboundUrl } from "@/lib/outbound-url";
import { decryptSecret, encryptSecret } from "@/lib/secret-box";

export type AIConfig = {
  enabled: boolean;
  baseUrl: string;
  model: string;
  apiKey: string;
};

const KEY = "ai_config";
const USAGE_KEY = "ai_usage";
const RESPONSE_TIMEOUT_MS = 45_000;
const MODELS_TIMEOUT_MS = 30_000;
const MAX_ATTEMPTS = 2;
const RETRY_DELAY_MS = 600;
const USAGE_KEEP_DAYS = 30;

function decodeConfig(config: AIConfig): AIConfig {
  return { ...config, apiKey: decryptSecret(config.apiKey) };
}

function encodeConfig(config: AIConfig): AIConfig {
  return { ...config, apiKey: encryptSecret(config.apiKey) };
}

const DEFAULT_CONFIG: AIConfig = {
  enabled: false,
  baseUrl: "https://api.openai.com/v1",
  model: "gpt-4o-mini",
  apiKey: "",
};

export type AIMessage = { role: "system" | "user" | "assistant"; content: string };

type CompletionData = {
  error?: { message?: string };
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
  choices?: Array<{
    finish_reason?: string;
    message?: { content?: string; reasoning_content?: string };
  }>;
};

class AIRequestError extends Error {}

function apiRoot(baseUrl: string): string {
  return baseUrl
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/chat\/completions$/i, "");
}

function authHeaders(apiKey: string): Record<string, string> {
  const key = apiKey.trim();
  return key ? { authorization: `Bearer ${key}` } : {};
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function retryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

/** Provider-agnostic explanation for a non-2xx response. */
export function aiStatusHint(status: number, message?: string): string {
  const detail = message?.trim();
  if (status === 401 || status === 403) {
    return detail
      ? `API Key 无效或没有权限：${detail}`
      : "API Key 无效或没有权限，请检查密钥；本地模型可以留空";
  }
  if (status === 404) {
    return "接口地址不正确：请填写兼容 OpenAI 的地址，自托管服务通常以 /v1 结尾";
  }
  if (status === 429) return "请求过于频繁（429），稍后再试";
  if (status >= 500) return `模型服务暂时不可用（HTTP ${status}）`;
  return detail || `AI 请求失败（HTTP ${status}）`;
}

/** Turn undici/fetch failures into something actionable. */
export function aiNetworkHint(error: unknown): string | null {
  const cause = (error as { cause?: { code?: string } } | null)?.cause;
  const code = cause?.code ?? "";
  if (code === "ECONNREFUSED") {
    return "无法连接 AI 服务：地址或端口不对，本地服务可能未启动";
  }
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") {
    return "无法解析 AI 服务地址，请检查域名或网络";
  }
  if (code === "ETIMEDOUT") return "连接 AI 服务超时，请检查网络或服务状态";
  if (
    code.startsWith("CERT_") ||
    code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE" ||
    code === "DEPTH_ZERO_SELF_SIGNED_CERT"
  ) {
    return "TLS 证书校验失败，请检查服务证书";
  }
  const text = String((error as Error)?.message ?? "");
  if (/fetch failed|network/i.test(text)) {
    return "无法连接 AI 服务，请检查地址与网络";
  }
  return null;
}

export function aiTimeoutHint(timeoutMs: number, retried: boolean): string {
  const seconds = Math.round(timeoutMs / 1000);
  return `AI 请求超时（${seconds} 秒）${retried ? "，已自动重试 1 次" : ""}。可换更快的模型，或检查自托管服务的负载`;
}

type RequestOptions = {
  method?: "GET" | "POST";
  apiKey: string;
  body?: unknown;
  timeoutMs: number;
};

async function requestJson<T>(url: string, options: RequestOptions): Promise<T> {
  let lastError: Error | null = null;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs);
    try {
      const response = await fetch(safeOutboundUrl(url), {
        method: options.method ?? "POST",
        headers: {
          ...(options.body === undefined
            ? {}
            : { "content-type": "application/json" }),
          ...authHeaders(options.apiKey),
        },
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        redirect: "manual",
        signal: controller.signal,
      });
      const data = (await response.json().catch(() => ({}))) as T & {
        error?: { message?: string };
      };
      if (response.ok) return data;
      const hint = aiStatusHint(response.status, data.error?.message);
      if (retryableStatus(response.status) && attempt < MAX_ATTEMPTS) {
        lastError = new AIRequestError(hint);
        await sleep(RETRY_DELAY_MS * attempt);
        continue;
      }
      throw new AIRequestError(hint);
    } catch (error) {
      if (error instanceof AIRequestError) throw error;
      if ((error as Error)?.name === "AbortError") {
        const hint = aiTimeoutHint(options.timeoutMs, attempt > 1);
        if (attempt < MAX_ATTEMPTS) {
          lastError = new AIRequestError(hint);
          continue;
        }
        throw new AIRequestError(hint);
      }
      const hint = aiNetworkHint(error);
      if (!hint) throw error;
      const message = attempt > 1 ? `${hint}（已自动重试 1 次）` : hint;
      if (attempt < MAX_ATTEMPTS) {
        lastError = new AIRequestError(message);
        await sleep(RETRY_DELAY_MS * attempt);
        continue;
      }
      throw new AIRequestError(message);
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError ?? new AIRequestError("AI 请求失败");
}

export async function callAI(
  messages: AIMessage[],
  options: {
    maxTokens?: number;
    temperature?: number;
    ignoreEnabled?: boolean;
    allowEmpty?: boolean;
    accountId?: string;
  } = {},
): Promise<string> {
  const config = await readAIConfigAsync(options.accountId);
  if (!config.enabled && !options.ignoreEnabled) throw new Error("尚未启用 AI");
  const base = apiRoot(config.baseUrl);
  const data = await requestJson<CompletionData>(
    `${base}/chat/completions`,
    {
      apiKey: config.apiKey,
      timeoutMs: RESPONSE_TIMEOUT_MS,
      body: {
        model: config.model,
        messages,
        temperature: options.temperature ?? 0.4,
        max_tokens: options.maxTokens ?? 1200,
      },
    },
  );
  await recordAIUsageAsync(options.accountId, {
    calls: 1,
    promptTokens: data.usage?.prompt_tokens ?? 0,
    completionTokens: data.usage?.completion_tokens ?? 0,
  });
  const choice = data.choices?.[0];
  const text = choice?.message?.content?.trim();
  if (text) return text;
  if (options.allowEmpty) return "";
  if (choice?.message?.reasoning_content || choice?.finish_reason === "length") {
    throw new Error(
      "模型只返回了推理内容（token 用尽）。可以提高 max_tokens，或改用 deepseek-chat 这类非推理模型。",
    );
  }
  throw new Error("AI 没有返回内容");
}

export async function listAIModels(
  overrides: {
    baseUrl?: string;
    apiKey?: string;
    accountId?: string;
  } = {},
): Promise<string[]> {
  const config = await readAIConfigAsync(overrides.accountId);
  const key = overrides.apiKey?.trim() || config.apiKey;
  const root = apiRoot(overrides.baseUrl?.trim() || config.baseUrl);
  const data = await requestJson<{
    error?: { message?: string };
    data?: Array<{ id?: string }>;
  }>(`${root}/models`, {
    method: "GET",
    apiKey: key,
    timeoutMs: MODELS_TIMEOUT_MS,
  });
  const ids = (data.data ?? [])
    .map((item) => item.id ?? "")
    .filter(Boolean)
    .sort();
  if (ids.length === 0) throw new Error("接口没有返回模型列表");
  return ids;
}

export async function streamAI(
  messages: AIMessage[],
  options: { maxTokens?: number; temperature?: number; accountId?: string } = {},
): Promise<ReadableStream<Uint8Array>> {
  const config = await readAIConfigAsync(options.accountId);
  if (!config.enabled) throw new Error("尚未启用 AI");
  const base = apiRoot(config.baseUrl);
  const payload = {
    model: config.model,
    messages,
    temperature: options.temperature ?? 0.5,
    max_tokens: options.maxTokens ?? 2048,
    stream: true,
  };
  let response: Response | null = null;
  let lastError: Error | null = null;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), RESPONSE_TIMEOUT_MS);
    try {
      response = await fetch(safeOutboundUrl(`${base}/chat/completions`), {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...authHeaders(config.apiKey),
        },
        body: JSON.stringify(payload),
        redirect: "manual",
        signal: controller.signal,
      });
    } catch (error) {
      clearTimeout(timer);
      if ((error as Error)?.name === "AbortError") {
        const hint = aiTimeoutHint(RESPONSE_TIMEOUT_MS, attempt > 1);
        if (attempt < MAX_ATTEMPTS) {
          lastError = new AIRequestError(hint);
          continue;
        }
        throw new AIRequestError(hint);
      }
      const hint = aiNetworkHint(error);
      if (!hint) throw error;
      if (attempt < MAX_ATTEMPTS) {
        lastError = new AIRequestError(hint);
        await sleep(RETRY_DELAY_MS * attempt);
        continue;
      }
      throw new AIRequestError(`${hint}（已自动重试 1 次）`);
    }
    clearTimeout(timer);
    break;
  }
  if (!response) throw lastError ?? new AIRequestError("AI 请求失败");
  if (!response.ok || !response.body) {
    const data = (await response.json().catch(() => ({}))) as {
      error?: { message?: string };
    };
    throw new AIRequestError(
      aiStatusHint(response.status, data.error?.message),
    );
  }
  await recordAIUsageAsync(options.accountId, { calls: 1 });
  return response.body;
}

export async function readAIConfigAsync(
  accountId?: string,
): Promise<AIConfig> {
  if (accountId) {
    const scoped = await getAccountSettingAsync(accountId, KEY);
    if (scoped) {
      try {
        return decodeConfig({
          ...DEFAULT_CONFIG,
          ...(JSON.parse(scoped) as Partial<AIConfig>),
        });
      } catch {
        /* fall through */
      }
    }
    return { ...DEFAULT_CONFIG };
  }
  const row = await getAsyncDbAdapter().get<{ value?: string }>(
    "SELECT value FROM meta WHERE key = ?",
    [KEY],
  );
  if (!row?.value) return { ...DEFAULT_CONFIG };
  try {
    return decodeConfig({
      ...DEFAULT_CONFIG,
      ...(JSON.parse(row.value) as Partial<AIConfig>),
    });
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export async function publicAIConfigAsync(accountId?: string) {
  const config = await readAIConfigAsync(accountId);
  return {
    enabled: config.enabled,
    baseUrl: config.baseUrl,
    model: config.model,
    hasKey: Boolean(config.apiKey),
  };
}

export async function saveAIConfigAsync(
  patch: Partial<AIConfig>,
  accountId?: string,
): Promise<AIConfig> {
  const current = await readAIConfigAsync(accountId);
  const next: AIConfig = {
    ...current,
    ...patch,
    apiKey:
      patch.apiKey === undefined || patch.apiKey === ""
        ? current.apiKey
        : patch.apiKey,
  };
  const stored = encodeConfig(next);
  if (accountId) {
    await setAccountSettingAsync(accountId, KEY, JSON.stringify(stored));
    return next;
  }
  await getAsyncDbAdapter().run(
    "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [KEY, JSON.stringify(stored)],
  );
  return next;
}

export async function clearAIConfigAsync(
  accountId?: string,
): Promise<void> {
  if (accountId) {
    await setAccountSettingAsync(accountId, KEY, JSON.stringify(DEFAULT_CONFIG));
    return;
  }
  await getAsyncDbAdapter().run("DELETE FROM meta WHERE key = ?", [KEY]);
}

export type AIUsageDay = {
  date: string;
  calls: number;
  promptTokens: number;
  completionTokens: number;
};

export type AIUsageSummary = {
  today: AIUsageDay;
  days: AIUsageDay[];
  week: Omit<AIUsageDay, "date">;
};

type UsageBucket = Omit<AIUsageDay, "date">;
type UsageRecord = { days: Record<string, UsageBucket>; updatedAt: string };

function emptyBucket(): UsageBucket {
  return { calls: 0, promptTokens: 0, completionTokens: 0 };
}

function shiftDay(day: string, offset: number): string {
  const [year, month, date] = day.split("-").map(Number);
  const shifted = new Date(year, month - 1, date + offset);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${shifted.getFullYear()}-${pad(shifted.getMonth() + 1)}-${pad(shifted.getDate())}`;
}

function localDay(offset = 0): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return shiftDay(
    `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    offset,
  );
}

export function parseUsageRecord(raw: string | null): UsageRecord {
  if (!raw) return { days: {}, updatedAt: "" };
  try {
    const parsed = JSON.parse(raw) as Partial<UsageRecord>;
    const days: Record<string, UsageBucket> = {};
    for (const [date, bucket] of Object.entries(parsed.days ?? {})) {
      if (!bucket || typeof bucket !== "object") continue;
      days[date] = {
        calls: Number(bucket.calls) || 0,
        promptTokens: Number(bucket.promptTokens) || 0,
        completionTokens: Number(bucket.completionTokens) || 0,
      };
    }
    return { days, updatedAt: String(parsed.updatedAt ?? "") };
  } catch {
    return { days: {}, updatedAt: "" };
  }
}

export function summarizeAIUsage(
  record: UsageRecord,
  today = localDay(),
  windowDays = 7,
): AIUsageSummary {
  const days: AIUsageDay[] = [];
  const week = emptyBucket();
  for (let i = windowDays - 1; i >= 0; i--) {
    const date = shiftDay(today, -i);
    const bucket = { ...emptyBucket(), ...(record.days[date] ?? {}) };
    days.push({ date, ...bucket });
    week.calls += bucket.calls;
    week.promptTokens += bucket.promptTokens;
    week.completionTokens += bucket.completionTokens;
  }
  const todayBucket = days.find((day) => day.date === today) ?? {
    date: today,
    ...emptyBucket(),
  };
  return { today: todayBucket, days, week };
}

async function recordAIUsageAsync(
  accountId: string | undefined,
  delta: { calls?: number; promptTokens?: number; completionTokens?: number },
): Promise<void> {
  if (!accountId) return;
  try {
    const record = parseUsageRecord(await getAccountSettingAsync(accountId, USAGE_KEY));
    const today = localDay();
    const bucket = record.days[today] ?? emptyBucket();
    bucket.calls += delta.calls ?? 0;
    bucket.promptTokens += delta.promptTokens ?? 0;
    bucket.completionTokens += delta.completionTokens ?? 0;
    record.days[today] = bucket;
    for (const date of Object.keys(record.days)) {
      if (date < localDay(-(USAGE_KEEP_DAYS - 1))) delete record.days[date];
    }
    record.updatedAt = new Date().toISOString();
    await setAccountSettingAsync(accountId, USAGE_KEY, JSON.stringify(record));
  } catch {
    /* usage data must never break a request */
  }
}

export async function readAIUsageAsync(
  accountId?: string,
): Promise<AIUsageSummary> {
  if (!accountId) return summarizeAIUsage({ days: {}, updatedAt: "" });
  const raw = await getAccountSettingAsync(accountId, USAGE_KEY);
  return summarizeAIUsage(parseUsageRecord(raw));
}
