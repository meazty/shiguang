"use client";

import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/page/modal";
import { Archive } from "@/components/ui/icons";
import { queueOfflineInbox } from "@/lib/offline-outbox";

export function QuickCapture({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;
    setContent("");
    setMessage(null);
    setBusy(false);
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [open]);

  async function save() {
    if (!content.trim() || busy) return;
    setBusy(true);
    try {
      const response = await fetch("/api/inbox", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ content }),
      });
      if (!response.ok) throw new Error("保存失败");
      setMessage("已放入收集箱");
      setTimeout(onClose, 420);
    } catch {
      queueOfflineInbox(content.trim());
      setMessage("已离线收集，联网后自动同步");
      setBusy(false);
      setTimeout(onClose, 500);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="快速收集" width={520}>
      <div className="flex items-center gap-2 rounded-[var(--lm-radius-control)] bg-surface px-3 py-2 text-[11.5px] text-faint">
        <Archive size={14} />
        先记下来，稍后再整理成页面或日记
      </div>
      <textarea
        ref={inputRef}
        value={content}
        onChange={(event) => setContent(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            void save();
          }
        }}
        rows={5}
        placeholder="记一句话、一个链接，或突然想到的事…"
        className="lm-field mt-3 w-full resize-none px-3 py-2.5 text-[13.5px] leading-relaxed outline-none placeholder:text-faint"
      />
      <div className="mt-3 flex items-center justify-between">
        <span className="text-[11px] text-faint">
          {message ?? "⌘/Ctrl + Enter 保存"}
        </span>
        <button
          type="button"
          onClick={() => void save()}
          disabled={!content.trim() || busy}
          className="h-8 rounded-[var(--lm-radius-control)] bg-ink px-3.5 text-[12.5px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          {busy ? "保存中…" : "收集"}
        </button>
      </div>
    </Modal>
  );
}
