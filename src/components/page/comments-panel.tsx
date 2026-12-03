"use client";

import { useEffect, useRef, useState } from "react";
import { Check, MessageSquare, Trash2, X } from "@/components/ui/icons";
import { MentionText, MentionTextarea } from "@/components/page/mention-input";
import {
  emitCommentMarks,
  SHARE_COMMENT_SELECT_EVENT,
} from "@/components/share/comment-anchor";
import type { Comment } from "@/lib/types";
import { cn, relativeTime, truncate } from "@/lib/utils";

export function CommentsPanel({
  pageId,
  open,
  onClose,
  anchor,
  focusCommentId,
}: {
  pageId: string;
  open: boolean;
  onClose: () => void;
  anchor: { blockId: string | null; text: string } | null;
  focusCommentId?: string | null;
}) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [showResolved, setShowResolved] = useState(false);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const cardRefs = useRef(new Map<string, HTMLDivElement>());
  const focusHandled = useRef<string | null>(null);

  useEffect(() => {
    fetch(`/api/pages/${pageId}/comments`)
      .then((r) => r.json())
      .then((data: { comments: Comment[] }) => setComments(data.comments))
      .catch(() => setComments([]));
  }, [pageId]);

  useEffect(() => {
    if (!open) setFocusedId(null);
  }, [open]);

  useEffect(() => {
    if (!open || !focusCommentId) return;
    if (focusHandled.current === focusCommentId) return;
    const target = comments.find((comment) => comment.id === focusCommentId);
    if (!target) return;
    focusHandled.current = focusCommentId;
    if (target.resolvedAt) setShowResolved(true);
    setFocusedId(focusCommentId);
    const timer = setTimeout(() => {
      cardRefs.current
        .get(focusCommentId)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
    return () => clearTimeout(timer);
  }, [open, focusCommentId, comments]);

  useEffect(() => {
    emitCommentMarks(
      comments
        .filter((comment) => !comment.resolvedAt && comment.anchorText?.trim())
        .map((comment) => ({
          id: comment.id,
          blockId: comment.blockId,
          text: comment.anchorText!.trim(),
        })),
    );
  }, [comments]);

  useEffect(() => () => emitCommentMarks([]), []);

  useEffect(() => {
    const onSelect = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      if (!id) return;
      setFocusedId(id);
      // Let the card render before scrolling to it.
      window.setTimeout(() => {
        cardRefs.current
          .get(id)
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 30);
    };
    window.addEventListener(SHARE_COMMENT_SELECT_EVENT, onSelect);
    return () => window.removeEventListener(SHARE_COMMENT_SELECT_EVENT, onSelect);
  }, []);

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
              ref={(el) => {
                if (el) cardRefs.current.set(comment.id, el);
                else cardRefs.current.delete(comment.id);
              }}
              data-comment-id={comment.id}
              className={cn(
                "rounded-lg border border-line px-3 py-2.5 transition-colors",
                comment.resolvedAt && "opacity-60",
                focusedId === comment.id && "border-accent",
              )}
            >
              {comment.anchorText && (
                <p className="mb-1.5 border-l-2 border-line-strong pl-2 text-[11.5px] text-faint">
                  {comment.anchorText}
                </p>
              )}
              <p className="whitespace-pre-wrap text-[13px] leading-relaxed">
                <MentionText text={comment.body} />
              </p>
              <div className="mt-2 flex items-center gap-2 text-[11px] text-faint">
                <span className="text-[11.5px] font-medium text-muted">
                  {comment.authorName ?? "访客"}
                </span>
                <span>·</span>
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
        <MentionTextarea
          value={body}
          onChange={setBody}
          onSend={() => void add()}
          endpoint={`/api/pages/${pageId}/comments/mentions`}
          rows={3}
          placeholder="写评论… @ 提及成员，⌘↵ 发送"
        />
        <div className="mt-2 flex justify-end">
          <button
            onClick={add}
            disabled={busy || !body.trim()}
            className="inline-flex h-8 items-center rounded-md lm-btn-accent px-3 text-[12.5px] font-medium transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            发送
          </button>
        </div>
      </div>
    </aside>
  );
}
