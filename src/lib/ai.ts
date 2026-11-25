import { getDb } from "@/lib/db";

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

export function readAIConfig(): AIConfig {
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

export async function callAI(
  messages: AIMessage[],
  options: { maxTokens?: number; temperature?: number } = {},
): Promise<string> {
  const config = readAIConfig();
  if (!config.enabled) throw new Error("尚未启用 AI");
  if (!config.apiKey) throw new Error("尚未配置 API Key");
  const base = config.baseUrl.replace(/\/+$/, "");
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
        max_tokens: options.maxTokens ?? 500,
      }),
      signal: controller.signal,
    });
    const data = (await response.json().catch(() => ({}))) as {
      error?: { message?: string };
      choices?: Array<{ message?: { content?: string } }>;
    };
    if (!response.ok) {
      throw new Error(data.error?.message ?? `AI 请求失败（${response.status}）`);
    }
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error("AI 没有返回内容");
    return text;
  } finally {
    clearTimeout(timer);
  }
}
