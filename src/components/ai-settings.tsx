"use client";

import { useEffect, useState } from "react";
import { Toggle } from "@/components/ui/controls";
import { useConfirm } from "@/components/ui/confirm";
import { cn } from "@/lib/utils";

type AIConfig = {
  enabled: boolean;
  baseUrl: string;
  model: string;
  hasKey: boolean;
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
                <select
                  value={config.model}
                  onChange={(event) =>
                    setConfig((prev) => ({ ...prev, model: event.target.value }))
                  }
                  className="lm-field h-8 min-w-0 flex-1 px-2 text-[12.5px] outline-none"
                >
                  {(models.includes(config.model)
                    ? models
                    : [config.model, ...models]
                  ).map((model) => (
                    <option key={model} value={model}>
                      {model}
                    </option>
                  ))}
                </select>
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
                disabled={loadingModels || !config.hasKey}
                className="h-8 shrink-0 rounded-[var(--lm-radius-control)] border border-line px-2.5 text-[11.5px] text-muted transition-colors hover:bg-hover disabled:opacity-40"
              >
                {loadingModels ? "获取中…" : "获取模型"}
              </button>
            </div>
            {modelError && (
              <span className="text-[11px] text-danger">{modelError}</span>
            )}
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] text-faint">API Key</span>
            <input
              type="password"
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
              placeholder={config.hasKey ? "已保存，留空保持不变" : "sk-..."}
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
            disabled={testing || !config.hasKey}
            className="h-8 rounded-[var(--lm-radius-control)] border border-line px-3 text-[12.5px] text-muted transition-colors hover:bg-hover disabled:opacity-40"
          >
            {testing ? "测试中…" : "测试连接"}
          </button>
          <button
            type="button"
            onClick={save}
            disabled={busy}
            className="h-8 rounded-[var(--lm-radius-control)] bg-ink px-3.5 text-[12.5px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            保存
          </button>
        </div>
      </div>

      <p className="text-[11px] leading-relaxed text-faint">
        接口需兼容 OpenAI 的 <code>/chat/completions</code>。DeepSeek
        可填 <code>https://api.deepseek.com</code>，模型 <code>deepseek-chat</code>。API
        Key 只保存在本机数据库，返回给前端时会隐藏。
      </p>
    </div>
  );
}
