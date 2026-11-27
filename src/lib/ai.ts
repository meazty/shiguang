import { getDb } from "@/lib/db";
import { getAccountSetting, getAccountSettingAsync, setAccountSetting, setAccountSettingAsync } from "@/lib/account-settings";
import { getAsyncDbAdapter } from "@/lib/db/client";

export type AIConfig = {
  enabled: boolean;
  baseUrl: string;
  model: string;
  apiKey: string;
};

const KEY = "ai_config";

const DEFAULT_CONFIG: AIConfig = {
  enabled: false,
  baseUrl: "https://api.openai.com/v1",
  model: "gpt-4o-mini",
  apiKey: "",
};

export function readAIConfig(accountId?: string): AIConfig {
  if (accountId) {
    const scoped = getAccountSetting(accountId, KEY);
    if (scoped) {
      try {
        return { ...DEFAULT_CONFIG, ...(JSON.parse(scoped) as Partial<AIConfig>) };
      } catch {
        /* fall through */
      }
    }
  }
  try {
    const row = getDb()
      .prepare("SELECT value FROM meta WHERE key = ?")
      .get(KEY) as { value?: string } | undefined;
    if (!row?.value) return { ...DEFAULT_CONFIG };
    return { ...DEFAULT_CONFIG, ...(JSON.parse(row.value) as Partial<AIConfig>) };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function publicAIConfig() {
  const config = readAIConfig();
  return {
    enabled: config.enabled,
    baseUrl: config.baseUrl,
    model: config.model,
    hasKey: Boolean(config.apiKey),
  };
}

export function saveAIConfig(patch: Partial<AIConfig>): AIConfig {
  const current = readAIConfig();
  const next: AIConfig = {
    ...current,
    ...patch,
    apiKey:
      patch.apiKey === undefined || patch.apiKey === ""
        ? current.apiKey
        : patch.apiKey,
  };
  getDb()
    .prepare(
      "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    )
    .run(KEY, JSON.stringify(next));
  return next;
}

export function clearAIConfig(): void {
  getDb().prepare("DELETE FROM meta WHERE key = ?").run(KEY);
}

export type AIMessage = { role: "system" | "user" | "assistant"; content: string };

function apiRoot(baseUrl: string): string {
  return baseUrl
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/chat\/completions$/i, "");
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
  if (!config.apiKey) throw new Error("尚未配置 API Key");
  const base = apiRoot(config.baseUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);
  try {
    const response = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: options.temperature ?? 0.4,
        max_tokens: options.maxTokens ?? 1200,
      }),
      signal: controller.signal,
    });
    const data = (await response.json().catch(() => ({}))) as {
      error?: { message?: string };
      choices?: Array<{
        finish_reason?: string;
        message?: { content?: string; reasoning_content?: string };
      }>;
    };
    if (!response.ok) {
      throw new Error(data.error?.message ?? `AI 请求失败（${response.status}）`);
    }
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
  } finally {
    clearTimeout(timer);
  }
}
export async function listAIModels(overrides: {
  baseUrl?: string;
  apiKey?: string;
} = {}): Promise<string[]> {
  const config = readAIConfig();
  const key = overrides.apiKey?.trim() || config.apiKey;
  if (!key) throw new Error("尚未配置 API Key");
  const root = apiRoot(overrides.baseUrl?.trim() || config.baseUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    const response = await fetch(`${root}/models`, {
      headers: { authorization: `Bearer ${key}` },
      signal: controller.signal,
    });
    const data = (await response.json().catch(() => ({}))) as {
      error?: { message?: string };
      data?: Array<{ id?: string }>;
    };
    if (!response.ok) {
      throw new Error(
        data.error?.message ?? `获取模型失败（${response.status}）`,
      );
    }
    const ids = (data.data ?? [])
      .map((item) => item.id ?? "")
      .filter(Boolean)
      .sort();
    if (ids.length === 0) throw new Error("接口没有返回模型列表");
    return ids;
  } finally {
    clearTimeout(timer);
  }
}
export async function streamAI(
  messages: AIMessage[],
  options: { maxTokens?: number; temperature?: number; accountId?: string } = {},
): Promise<ReadableStream<Uint8Array>> {
  const config = await readAIConfigAsync(options.accountId);
  if (!config.enabled) throw new Error("尚未启用 AI");
  if (!config.apiKey) throw new Error("尚未配置 API Key");
  const base = apiRoot(config.baseUrl);
  const response = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      messages,
      temperature: options.temperature ?? 0.5,
      max_tokens: options.maxTokens ?? 2048,
      stream: true,
    }),
  });
  if (!response.ok || !response.body) {
    const data = (await response.json().catch(() => ({}))) as {
      error?: { message?: string };
    };
    throw new Error(
      data.error?.message ?? `AI 请求失败（${response.status}）`,
    );
  }
  return response.body;
}
export async function readAIConfigAsync(
  accountId?: string,
): Promise<AIConfig> {
  if (accountId) {
    const scoped = await getAccountSettingAsync(accountId, KEY);
    if (scoped) {
      try {
        return {
          ...DEFAULT_CONFIG,
          ...(JSON.parse(scoped) as Partial<AIConfig>),
        };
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
    return {
      ...DEFAULT_CONFIG,
      ...(JSON.parse(row.value) as Partial<AIConfig>),
    };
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
  if (accountId) {
    await setAccountSettingAsync(accountId, KEY, JSON.stringify(next));
    return next;
  }
  await getAsyncDbAdapter().run(
    "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [KEY, JSON.stringify(next)],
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