"use client";

import { useEffect, useState } from "react";
import { CalendarDays } from "@/components/ui/icons";
import { ProBadge } from "@/components/ui/pro-badge";

type Config = { enabled: boolean; hasKey: boolean; model: string };

export function ReviewWeekly() {
  const [config, setConfig] = useState<Config | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/ai/config")
      .then((response) => response.json())
      .then((data: { config?: Config }) => {
        if (data.config) setConfig(data.config);
      })
      .catch(() => setError("读取 AI 配置失败"));
  }, []);

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/ai/weekly", { method: "POST" });
      const data = (await response.json()) as {
        text?: string;
        error?: string;
      };
      if (!response.ok || !data.text) {
        throw new Error(data.error ?? "本周回顾生成失败");
      }
      setText(data.text);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const configured = Boolean(config?.enabled && config?.hasKey);

  return (
    <section className="mt-4 rounded-[var(--lm-radius-card)] border border-line px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">
          <CalendarDays size={14} />
          本周回顾
          <ProBadge />
        </div>
        {configured && (
          <button
            type="button"
            onClick={generate}
            disabled={busy}
            className="h-7 rounded-[var(--lm-radius-control)] border border-line px-2.5 text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
          >
            {busy ? "生成中…" : text ? "重新生成" : "生成本周回顾"}
          </button>
        )}
      </div>
      {config && !configured && (
        <p className="mt-3 text-[12px] leading-relaxed text-faint">
          配置 AI 后，可以根据最近 7 天的页面生成一份周回顾。
        </p>
      )}
      {configured && !text && !busy && (
        <p className="mt-3 text-[12px] leading-relaxed text-faint">
          使用 {config?.model} 总结最近 7 天的主题与下周值得继续的事。
        </p>
      )}
      {text && (
        <p className="mt-3 whitespace-pre-wrap text-[13px] leading-[1.8] text-muted">
          {text}
        </p>
      )}
      {error && (
        <p className="mt-3 text-[11.5px] leading-relaxed text-danger">{error}</p>
      )}
    </section>
  );
}
