"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/page/modal";
import { Sparkles } from "@/components/ui/icons";

export type AIActionKind =
  | "continue"
  | "polish"
  | "summary"
  | "translate"
  | "todos";

export type AIAction = {
  kind: AIActionKind;
  label: string;
};

export function AIActionDialog({
  open,
  action,
  pageId,
  selectedText,
  onInsert,
  onClose,
}: {
  open: boolean;
  action: AIAction | null;
  pageId: string;
  selectedText: string;
  onInsert: (text: string, kind: AIActionKind) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!open || !action) return;
    setText("");
    setError(null);
    setBusy(true);
    let cancelled = false;
    fetch("/api/ai/action", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action: action.kind,
        text: selectedText,
        pageId,
      }),
    })
      .then(async (response) => {
        const data = (await response.json()) as {
          text?: string;
          error?: string;
        };
        if (!response.ok || !data.text) {
          throw new Error(data.error ?? "AI 没有返回内容");
        }
        return data.text;
      })
      .then((result) => {
        if (!cancelled) setText(result);
      })
      .catch((cause) => {
        if (!cancelled) setError((cause as Error).message);
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, action, pageId, selectedText, nonce]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={action ? `AI ${action.label}` : "AI"}
      width={560}
      footer={
        <div className="flex items-center justify-end gap-2">
          {error && (
            <span className="mr-auto max-w-[300px] text-[11.5px] text-danger">
              {error}
            </span>
          )}
          <button
            type="button"
            onClick={() => setNonce((value) => value + 1)}
            disabled={busy}
            className="h-8 rounded-[var(--lm-radius-control)] border border-line px-3 text-[12.5px] text-muted transition-colors hover:bg-hover disabled:opacity-50"
          >
            重试
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-8 rounded-[var(--lm-radius-control)] border border-line px-3 text-[12.5px] text-muted transition-colors hover:bg-hover"
          >
            取消
          </button>
          <button
            type="button"
            disabled={!text || busy}
            onClick={() => action && onInsert(text, action.kind)}
            className="h-8 rounded-[var(--lm-radius-control)] bg-ink px-3 text-[12.5px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            插入下方
          </button>
        </div>
      }
    >
      <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-faint">
        <Sparkles size={14} />
        AI 生成结果
      </div>
      {busy && (
        <p className="mt-4 animate-pulse text-[12.5px] text-faint">
          正在生成…
        </p>
      )}
      {!busy && error && (
        <p className="mt-4 text-[12.5px] leading-relaxed text-danger">
          {error}
        </p>
      )}
      {!busy && !error && (
        <p className="mt-4 whitespace-pre-wrap text-[13.5px] leading-[1.8] text-ink">
          {text}
        </p>
      )}
    </Modal>
  );
}
