"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Trash } from "@/components/ui/icons";
import { relativeTime } from "@/lib/utils";
import { useConfirm } from "@/components/ui/confirm";

type Candidate = {
  id: string;
  title: string;
  updatedAt: string;
};

export function PageCleanup({
  onArchived,
}: {
  onArchived?: () => void | Promise<void>;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const [pages, setPages] = useState<Candidate[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function scan() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/pages/cleanup");
      const data = (await response.json()) as {
        pages?: Candidate[];
        error?: string;
      };
      if (!response.ok || !data.pages) {
        throw new Error(data.error ?? "扫描失败");
      }
      setPages(data.pages);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void scan();
  }, []);

  async function clean() {
    if (pages.length === 0) return;
    const ok = await confirm({
      title: "清理空白页面",
      description: `将 ${pages.length} 个空白页面移入回收站？之后仍可在回收站恢复。`,
      confirmLabel: "移入回收站",
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/pages/cleanup", { method: "POST" });
      const data = (await response.json()) as {
        archived?: number;
        pages?: Candidate[];
        error?: string;
      };
      if (!response.ok) throw new Error(data.error ?? "清理失败");
      setPages(data.pages ?? []);
      setMessage(`已移入回收站 ${data.archived ?? 0} 个页面`);
      await onArchived?.();
      router.refresh();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 rounded-[var(--lm-radius-card)] border border-line">
      <div className="flex items-start justify-between gap-4 px-4 py-3.5">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-ink">可清理页面</p>
          <p className="mt-1 text-[12px] leading-relaxed text-faint">
            没有正文、没有子页面，也不是日记或带图标的页面。清理后会先进入回收站。
          </p>
        </div>
        <button
          type="button"
          onClick={() => void scan()}
          disabled={loading || busy}
          className="h-[30px] shrink-0 rounded-[var(--lm-radius-control)] border border-line px-2.5 text-[12.5px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
        >
          {loading ? "扫描中…" : "重新扫描"}
        </button>
      </div>

      {pages.length === 0 ? (
        <p
          className={`border-t border-line px-4 py-4 text-[12px] ${
            error ? "text-danger" : message ? "text-accent" : "text-faint"
          }`}
        >
          {loading
            ? "正在扫描空白页面…"
            : error ?? message ?? "没有需要清理的空白页面"}
        </p>
      ) : (
        <>
          <div className="max-h-[220px] overflow-y-auto border-t border-line">
            {pages.slice(0, 8).map((page) => (
              <div
                key={page.id}
                className="flex items-center gap-2 border-b border-line px-4 py-2.5 last:border-0"
              >
                <Trash size={14} className="shrink-0 text-faint" />
                <span className="min-w-0 flex-1 truncate text-[12.5px] text-muted">
                  {page.title}
                </span>
                <span className="shrink-0 text-[11px] text-faint">
                  {relativeTime(page.updatedAt)}
                </span>
              </div>
            ))}
            {pages.length > 8 && (
              <p className="px-4 py-2 text-[11.5px] text-faint">
                还有 {pages.length - 8} 个
              </p>
            )}
          </div>

          <div className="flex min-h-[52px] items-center justify-end gap-2 border-t border-line px-4 py-3">
            {error && (
              <span className="mr-auto text-[11.5px] text-danger">{error}</span>
            )}
            {!error && message && (
              <span className="mr-auto text-[11.5px] text-accent">
                {message}
              </span>
            )}
            {!error && !message && (
              <span className="mr-auto text-[11.5px] text-faint">
                找到 {pages.length} 个可清理页面
              </span>
            )}
            <button
              type="button"
              onClick={() => void clean()}
              disabled={busy || loading}
              className="h-[30px] rounded-[var(--lm-radius-control)] bg-ink px-3 text-[12.5px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {busy ? "清理中…" : "移入回收站"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
