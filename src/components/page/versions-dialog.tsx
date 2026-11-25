"use client";

import { useEffect, useState } from "react";
import { FileText, History, RotateCcw } from "@/components/ui/icons";
import { useConfirm } from "@/components/ui/confirm";
import { Modal } from "./modal";
import { VersionPreview } from "./version-preview";
import type { PageVersion } from "@/lib/types";
import { longDate, relativeTime } from "@/lib/utils";

export function VersionsDialog({
  pageId,
  open,
  onClose,
  onRestored,
}: {
  pageId: string;
  open: boolean;
  onClose: () => void;
  onRestored: (doc: string) => void;
}) {
  const confirm = useConfirm();
  const [versions, setVersions] = useState<PageVersion[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [preview, setPreview] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  async function load() {
    const res = await fetch(`/api/pages/${pageId}/versions`);
    const data = (await res.json()) as { versions: PageVersion[] };
    setVersions(data.versions);
    setSelectedId((current) =>
      current && data.versions.some((version) => version.id === current)
        ? current
        : (data.versions[0]?.id ?? null),
    );
  }

  useEffect(() => {
    if (!open) return;
    setPreview("");
    setSelectedId(null);
    void load();
  }, [open, pageId]);

  useEffect(() => {
    if (!open || !selectedId) {
      setPreview("");
      return;
    }
    const controller = new AbortController();
    setPreviewLoading(true);
    fetch(`/api/pages/${pageId}/versions/${selectedId}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = (await response.json().catch(() => ({}))) as {
          doc?: string;
        };
        if (!controller.signal.aborted) setPreview(data.doc ?? "");
      })
      .catch(() => {
        /* aborted */
      })
      .finally(() => {
        if (!controller.signal.aborted) setPreviewLoading(false);
      });
    return () => controller.abort();
  }, [open, pageId, selectedId]);

  async function snapshot() {
    setBusy(true);
    try {
      await fetch(`/api/pages/${pageId}/versions`, { method: "POST" });
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function restore(version: PageVersion) {
    const ok = await confirm({
      title: "恢复这个版本",
      description: `将把页面恢复到 ${longDate(version.createdAt)} 的内容。当前内容会自动存为新版本，之后仍可回退。`,
      confirmLabel: "恢复此版本",
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/pages/${pageId}/versions/${version.id}/restore`,
        { method: "POST" },
      );
      const data = (await res.json()) as { doc?: string };
      if (data.doc) {
        onRestored(data.doc);
        onClose();
      }
    } finally {
      setBusy(false);
    }
  }

  const selected = versions.find((version) => version.id === selectedId) ?? null;

  return (
    <Modal open={open} onClose={onClose} title="历史版本" width={760}>
      <div className="flex items-center justify-between gap-4">
        <p className="text-[12.5px] text-faint">
          编辑时每 15 分钟自动存一版，最多保留 50 版。
        </p>
        <button
          onClick={snapshot}
          disabled={busy}
          className="ghost-btn shrink-0 px-2"
        >
          <History size={13} />
          存为版本
        </button>
      </div>

      {versions.length === 0 ? (
        <p className="py-10 text-center text-[12.5px] text-faint">
          还没有历史版本
        </p>
      ) : (
        <div className="mt-3 flex flex-col gap-3 sm:flex-row">
          <div className="max-h-[180px] w-full shrink-0 overflow-y-auto rounded-[var(--lm-radius-control)] border border-line sm:max-h-[420px] sm:w-[224px]">
            {versions.map((version) => (
              <button
                key={version.id}
                type="button"
                onClick={() => setSelectedId(version.id)}
                className={`flex w-full items-center gap-2 border-b border-line px-2.5 py-2.5 text-left transition-colors last:border-0 ${
                  version.id === selectedId
                    ? "bg-hover"
                    : "hover:bg-hover/60"
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                    version.id === selectedId
                      ? "bg-accent-soft text-accent"
                      : "bg-surface text-faint"
                  }`}
                >
                  <FileText size={12} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] text-ink">
                    {longDate(version.createdAt)}
                  </span>
                  <span className="block text-[10.5px] text-faint">
                    {relativeTime(version.createdAt)}
                  </span>
                </span>
              </button>
            ))}
          </div>

          <div className="flex min-h-[260px] min-w-0 flex-1 flex-col rounded-[var(--lm-radius-control)] border border-line">
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-[12.5px] font-medium text-ink">
                  {selected ? longDate(selected.createdAt) : "选择一个版本"}
                </p>
                <p className="text-[10.5px] text-faint">
                  只读预览，不会修改当前页面
                </p>
              </div>
              {selected && (
                <button
                  type="button"
                  onClick={() => void restore(selected)}
                  disabled={busy || previewLoading}
                  className="inline-flex h-7 shrink-0 items-center gap-1 rounded-[var(--lm-radius-control)] border border-line px-2 text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
                >
                  <RotateCcw size={12} />
                  恢复
                </button>
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-3">
              {previewLoading ? (
                <p className="py-8 text-center text-[12px] text-faint">
                  正在加载预览…
                </p>
              ) : preview ? (
                <VersionPreview doc={preview} />
              ) : (
                <p className="py-8 text-center text-[12px] text-faint">
                  预览不可用
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
