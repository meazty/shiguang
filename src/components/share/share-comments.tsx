"use client";

import { useEffect, useRef, useState } from "react";
import { MessageSquare, X } from "@/components/ui/icons";
import { MentionText } from "@/components/page/mention-input";
import {
  emitCommentMarks,
  focusCommentAnchor,
  SHARE_COMMENT_EVENT,
  SHARE_COMMENT_SELECT_EVENT,
  type CommentAnchor,
} from "@/components/share/comment-anchor";
import { useShareWidthClass } from "@/components/share/share-width";
import { cn, relativeTime } from "@/lib/utils";

type ShareComment = {
  id: string;
  body: string;
  createdAt: string;
  anchorText?: string | null;
  blockId?: string | null;
  authorName?: string | null;
  authorUsername?: string | null;
};

function CommentsPanel({ url }: { url: string }) {
  const [comments, setComments] = useState<ShareComment[]>([]);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [anchor, setAnchor] = useState<CommentAnchor | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const cardRefs = useRef(new Map<string, HTMLDivElement>());
  const widthClass = useShareWidthClass();

  async function load() {
    const response = await fetch(url);
    if (!response.ok) return;
    const data = (await response.json()) as { comments?: ShareComment[] };
    setComments(data.comments ?? []);
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  useEffect(() => {
    const onAnchor = (event: Event) => {
      const detail = (event as CustomEvent<CommentAnchor>).detail;
      if (!detail?.text) return;
      setAnchor(detail);
      requestAnimationFrame(() => {
        textareaRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
        textareaRef.current?.focus({ preventScroll: true });
      });
    };
    const onSelect = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      if (!id) return;
      setFocusedId(id);
      requestAnimationFrame(() => {
        cardRefs.current.get(id)?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      });
    };
    window.addEventListener(SHARE_COMMENT_EVENT, onAnchor);
    window.addEventListener(SHARE_COMMENT_SELECT_EVENT, onSelect);
    return () => {
      window.removeEventListener(SHARE_COMMENT_EVENT, onAnchor);
      window.removeEventListener(SHARE_COMMENT_SELECT_EVENT, onSelect);
    };
  }, []);

  useEffect(() => {
    emitCommentMarks(
      comments
        .filter((comment) => comment.anchorText?.trim())
        .map((comment) => ({
          id: comment.id,
          blockId: comment.blockId ?? null,
          text: comment.anchorText ?? "",
        })),
    );
  }, [comments]);

  useEffect(() => () => emitCommentMarks([]), []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!body.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          body,
          blockId: anchor?.blockId ?? null,
          anchorText: anchor?.text ?? null,
        }),
      });
      if (!response.ok) throw new Error("发送失败");
      setBody("");
      setAnchor(null);
      await load();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className={cn(
        "mx-auto mt-10 w-full px-6 pb-20 md:px-10",
        widthClass,
      )}
    >
      <h2 className="flex items-center gap-2 text-[13px] font-medium text-muted">
        <MessageSquare size={15} />
        评论
      </h2>
      <div className="mt-3 space-y-2">
        {comments.map((comment) => (
          <div
            key={comment.id}
            ref={(element) => {
              if (element) cardRefs.current.set(comment.id, element);
              else cardRefs.current.delete(comment.id);
            }}
            data-comment-id={comment.id}
            className={cn(
              "rounded-md border bg-bg px-3 py-2 text-[13px] leading-relaxed transition-colors",
              focusedId === comment.id
                ? "border-accent"
                : "border-line",
            )}
          >
            {comment.anchorText && (
              <button
                type="button"
                onClick={() => {
                  setFocusedId(comment.id);
                  focusCommentAnchor({
                    blockId: comment.blockId ?? null,
                    text: comment.anchorText ?? "",
                  });
                }}
                className="mb-1.5 block w-full border-l-2 border-line-strong pl-2 text-left text-[11.5px] text-faint transition-colors hover:border-accent hover:text-muted"
                title="定位到原文"
              >
                {comment.anchorText}
              </button>
            )}
            <div className="flex items-center gap-1.5 text-[11px] text-faint">
              <span className="text-[12px] font-medium text-muted">
                {comment.authorName ?? "访客"}
              </span>
              <span>·</span>
              <span>{relativeTime(comment.createdAt)}</span>
            </div>
            <p className="mt-1 whitespace-pre-wrap">
              <MentionText text={comment.body} />
            </p>
          </div>
        ))}
        {comments.length === 0 && (
          <p className="text-[12px] text-faint">还没有评论，来说两句。</p>
        )}
      </div>
      <form onSubmit={submit} className="mt-3">
        {anchor && (
          <div className="mb-2 flex items-start gap-2 rounded-md border border-line bg-surface px-3 py-2">
            <p className="min-w-0 flex-1 border-l-2 border-accent pl-2 text-[12px] leading-relaxed text-muted">
              {anchor.text}
            </p>
            <button
              type="button"
              onClick={() => setAnchor(null)}
              className="ghost-btn h-6 w-6 shrink-0 justify-center p-0 text-faint hover:text-ink"
              aria-label="取消引用"
            >
              <X size={13} />
            </button>
          </div>
        )}
        <textarea
          ref={textareaRef}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          rows={3}
          placeholder="写下你的评论…"
          className="lm-field w-full resize-none rounded-md px-3 py-2 text-[13px] outline-none placeholder:text-faint"
        />
        {error && <p className="mt-1 text-[12px] text-danger">{error}</p>}
        <div className="mt-2 flex justify-end">
          <button
            type="submit"
            disabled={busy || !body.trim()}
            className="h-8 rounded-md lm-btn-accent px-3 text-[12.5px] font-medium transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            发表评论
          </button>
        </div>
      </form>
    </section>
  );
}

export function ShareComments({
  token,
  pageId,
}: {
  token: string;
  pageId?: string;
}) {
  const query = pageId ? `?pageId=${encodeURIComponent(pageId)}` : "";
  return <CommentsPanel url={`/api/share/${token}/comments${query}`} />;
}

export function PageShareComments({ pageId }: { pageId: string }) {
  return <CommentsPanel url={`/api/pages/${pageId}/comments`} />;
}
