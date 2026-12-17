"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "@/components/ui/icons";
import { ProBadge } from "@/components/ui/pro-badge";

type Config = { enabled: boolean; hasKey: boolean; model: string };

export function ReviewAI() {
  const [config, setConfig] = useState<Config | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [weekly, setWeekly] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/ai/config")
      .then((response) => response.json())
      .then((data: { config?: Config }) => {
        if (data.config) setConfig(data.config);
      })
      .catch(() => setError("读取 AI 配置失败"));
  }, []);

  async function generate(nextWeekly: boolean) {
    setBusy(true);
    setError(null);
    setSaved(false);
    setWeekly(nextWeekly);
    try {
      const response = await fetch(
        nextWeekly ? "/api/ai/weekly" : "/api/ai/review",
        { method: "POST" },
      );
      const data = (await response.json()) as { text?: string; error?: string };
      if (!response.ok || !data.text) {
        throw new Error(data.error ?? "AI 回顾失败");
      }
      setText(data.text);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function saveToInbox() {
    if (!text) return;
    await fetch("/api/inbox", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ content: text }),
    });
    setSaved(true);
  }

  const configured = Boolean(config?.enabled && config?.hasKey);

  return (
    <section className="mt-8 rounded-[var(--lm-radius-card)] border border-line px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">
          <Sparkles size={14} />
          AI 回顾
          <ProBadge />
        </div>
        {configured && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void generate(false)}
              disabled={busy}
              className="h-7 rounded-[var(--lm-radius-control)] border border-line px-2.5 text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
            >
              {busy && !weekly ? "生成中…" : "今日回顾"}
            </button>
            <button
              type="button"
              onClick={() => void generate(true)}
              disabled={busy}
              className="h-7 rounded-[var(--lm-radius-control)] border border-line px-2.5 text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
            >
              {busy && weekly ? "生成中…" : "本周回顾"}
            </button>
          </div>
        )}
      </div>

      {!config && !error && (
        <p className="mt-3 text-[12px] text-faint">读取配置中…</p>
      )}

      {config && !configured && (
        <p className="mt-3 text-[12px] leading-relaxed text-faint">
          还没有配置 AI。到 设置 → AI 填入兼容 OpenAI 的接口、模型和 API Key
          后，这里会根据今天的内容生成一段回顾。
        </p>
      )}

      {configured && !text && !busy && (
        <p className="mt-3 text-[12px] leading-relaxed text-faint">
          使用 {config?.model} 总结今天或本周的内容。
        </p>
      )}

      {text && (
        <>
          <p className="mt-3 whitespace-pre-wrap text-[13px] leading-[1.8] text-muted">
            {text}
          </p>
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              onClick={() => void saveToInbox()}
              className="h-7 rounded-[var(--lm-radius-control)] border border-line px-2.5 text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-ink"
            >
              {saved ? "已存入收集箱" : "存入收集箱"}
            </button>
          </div>
        </>
      )}

      {error && (
        <p className="mt-3 text-[11.5px] leading-relaxed text-danger">{error}</p>
      )}
    </section>
  );
}
