"use client";

import { useEffect, useState } from "react";
import { useConfirm } from "@/components/ui/confirm";

export function VersionMaintenance() {
  const confirm = useConfirm();
  const [stats, setStats] = useState<{ count: number; bytes: number } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function load() {
    const response = await fetch("/api/versions/prune");
    if (response.ok) {
      setStats((await response.json()) as { count: number; bytes: number });
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function prune() {
    const ok = await confirm({
      title: "清理历史版本",
      description:
        "每页只保留最近 20 个版本，并删除 90 天前的版本。此操作无法撤销。",
      confirmLabel: "清理",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/versions/prune", { method: "POST" });
      const data = (await response.json()) as {
        deleted?: number;
        count?: number;
        bytes?: number;
        error?: string;
      };
      if (!response.ok) throw new Error(data.error ?? "清理失败");
      setStats({ count: data.count ?? 0, bytes: data.bytes ?? 0 });
      setMessage(`已清理 ${data.deleted ?? 0} 个旧版本`);
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2.5 border-b border-line py-3.5 last:border-0 md:flex-row md:items-center md:justify-between md:gap-10">
      <div>
        <p className="text-[14px] font-medium text-ink">历史版本</p>
        <p className="mt-0.5 text-[12px] leading-relaxed text-faint">
          {stats
            ? `${stats.count} 个版本 · ${(stats.bytes / 1024 / 1024).toFixed(1)} MB`
            : "读取中…"}
          ；每页保留最近 20 个，删除 90 天前版本。
        </p>
        {message && <p className="mt-1 text-[11.5px] text-muted">{message}</p>}
      </div>
      <button
        type="button"
        disabled={busy || !stats}
        onClick={() => void prune()}
        className="h-8 shrink-0 whitespace-nowrap rounded-[var(--lm-radius-control)] border border-line px-3 text-[12.5px] text-ink transition-colors hover:bg-hover disabled:opacity-50"
      >
        {busy ? "清理中…" : "清理旧版本"}
      </button>
    </div>
  );
}
