"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowCounterClockwise,
  Download,
  History,
  Upload,
} from "@/components/ui/icons";
import { useConfirm } from "@/components/ui/confirm";
import { relativeTime } from "@/lib/utils";

type Backup = { name: string; size: number; createdAt: string };
type Health = {
  ok: boolean;
  integrity: string;
  pages: number;
  latestBackup: Backup | null;
  backupIntegrity: string | null;
};

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function BackupPanel() {
  const confirm = useConfirm();
  const [backups, setBackups] = useState<Backup[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [checking, setChecking] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/backups");
      const data = (await response.json()) as { backups?: Backup[] };
      setBackups(data.backups ?? []);
    } catch {
      setBackups([]);
    }
  }, []);

  const checkHealth = useCallback(async () => {
    setChecking(true);
    try {
      const response = await fetch("/api/backups/health");
      const data = (await response.json()) as Health;
      setHealth(data);
    } catch {
      setHealth(null);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void load();
    void checkHealth();
  }, [load, checkHealth]);

  async function backupNow() {
    setBusy(true);
    setMessage(null);
    try {
      await fetch("/api/backups", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ force: true }),
      });
      await load();
      await checkHealth();
      setMessage("已生成今天的快照");
    } finally {
      setBusy(false);
    }
  }

  async function restore(name: string) {
    const label = name.replace(/^shiguang-/, "").replace(/\.db$/, "");
    const ok = await confirm({
      title: "恢复备份",
      description: `用 ${label} 的快照覆盖当前数据？当前状态会先另存一份。`,
      confirmLabel: "恢复",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/backups/restore", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (!response.ok) {
        setMessage("恢复失败，请查看服务端日志");
        setBusy(false);
        return;
      }
      setMessage("已恢复，正在刷新…");
      setTimeout(() => window.location.reload(), 600);
    } catch {
      setMessage("恢复失败");
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => void backupNow()}
          className="flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-[13px] text-ink transition-colors hover:bg-hover disabled:opacity-50"
        >
          <History size={16} />
          {busy ? "处理中…" : "立即备份"}
        </button>
        <button
          type="button"
          disabled={checking}
          onClick={() => void checkHealth()}
          className="flex h-8 items-center rounded-md border border-line px-2.5 text-[12.5px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
        >
          {checking ? "检查中…" : "检查数据"}
        </button>
      </div>

      <div className="flex w-[260px] flex-col gap-1">
        {backups.length === 0 && (
          <span className="text-right text-[12px] text-faint">
            还没有快照
          </span>
        )}
        {backups.slice(0, 7).map((backup) => (
          <div
            key={backup.name}
            className="flex items-center justify-between gap-2 text-[12px]"
          >
            <span className="truncate text-muted">
              {backup.name.replace(/^shiguang-/, "").replace(/\.db$/, "")} ·{" "}
              {formatSize(backup.size)}
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={() => void restore(backup.name)}
              className="flex shrink-0 items-center gap-1 rounded px-1 text-faint transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
              title="用这份快照覆盖当前数据"
            >
              <ArrowCounterClockwise size={13} />
              恢复
            </button>
          </div>
        ))}
      </div>

      {health && (
        <p
          className={`w-[260px] text-right text-[11.5px] leading-relaxed ${
            health.ok ? "text-faint" : "text-danger"
          }`}
        >
          {health.ok
            ? `数据正常 · ${health.pages} 个页面`
            : `完整性检查未通过：${health.integrity}`}
          {health.latestBackup && (
            <>
              <br />
              最近备份 {relativeTime(health.latestBackup.createdAt)}
              {health.backupIntegrity && health.backupIntegrity !== "ok"
                ? "（备份异常）"
                : " · 备份可读"}
            </>
          )}
        </p>
      )}

      {message && <span className="text-[12px] text-faint">{message}</span>}
    </div>
  );
}
