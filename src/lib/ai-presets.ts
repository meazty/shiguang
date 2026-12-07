export type AIPreset = {
  id: string;
  label: string;
  baseUrl: string;
  model: string;
  keyOptional?: boolean;
  note?: string;
};

export const AI_PRESETS: AIPreset[] = [
  {
    id: "openai",
    label: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    baseUrl: "https://api.deepseek.com",
    model: "deepseek-chat",
  },
  {
    id: "ollama",
    label: "Ollama（本地）",
    baseUrl: "http://localhost:11434/v1",
    model: "qwen2.5:7b",
    keyOptional: true,
    note: "本地服务，API Key 可留空",
  },
  {
    id: "lmstudio",
    label: "LM Studio（本地）",
    baseUrl: "http://localhost:1234/v1",
    model: "local-model",
    keyOptional: true,
    note: "本地服务，API Key 可留空",
  },
];

function normalizeBaseUrl(value: string): string {
  return value
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/chat\/completions$/i, "")
    .toLowerCase();
}

export function presetForBaseUrl(baseUrl: string): AIPreset | null {
  const target = normalizeBaseUrl(baseUrl);
  return (
    AI_PRESETS.find((preset) => normalizeBaseUrl(preset.baseUrl) === target) ??
    null
  );
}
