export type MermaidTheme = "light" | "dark";

export const MERMAID_MAX_CODE = 50000;

export const DEFAULT_MERMAID_CODE = `flowchart TD
  A[开始] --> B{是否满足条件？}
  B -->|是| C[执行操作]
  B -->|否| D[结束]`;

type MermaidApi = {
  initialize: (config: Record<string, unknown>) => void;
  parse: (text: string) => Promise<unknown>;
  render: (id: string, text: string) => Promise<{ svg: string }>;
};

const CACHE_LIMIT = 40;
const cache = new Map<string, string>();

let loading: Promise<MermaidApi> | null = null;
let loaded: MermaidApi | null = null;
let initializedTheme: MermaidTheme | null = null;
let sequence = 0;
let chain: Promise<unknown> = Promise.resolve();

function load(): Promise<MermaidApi> {
  if (loaded) return Promise.resolve(loaded);
  if (!loading) {
    loading = import("mermaid").then((mod) => {
      const api = ((mod as { default?: MermaidApi }).default ??
        mod) as MermaidApi;
      loaded = api;
      return api;
    });
  }
  return loading;
}

function serialize<T>(task: () => Promise<T>): Promise<T> {
  const run = chain.then(task, task);
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function cleanup(id: string) {
  for (const node of [document.getElementById(id), document.getElementById(`d${id}`)]) {
    node?.remove();
  }
}

function initialize(api: MermaidApi, theme: MermaidTheme) {
  if (initializedTheme === theme) return;
  api.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: theme === "dark" ? "dark" : "default",
    fontFamily:
      'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
    flowchart: { htmlLabels: false, useMaxWidth: true },
    sequence: { useMaxWidth: true },
    gantt: { useMaxWidth: true },
    class: { useMaxWidth: true },
    state: { useMaxWidth: true },
  });
  initializedTheme = theme;
}

export async function renderMermaid(
  code: string,
  theme: MermaidTheme,
): Promise<string> {
  const key = `${theme}\n${code}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const api = await load();
  return serialize(async () => {
    const again = cache.get(key);
    if (again) return again;
    initialize(api, theme);
    sequence += 1;
    const id = `mmd-${Date.now().toString(36)}-${sequence}`;
    await api.parse(code);
    let svg: string;
    try {
      ({ svg } = await api.render(id, code));
    } catch (error) {
      cleanup(id);
      throw error;
    }
    cache.set(key, svg);
    if (cache.size > CACHE_LIMIT) {
      const oldest = cache.keys().next().value;
      if (oldest) cache.delete(oldest);
    }
    return svg;
  });
}

export function mermaidErrorMessage(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error ?? "");
  const line =
    text
      .split("\n")
      .map((item) => item.trim())
      .find(Boolean) ?? "无法解析这段 Mermaid 源码";
  return line.length > 180 ? `${line.slice(0, 180)}…` : line;
}
