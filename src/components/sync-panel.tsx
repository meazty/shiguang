"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowCounterClockwise, History } from "@/components/ui/icons";
import { Select, Toggle } from "@/components/ui/controls";
import { cn } from "@/lib/utils";

const SYNC_INTERVAL_OPTIONS = [
  { value: "15", label: "每 15 分钟" },
  { value: "30", label: "每 30 分钟" },
  { value: "60", label: "每小时" },
  { value: "180", label: "每 3 小时" },
  { value: "360", label: "每 6 小时" },
  { value: "720", label: "每 12 小时" },
  { value: "1440", label: "每天" },
];

type Report = {
  ok: boolean;
  deviceId: string;
  pushed: number;
  pulled: number;
  conflicts: number;
  attachments?: number;
  attachmentFiles?: Array<{
    name: string;
    size: number;
    url: string;
    status: "uploaded" | "failed";
  }>;
  skipped: number;
  deleted: number;
  errors: string[];
  finishedAt: string;
};

export function SyncPanel() {
  const [configured, setConfigured] = useState(false);
  const [locked, setLocked] = useState(false);
  const [provider, setProvider] = useState<string | null>(null);
  const [deviceId, setDeviceId] = useState("");
  const [last, setLast] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [syncSchedule, setSyncSchedule] = useState<{
    enabled: boolean;
    intervalMinutes: number;
    lastRunAt: string | null;
    lastOk: boolean | null;
    lastError: string | null;
  } | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/sync/status");
      const data = (await response.json()) as {
        configured?: boolean;
        locked?: boolean;
        deviceId?: string;
        last?: Report | null;
      };
      setConfigured(Boolean(data.configured));
      setLocked(Boolean(data.locked));
      setDeviceId(data.deviceId ?? "");
      setLast(data.last ?? null);
    } catch {
      setConfigured(false);
      setLocked(false);
    }
  }, []);

  const loadSchedule = useCallback(async () => {
    try {
      const response = await fetch("/api/schedules");
      if (!response.ok) return;
      const data = (await response.json()) as {
        sync?: { enabled: boolean; intervalMinutes: number };
        status?: {
          syncLastRunAt?: string | null;
          syncLastOk?: boolean | null;
          syncLastError?: string | null;
        };
      };
      if (!data.sync) return;
      setSyncSchedule({
        enabled: data.sync.enabled,
        intervalMinutes: data.sync.intervalMinutes,
        lastRunAt: data.status?.syncLastRunAt ?? null,
        lastOk: data.status?.syncLastOk ?? null,
        lastError: data.status?.syncLastError ?? null,
      });
    } catch {
      /* schedule settings are optional */
    }
  }, []);

  const saveSchedule = useCallback(
    async (patch: { enabled?: boolean; intervalMinutes?: number }) => {
      setSyncSchedule((prev) => (prev ? { ...prev, ...patch } : prev));
      try {
        const response = await fetch("/api/schedules", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ sync: patch }),
        });
        const data = (await response.json()) as {
          sync?: { enabled: boolean; intervalMinutes: number };
        };
        if (response.ok && data.sync) {
          const saved = data.sync;
          setSyncSchedule((prev) =>
            prev
              ? {
                  ...prev,
                  enabled: saved.enabled,
                  intervalMinutes: saved.intervalMinutes,
                }
              : prev,
          );
        }
      } catch {
        /* keep optimistic value */
      }
    },
    [],
  );

  useEffect(() => {
    void load();
    void loadSchedule();
  }, [load, loadSchedule]);

  async function sync() {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/sync/run", { method: "POST" });
      const data = (await response.json()) as {
        report?: Report;
        error?: string;
      };
      if (!response.ok || !data.report) {
        setMessage(data.error ?? "同步失败");
        return;
      }
      setLast(data.report);
      setMessage(
        data.report.ok
          ? `同步完成：上传 ${data.report.pushed}，拉取 ${data.report.pulled}，冲突 ${data.report.conflicts}`
          : "同步完成，但有错误",
      );
    } catch {
      setMessage("同步失败");
    } finally {
      setBusy(false);
    }
  }

  if (locked) {
    return (
      <p className="pt-4 text-[11.5px] leading-relaxed text-faint">
        试用已结束，页面同步需要激活许可证后才能继续使用。
        <button
          type="button"
          className="ml-1 font-medium text-accent hover:underline"
          onClick={() =>
            window.dispatchEvent(
              new CustomEvent("shiguang:open-settings", {
                detail: { tab: "license" },
              }),
            )
          }
        >
          前往激活
        </button>
      </p>
    );
  }

  if (!configured) {
    return (
      <p className="pt-4 text-[11.5px] leading-relaxed text-faint">
        页面同步需要先在「存储」中配置 S3 文件存储。
      </p>
    );
  }

  return (
    <div className="pt-4">
      <div className="rounded-[var(--lm-radius-card)] border border-line p-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[13px] font-medium text-ink">页面同步</p>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-faint">
              按页面增量同步；冲突会保留为「冲突副本」，不会覆盖本地内容。
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void sync()}
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-[var(--lm-radius-control)] lm-btn-accent px-3 text-[12px] font-medium transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <ArrowCounterClockwise size={13} />
            {busy ? "同步中…" : "立即同步"}
          </button>
        </div>
        <p className="mt-3 truncate text-[10.5px] text-faint">
          设备 ID：{deviceId.slice(0, 8)}
        </p>
        {last && (
          <div className="mt-3 flex items-start gap-2 border-t border-line pt-3 text-[11.5px] text-faint">
            <History size={13} className="mt-0.5 shrink-0" />
            <p className="min-w-0 leading-relaxed">
              上次同步{" "}
              {new Date(last.finishedAt).toLocaleString("zh-CN", {
                month: "numeric",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
              ：上传 {last.pushed} · 拉取 {last.pulled} · 冲突 {last.conflicts}
              {last.attachments ? ` · 附件 ${last.attachments}` : ""}
              {last.deleted > 0 ? ` · 删除 ${last.deleted}` : ""}
              {last.skipped > 0 ? ` · 跳过 ${last.skipped}` : ""}
              {last.errors.length > 0 && (
                <span className="text-danger">
                  {" "}
                  · {last.errors[0]}
                </span>
              )}
            </p>
          </div>
        )}
        {last && (last.attachmentFiles?.length ?? 0) > 0 && (
          <div className="mt-2 space-y-1 border-t border-line pt-2">
            {last.attachmentFiles!.slice(0, 5).map((file) => (
              <div
                key={file.url}
                className="flex items-center gap-2 text-[10.5px] text-faint"
              >
                <span
                  className={
                    file.status === "uploaded"
                      ? "h-1.5 w-1.5 rounded-full bg-accent"
                      : "h-1.5 w-1.5 rounded-full bg-danger"
                  }
                />
                <span className="min-w-0 flex-1 truncate text-muted">
                  {file.name}
                </span>
                <span className="shrink-0 tabular-nums">
                  {file.size > 0 ? `${Math.ceil(file.size / 1024)} KB` : "失败"}
                </span>
              </div>
            ))}
          </div>
        )}
        {syncSchedule && (
          <div className="mt-3 border-t border-line pt-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[12px] font-medium text-ink">定时同步</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-faint">
                  服务端按间隔自动同步，无需保持页面打开。
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Select
                  value={String(syncSchedule.intervalMinutes)}
                  size="xs"
                  width={112}
                  disabled={!syncSchedule.enabled}
                  ariaLabel="定时同步间隔"
                  options={SYNC_INTERVAL_OPTIONS}
                  onChange={(value) =>
                    void saveSchedule({ intervalMinutes: Number(value) })
                  }
                />
                <Toggle
                  label="定时同步"
                  checked={syncSchedule.enabled}
                  onChange={(enabled) => void saveSchedule({ enabled })}
                />
              </div>
            </div>
            {syncSchedule.lastRunAt && (
              <p className="mt-2 flex items-start gap-1.5 text-[10.5px] leading-relaxed text-faint">
                <span
                  className={cn(
                    "mt-1 h-1.5 w-1.5 shrink-0 rounded-full",
                    syncSchedule.lastOk === false ? "bg-danger" : "bg-accent",
                  )}
                />
                <span>
                  上次定时同步{" "}
                  {new Date(syncSchedule.lastRunAt).toLocaleString("zh-CN", {
                    month: "numeric",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  {syncSchedule.lastError ? (
                    <span className="text-danger">
                      {" "}
                      · {syncSchedule.lastError}
                    </span>
                  ) : null}
                </span>
              </p>
            )}
          </div>
        )}
        {message && (
          <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
            {message}
          </p>
        )}
      </div>
      <p className="mt-2 text-[10.5px] leading-relaxed text-faint">
        锁定页面不参与同步；文档引用的本地附件会在同步时上传。
      </p>
    </div>
  );
}
