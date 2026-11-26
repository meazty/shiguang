"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Report = {
  ok: boolean;
  pushed: number;
  pulled: number;
  conflicts: number;
  conflictPages?: Array<{ id: string; title: string }>;
  attachments?: number;
  skipped: number;
  deleted: number;
  canceled?: boolean;
  errors: string[];
};

type SyncState = "idle" | "syncing" | "ok" | "conflict" | "error";

export function AutoSync() {
  const router = useRouter();
  const [state, setState] = useState<SyncState>("idle");
  const [message, setMessage] = useState("");
  const [conflict, setConflict] = useState<{ id: string; title: string } | null>(
    null,
  );
  const [progress, setProgress] = useState<{
    phase: string;
    currentPage: number;
    totalPages: number;
    currentFile: string | null;
    completedFiles: number;
    totalFiles: number;
  } | null>(null);
  const busy = useRef(false);
  const lastRun = useRef(0);
  const saveTimer = useRef<number | null>(null);
  const hideTimer = useRef<number | null>(null);

  const run = useCallback(
    async (force = false) => {
      if (
        typeof navigator === "undefined" ||
        !navigator.onLine ||
        busy.current
      ) {
        return;
      }
      if (!force && Date.now() - lastRun.current < 15_000) return;
      busy.current = true;
      setState("syncing");
      setMessage("正在同步…");
      setConflict(null);
      try {
        const status = await fetch("/api/sync/status").then((response) =>
          response.json(),
        );
        if (!status?.configured) {
          setState("idle");
          return;
        }
        const poll = window.setInterval(async () => {
          try {
            const data = await fetch("/api/sync/progress").then((response) =>
              response.json(),
            );
            const next = data.progress;
            if (!next) return;
            setProgress(next);
            if (next.phase === "attachments" && next.totalFiles > 0) {
              setMessage(
                `正在同步附件 ${next.completedFiles}/${next.totalFiles}${
                  next.currentFile ? ` · ${next.currentFile}` : ""
                }`,
              );
            } else if (next.totalPages > 0) {
              setMessage(
                `正在同步页面 ${next.currentPage}/${next.totalPages}`,
              );
            }
          } catch {
            /* progress polling is best-effort */
          }
        }, 500);
        let response: Response;
        try {
          response = await fetch("/api/sync/run", { method: "POST" });
        } finally {
          window.clearInterval(poll);
        }
        const data = (await response.json()) as {
          report?: Report;
          error?: string;
        };
        setProgress(null);
        if (!response.ok || !data.report) {
          if (data.error?.includes("正在进行")) {
            setState("idle");
          } else {
            setState("error");
            setMessage(data.error ?? "同步失败");
          }
          return;
        }
        lastRun.current = Date.now();
        const report = data.report;
        if (report.canceled) {
          setState("ok");
          setMessage("已取消同步");
          if (hideTimer.current) window.clearTimeout(hideTimer.current);
          hideTimer.current = window.setTimeout(() => setState("idle"), 2200);
          return;
        }
        if (report.conflicts > 0 && report.conflictPages?.length) {
          setConflict(report.conflictPages[0]);
          setState("conflict");
          setMessage(`发现 ${report.conflicts} 个同步冲突`);
          return;
        }
        if (!report.ok || report.errors.length > 0) {
          setState("error");
          setMessage(report.errors[0] ?? "同步完成，但有错误");
          return;
        }
        if (report.pushed + report.pulled + report.deleted > 0) {
          setState("ok");
          setMessage(
            `已同步：上传 ${report.pushed} · 拉取 ${report.pulled}${
              report.attachments ? ` · 附件 ${report.attachments}` : ""
            }${report.deleted ? ` · 删除 ${report.deleted}` : ""}`,
          );
          if (hideTimer.current) window.clearTimeout(hideTimer.current);
          hideTimer.current = window.setTimeout(() => setState("idle"), 2600);
          router.refresh();
        } else {
          setState("idle");
        }
      } catch {
        setState("error");
        setMessage("同步失败");
      } finally {
        busy.current = false;
      }
    },
    [router],
  );

  useEffect(() => {
    const initial = window.setTimeout(() => void run(true), 2500);
    const onOnline = () => void run(true);
    const onVisible = () => {
      if (document.visibilityState === "visible") void run();
    };
    const onSaved = () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => void run(true), 10_000);
    };
    const interval = window.setInterval(() => void run(), 5 * 60_000);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("shiguang:page-saved", onSaved);
    return () => {
      window.clearTimeout(initial);
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
      window.clearInterval(interval);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("shiguang:page-saved", onSaved);
    };
  }, [run]);

  if (state === "idle") return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-[var(--lm-radius-card)] border border-line bg-surface px-3 py-2 text-[11.5px] text-muted shadow-[0_6px_24px_rgba(15,15,15,0.10)]"
      role="status"
    >
      <span
        className={
          state === "error"
            ? "h-1.5 w-1.5 rounded-full bg-danger"
            : state === "conflict"
              ? "h-1.5 w-1.5 rounded-full bg-amber-500"
              : "h-1.5 w-1.5 rounded-full bg-accent"
        }
      />
      <span>{message}</span>
      {state === "syncing" && (
        <button
          type="button"
          onClick={() => {
            void fetch("/api/sync/cancel", { method: "POST" });
            setMessage("正在取消…");
          }}
          className="ml-1 font-medium text-faint hover:text-ink"
        >
          取消
        </button>
      )}
      {state === "conflict" && conflict && (
        <button
          type="button"
          onClick={() => {
            router.push(`/p/${conflict.id}`);
            setState("idle");
          }}
          className="ml-1 font-medium text-accent hover:underline"
        >
          查看副本
        </button>
      )}
      {state === "error" && (
        <button
          type="button"
          onClick={() => void run(true)}
          className="ml-1 font-medium text-accent hover:underline"
        >
          重试
        </button>
      )}
    </div>
  );
}
