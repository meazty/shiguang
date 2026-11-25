"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

type AIConfig = {
  enabled: boolean;
  baseUrl: string;
  model: string;
  hasKey: boolean;
};

export function AISettings() {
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

  useEffect(() => {
    fetch("/api/ai/config")
      .then((response) => response.json())
      .then((data: { config?: AIConfig }) => {
        if (data.config) setConfig(data.config);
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
    if (!window.confirm("清除已保存的 AI 配置？")) return;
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
          <button
            type="button"
            role="switch"
            aria-checked={config.enabled}
            onClick={() => setConfig((prev) => ({ ...prev, enabled: !prev.enabled }))}
            className={cn(
              "relative h-5 w-9 shrink-0 rounded-full transition-colors",
              config.enabled ? "bg-accent" : "bg-line-strong",
            )}
          >
            <span
              className={cn(
                "absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform",
                config.enabled ? "translate-x-[18px]" : "translate-x-0.5",
              )}
            />
          </button>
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
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] text-faint">模型</span>
            <input
              value={config.model}
              onChange={(event) =>
                setConfig((prev) => ({ ...prev, model: event.target.value }))
              }
              placeholder="gpt-4o-mini"
              className="lm-field h-8 w-full px-2.5 text-[12.5px] outline-none"
            />
          </label>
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

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          {message && <span className="mr-auto text-[11.5px] text-faint">{message}</span>}
          {testResult && (
            <span
              className={cn(
                "mr-auto max-w-[260px] truncate text-[11.5px]",
                testResult.startsWith("连接成功") ? "text-accent" : "text-danger",
              )}
              title={testResult}
            >
              {testResult}
            </span>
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
        接口需兼容 OpenAI 的 <code>/chat/completions</code>。API Key
        只保存在本机数据库，返回给前端时会隐藏；测试连接会发送一条极短的 ping。
      </p>
    </div>
  );
}
