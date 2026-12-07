"use client";

import { useEffect, useState } from "react";
import { Select, Toggle } from "@/components/ui/controls";
import { useConfirm } from "@/components/ui/confirm";
import { AI_PRESETS, presetForBaseUrl } from "@/lib/ai-presets";
import { cn } from "@/lib/utils";

type AIConfig = {
  enabled: boolean;
  baseUrl: string;
  model: string;
  hasKey: boolean;
};

type UsageDay = {
  date: string;
  calls: number;
  promptTokens: number;
  completionTokens: number;
};

type UsageSummary = {
  today: UsageDay;
  days: UsageDay[];
  week: Omit<UsageDay, "date">;
};

export function AISettings() {
  const confirm = useConfirm();
  const [config, setConfig] = useState<AIConfig>({
    enabled: false,
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
    hasKey: false,
  });
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const activePreset = presetForBaseUrl(config.baseUrl);

  async function refreshUsage() {
    try {
      const response = await fetch("/api/ai/usage");
      const data = (await response.json()) as UsageSummary & { error?: string };
      if (response.ok && data.today) setUsage(data);
    } catch {
      /* usage is informational only */
    }
  }

  async function loadModels(baseUrl = config.baseUrl, key = "") {
    setLoadingModels(true);
    setModelError(null);
    try {
      const response = await fetch("/api/ai/models", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ baseUrl, apiKey: key }),
      });
      const data = (await response.json()) as {
        models?: string[];
        error?: string;
      };
      if (!response.ok || !data.models) {
        throw new Error(data.error ?? "获取模型失败");
      }
      setModels(data.models);
      if (!data.models.includes(config.model) && data.models[0]) {
        setConfig((prev) => ({ ...prev, model: data.models![0] }));
      }
    } catch (error) {
      setModelError((error as Error).message);
    } finally {
      setLoadingModels(false);
    }
  }

  useEffect(() => {
    void refreshUsage();
    fetch("/api/ai/config")
      .then((response) => response.json())
      .then((data: { config?: AIConfig }) => {
        if (data.config) {
          setConfig(data.config);
          if (data.config.hasKey) void loadModels(data.config.baseUrl);
        }
      })
      .catch(() => setMessage("读取 AI 配置失败"));
  }, []);

  async function save() {
    setBusy(true);
    setMessage(null);
    setTestResult(null);
    try {
      const response = await fetch("/api/ai/config", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          enabled: config.enabled,
          baseUrl: config.baseUrl,
          model: config.model,
          apiKey,
        }),
      });
      const data = (await response.json()) as { config?: AIConfig; error?: string };
      if (!response.ok || !data.config) throw new Error(data.error ?? "保存失败");
      setConfig(data.config);
      setApiKey("");
      setMessage("已保存");
      void refreshUsage();
      if (data.config.hasKey) {
        setModels([]);
        void loadModels(data.config.baseUrl, apiKey);
      }
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setTesting(true);
    setTestResult(null);
    try {
      const response = await fetch("/api/ai/test", { method: "POST" });
      const data = (await response.json()) as { text?: string; error?: string };
      if (!response.ok) throw new Error(data.error ?? "连接失败");
      setTestResult(`连接成功：${data.text ?? "OK"}`);
    } catch (error) {
      setTestResult(`连接失败：${(error as Error).message}`);
    } finally {
      setTesting(false);
      void refreshUsage();
    }
  }

  async function clear() {
    const ok = await confirm({
      title: "清除 AI 配置",
      description: "清除已保存的 API 地址、模型与密钥？",
      confirmLabel: "清除",
      danger: true,
    });
    if (!ok) return;
    await fetch("/api/ai/config", { method: "DELETE" });
    setConfig({
      enabled: false,
      baseUrl: "https://api.openai.com/v1",
      model: "gpt-4o-mini",
      hasKey: false,
    });
    setApiKey("");
    setMessage("已清除");
  }

  return (
    <div className="space-y-4 pt-4">
      <div className="rounded-[var(--lm-radius-card)] border border-line p-4">
        <div className="flex items-start justify-between gap-6">
          <div>
            <p className="text-[13.5px] font-medium text-ink">启用 AI</p>
            <p className="mt-0.5 text-[12px] leading-relaxed text-faint">
              用于每日回顾总结等能力；内容只发送到你配置的接口。
            </p>
          </div>
          <Toggle
            label="启用 AI"
            checked={config.enabled}
            onChange={(enabled) => setConfig((prev) => ({ ...prev, enabled }))}
          />
        </div>

        <div className="mt-4 grid gap-3 border-t border-line pt-4">
          <div className="flex flex-col gap-1">
            <span className="text-[11.5px] text-faint">服务商</span>
            <Select
              value={activePreset?.id ?? "custom"}
              fullWidth
              ariaLabel="AI 服务商"
              options={[
                ...AI_PRESETS.map((preset) => ({
                  value: preset.id,
                  label: preset.label,
                })),
                { value: "custom", label: "自定义" },
              ]}
              onChange={(value) => {
                const preset = AI_PRESETS.find((item) => item.id === value);
                if (!preset) return;
                setConfig((prev) => ({
                  ...prev,
                  baseUrl: preset.baseUrl,
                  model: preset.model,
                }));
                setModels([]);
                setModelError(null);
                setTestResult(null);
              }}
            />
            {activePreset?.note && (
              <span className="text-[11px] text-faint">{activePreset.note}</span>
            )}
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] text-faint">API 地址</span>
            <input
              value={config.baseUrl}
              onChange={(event) =>
                setConfig((prev) => ({ ...prev, baseUrl: event.target.value }))
              }
              placeholder="https://api.openai.com/v1"
              className="lm-field h-8 w-full px-2.5 text-[12.5px] outline-none"
            />
          </label>
          <div className="flex flex-col gap-1">
            <span className="text-[11.5px] text-faint">模型</span>
            <div className="flex items-center gap-2">
              {models.length > 0 ? (
                <Select
                  value={config.model}
                  fullWidth
                  className="min-w-0 flex-1"
                  ariaLabel="AI 模型"
                  options={(models.includes(config.model)
                    ? models
                    : [config.model, ...models]
                  ).map((model) => ({ value: model, label: model }))}
                  onChange={(value) =>
                    setConfig((prev) => ({ ...prev, model: value }))
                  }
                />
              ) : (
                <input
                  value={config.model}
                  onChange={(event) =>
                    setConfig((prev) => ({ ...prev, model: event.target.value }))
                  }
                  placeholder="deepseek-chat"
                  className="lm-field h-8 min-w-0 flex-1 px-2.5 text-[12.5px] outline-none"
                />
              )}
              <button
                type="button"
                onClick={() => void loadModels()}
                disabled={loadingModels || !config.baseUrl.trim()}
                className="lm-btn-secondary shrink-0 transition-colors disabled:opacity-40"
              >
                {loadingModels ? "获取中…" : "获取模型"}
              </button>
            </div>
            {modelError && (
              <span className="text-[11px] text-danger">{modelError}</span>
            )}
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] text-faint">
              API Key{activePreset?.keyOptional ? "（本地模型可留空）" : ""}
            </span>
            <input
              type="password"
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
              placeholder={
                config.hasKey
                  ? "已保存，留空保持不变"
                  : activePreset?.keyOptional
                    ? "本地模型可留空"
                    : "sk-..."
              }
              className="lm-field h-8 w-full px-2.5 text-[12.5px] outline-none placeholder:text-faint"
            />
          </label>
        </div>

        {testResult && (
          <p
            className={cn(
              "mt-3 text-[11.5px] leading-relaxed",
              testResult.startsWith("连接成功")
                ? "text-accent"
                : "text-danger",
            )}
          >
            {testResult}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          {message && (
            <span className="mr-auto text-[11.5px] text-faint">{message}</span>
          )}
          <button
            type="button"
            onClick={clear}
            className="h-8 rounded-[var(--lm-radius-control)] px-2.5 text-[12px] text-faint transition-colors hover:bg-hover hover:text-danger"
          >
            清除
          </button>
          <button
            type="button"
            onClick={test}
            disabled={testing || !config.baseUrl.trim()}
            className="lm-btn-secondary transition-colors disabled:opacity-40"
          >
            {testing ? "测试中…" : "测试连接"}
          </button>
          <button
            type="button"
            onClick={save}
            disabled={busy}
            className="h-8 rounded-[var(--lm-radius-control)] lm-btn-accent px-3.5 text-[12.5px] font-medium transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            保存
          </button>
        </div>
      </div>

      <div className="rounded-[var(--lm-radius-card)] border border-line p-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[13.5px] font-medium text-ink">用量</p>
          <span className="text-[11px] text-faint">仅统计本账号</span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <UsageMetric label="今日请求" value={usage?.today.calls ?? 0} />
          <UsageMetric
            label="今日 tokens"
            value={
              (usage?.today.promptTokens ?? 0) +
              (usage?.today.completionTokens ?? 0)
            }
          />
          <UsageMetric label="近 7 天请求" value={usage?.week.calls ?? 0} />
          <UsageMetric
            label="近 7 天 tokens"
            value={
              (usage?.week.promptTokens ?? 0) +
              (usage?.week.completionTokens ?? 0)
            }
          />
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-faint">
          tokens 取服务商返回的 usage；流式问答按次计入，不计 tokens。
        </p>
      </div>

      <p className="text-[11px] leading-relaxed text-faint">
        接口需兼容 OpenAI 的 <code>/chat/completions</code>。可用上方服务商预设；Ollama、LM
        Studio 等本地服务填以 <code>/v1</code> 结尾的地址，API Key
        可留空。API Key 只保存在本机数据库，返回给前端时会隐藏。
      </p>
    </div>
  );
}

function UsageMetric({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="text-[11.5px] text-faint">{label}</p>
      <p className="mt-1 text-[15px] font-medium tabular-nums text-ink">
        {value.toLocaleString("zh-CN")}
      </p>
    </div>
  );
}
