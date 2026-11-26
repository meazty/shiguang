"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BlockNoteViewRaw as BlockNoteView,
  useCreateBlockNote,
} from "@blocknote/react";
import type { PartialBlock } from "@blocknote/core";
import { zh } from "@blocknote/core/locales";
import { schema } from "@/components/editor/schema";
import { Upload, X } from "@/components/ui/icons";
import {
  flushLocalPage,
  getLocalPage,
  updateLocalPage,
} from "@/lib/local-pages";

function parseLocalDoc(doc: string): PartialBlock[] | undefined {
  try {
    const parsed = JSON.parse(doc);
    return Array.isArray(parsed) && parsed.length > 0
      ? (parsed as PartialBlock[])
      : undefined;
  } catch {
    return undefined;
  }
}

export function LocalPageEditor({
  pageId,
  onClose,
  onMigrated,
}: {
  pageId: string;
  onClose: () => void;
  onMigrated?: (id: string) => void;
}) {
  const router = useRouter();
  const page = getLocalPage(pageId);
  const [title, setTitle] = useState(page?.title ?? "");
  const [status, setStatus] = useState("仅保存在本机");
  const [busy, setBusy] = useState(false);
  const saveTimer = useRef<number | null>(null);
  const editor = useCreateBlockNote({
    schema,
    initialContent: page ? parseLocalDoc(page.doc) : undefined,
    locale: zh,
  });

  function persist() {
    updateLocalPage(pageId, {
      title,
      doc: JSON.stringify(editor.document),
    });
    setStatus("已保存到本机");
  }

  useEffect(() => {
    const unsubscribe = editor.onChange(() => {
      setStatus("未同步");
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(persist, 500);
    });
    return () => {
      unsubscribe();
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, pageId, title]);

  function close() {
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    persist();
    onClose();
  }

  async function migrate() {
    if (busy) return;
    if (!navigator.onLine) {
      setStatus("当前离线，联网后再同步");
      return;
    }
    setBusy(true);
    persist();
    const created = await flushLocalPage(pageId);
    setBusy(false);
    if (!created) {
      setStatus("同步失败，草稿仍保存在本机");
      return;
    }
    onMigrated?.(created.id);
    router.push(`/p/${created.id}`);
    router.refresh();
  }

  if (!page) return null;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]">
      <div className="surface flex h-[88vh] w-full max-w-[920px] flex-col overflow-hidden rounded-[var(--lm-radius-modal)] shadow-[0_24px_80px_rgba(15,15,15,0.24)]">
        <div className="flex items-center gap-3 border-b border-line px-4 py-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--lm-radius-control)] bg-accent-soft text-[11px] text-accent">
            本地
          </span>
          <input
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              setStatus("未同步");
            }}
            placeholder="未命名"
            className="min-w-0 flex-1 bg-transparent text-[17px] font-semibold tracking-tight outline-none placeholder:text-faint"
          />
          <span className="hidden shrink-0 text-[11px] text-faint sm:block">
            {status}
          </span>
          <button
            type="button"
            onClick={() => void migrate()}
            disabled={busy}
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-[var(--lm-radius-control)] border border-line px-2.5 text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
          >
            <Upload size={13} />
            {busy ? "同步中…" : "同步到云端"}
          </button>
          <button
            type="button"
            onClick={close}
            aria-label="关闭本地页面"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--lm-radius-control)] text-faint transition-colors hover:bg-hover hover:text-ink"
          >
            <X size={16} />
          </button>
        </div>
        <div className="lumen-editor min-h-0 flex-1 overflow-y-auto px-6 py-5">
          <BlockNoteView editor={editor} theme="light" />
        </div>
      </div>
    </div>
  );
}
