"use client";

import { useEffect, useRef, useState } from "react";
import type { BlockNoteEditor } from "@blocknote/core";
import { Download, Lock } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import {
  cachedFilePermission,
  fetchFilePermissions,
  setCachedFilePermission,
} from "@/lib/file-download-client";

type ActiveFile = {
  id: string;
  top: number;
  left: number;
  url: string;
  allow: boolean | null;
};

export function FileTools({
  editor,
  containerRef,
  pageId,
}: {
  editor: BlockNoteEditor<any, any, any>;
  containerRef: React.RefObject<HTMLDivElement | null>;
  pageId: string;
}) {
  const [active, setActive] = useState<ActiveFile | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRef = useRef<ActiveFile | null>(null);
  activeRef.current = active;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const onMove = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest(".lm-file-tools")) return;
      const file = target?.closest<HTMLElement>('[data-content-type="file"]');
      if (!file) {
        if (hideTimer.current) clearTimeout(hideTimer.current);
        hideTimer.current = setTimeout(() => {
          setActive(null);
          setError(null);
        }, 180);
        return;
      }
      if (hideTimer.current) clearTimeout(hideTimer.current);
      const block = file.closest<HTMLElement>(".bn-block");
      const id = block?.dataset.id;
      if (!id) return;
      const editorBlock = editor.getBlock(id);
      if (editorBlock?.type !== "file") return;
      const url = (editorBlock.props as { url?: string }).url;
      if (!url) {
        setActive(null);
        return;
      }
      const base = container.getBoundingClientRect();
      const rect = file.getBoundingClientRect();
      setActive({
        id,
        top: Math.max(4, rect.top - base.top - 34),
        left: Math.max(4, rect.left - base.left + 8),
        url,
        allow: cachedFilePermission(url) ?? null,
      });
      const allow = cachedFilePermission(url);
      if (allow === undefined) {
        void fetchFilePermissions([url]).then(() => {
          setActive((value) => {
            if (!value || value.url !== url) return value;
            const resolved = cachedFilePermission(url);
            return resolved === undefined
              ? value
              : { ...value, allow: resolved };
          });
        });
      }
    };

    container.addEventListener("pointermove", onMove);
    return () => {
      container.removeEventListener("pointermove", onMove);
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [containerRef, editor]);

  async function toggle() {
    const current = activeRef.current;
    if (!current || saving) return;
    setSaving(true);
    setError(null);
    try {
      const next = !(current.allow ?? true);
      const response = await fetch("/api/files/permissions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          url: current.url,
          pageId,
          allowDownload: next,
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { allowDownload?: boolean; error?: string }
        | null;
      if (!response.ok) {
        throw new Error(payload?.error ?? "设置失败");
      }
      const allow = payload?.allowDownload !== false;
      setCachedFilePermission(current.url, allow);
      setActive((value) => (value ? { ...value, allow } : value));
    } catch (err) {
      setError((err as Error).message || "设置失败");
      window.setTimeout(() => setError(null), 2600);
    } finally {
      setSaving(false);
    }
  }

  if (!active) return null;

  const locked = active.allow === false;

  return (
    <div
      className="lm-file-tools"
      style={{ top: active.top, left: active.left }}
      onPointerEnter={() => {
        if (hideTimer.current) clearTimeout(hideTimer.current);
      }}
      onPointerLeave={() => {
        hideTimer.current = setTimeout(() => setActive(null), 160);
      }}
    >
      <div className="lm-file-tools-row">
        <button
          type="button"
          title={locked ? "点击允许访客下载" : "点击禁止访客下载"}
          onClick={toggle}
          disabled={saving || active.allow === null}
          className={cn("lm-file-tool", locked && "is-locked")}
        >
          {locked ? <Lock size={14} /> : <Download size={14} />}
          {saving
            ? "设置中…"
            : locked
              ? "已禁止下载"
              : "允许下载"}
        </button>
        {error && <span className="lm-file-tool-error">{error}</span>}
      </div>
    </div>
  );
}
