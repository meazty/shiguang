"use client";

import { useEffect, useState } from "react";
import { Check, MessageSquare, Trash2, X } from "@/components/ui/icons";
import type { Comment } from "@/lib/types";
import { cn, relativeTime, truncate } from "@/lib/utils";
import { loadSettings } from "@/lib/settings";

export function CommentsPanel({
  pageId,
  open,
  onClose,
  anchor,
}: {
  pageId: string;
  open: boolean;
  onClose: () => void;
  anchor: { blockId: string | null; text: string } | null;
}) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [showResolved, setShowResolved] = useState(false);

  useEffect(() => {
    if (!open) return;
    fetch(`/api/pages/${pageId}/comments`)
      .then((r) => r.json())
      .then((data: { comments: Comment[] }) => setComments(data.comments))
      .catch(() => setComments([]));
  }, [open, pageId]);

  async function add() {
    const text = body.trim();
    if (!text || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/pages/${pageId}/comments`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          body: text,
          blockId: anchor?.blockId ?? null,
          anchorText: anchor?.text ? truncate(anchor.text, 120) : null,
        }),
      });
      const data = (await res.json()) as { comment: Comment };
      setComments((prev) => [...prev, data.comment]);
      setBody("");
    } finally {
      setBusy(false);
    }
  }

  async function toggleResolved(comment: Comment) {
    const resolved = !comment.resolvedAt;
    setComments((prev) =>
      prev.map((c) =>
        c.id === comment.id
          ? { ...c, resolvedAt: resolved ? new Date().toISOString() : null }
          : c,
      ),
    );
    await fetch(`/api/comments/${comment.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ resolved }),
    });
  }

  async function remove(id: string) {
    setComments((prev) => prev.filter((c) => c.id !== id));
    await fetch(`/api/comments/${id}`, { method: "DELETE" });
  }

  if (!open) return null;

  const visible = comments.filter((c) =>
    showResolved ? true : !c.resolvedAt,
  );
  const openCount = comments.filter((c) => !c.resolvedAt).length;

  return (
    <aside className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[340px] flex-col border-l border-line bg-canvas shadow-[var(--shadow)]">
      <div className="flex h-12 items-center justify-between border-b border-line px-4">
        <div className="flex items-center gap-2 text-[13.5px] font-medium">
          <MessageSquare size={15} className="text-faint" />
          评论
          <span className="text-[11.5px] font-normal text-faint">
            {openCount} 条未解决
          </span>
        </div>
        <button
          onClick={onClose}
          className="ghost-btn h-7 w-7 justify-center p-0"
          aria-label="关闭评论"
        >
          <X size={17} />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {anchor?.text && (
          <div className="mb-3 rounded-md border border-line bg-surface px-3 py-2">
            <p className="text-[11px] text-faint">将评论引用此段落</p>
            <p className="mt-0.5 text-[12.5px] text-muted">
              {truncate(anchor.text, 120)}
            </p>
          </div>
        )}

        {visible.length === 0 && (
          <p className="py-10 text-center text-[12.5px] text-faint">
            还没有评论
          </p>
        )}

        <div className="space-y-2.5">
          {visible.map((comment) => (
            <div
              key={comment.id}
              className={cn(
                "rounded-lg border border-line px-3 py-2.5",
                comment.resolvedAt && "opacity-60",
              )}
            >
              {comment.anchorText && (
                <p className="mb-1.5 border-l-2 border-line-strong pl-2 text-[11.5px] text-faint">
                  {comment.anchorText}
                </p>
              )}
              <p className="whitespace-pre-wrap text-[13px] leading-relaxed">
                {comment.body}
              </p>
              <div className="mt-2 flex items-center gap-2 text-[11px] text-faint">
                <span>{relativeTime(comment.createdAt)}</span>
                <div className="ml-auto flex items-center gap-1">
                  <button
                    onClick={() => toggleResolved(comment)}
                    className="rounded p-1 transition-colors hover:bg-hover hover:text-ink"
                    title={comment.resolvedAt ? "重新打开" : "标记已解决"}
                  >
                    <Check size={13} />
                  </button>
                  <button
                    onClick={() => remove(comment.id)}
                    className="rounded p-1 transition-colors hover:bg-hover hover:text-danger"
                    title="删除"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {comments.some((c) => c.resolvedAt) && (
          <button
            onClick={() => setShowResolved((v) => !v)}
            className="mt-3 text-[11.5px] text-faint transition-colors hover:text-ink"
          >
            {showResolved ? "隐藏已解决" : "显示已解决"}
          </button>
        )}
      </div>

      <div className="border-t border-line p-3">
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            const send =
              (e.metaKey || e.ctrlKey) ||
              (!loadSettings().enterNewline && !e.shiftKey);
            if (send && e.key === "Enter") {
              e.preventDefault();
              void add();
            }
          }}
          rows={3}
          placeholder="写评论… ⌘↵ 发送"
          className="lm-field w-full resize-none rounded-md px-2.5 py-2 text-[13px] outline-none placeholder:text-faint"
        />
        <div className="mt-2 flex justify-end">
          <button
            onClick={add}
            disabled={busy || !body.trim()}
            className="inline-flex h-7 items-center rounded-md bg-ink px-3 text-[12.5px] font-medium text-canvas transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            发送
          </button>
        </div>
      </div>
    </aside>
  );
}
