"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { PartialBlock } from "@blocknote/core";
import { BlockNoteViewRaw as BlockNoteView } from "@blocknote/react";
import { useCreateBlockNote } from "@blocknote/react";
import { schema } from "@/components/editor/schema";
import { PageLinkProvider } from "@/components/editor/page-link";
import { codeHighlightExtension } from "@/components/editor/code-highlight";
import {
  collectReadonlyEmbeds,
  hydrateReadonlyEmbeds,
  normalizeReadonlyEmbeds,
} from "@/components/editor/readonly-embeds";
import { CodeBlockTools } from "@/components/editor/code-tools";
import { FileDownloadActions } from "@/components/editor/file-download-actions";
import { ChevronRight, MessageSquare } from "@/components/ui/icons";
import { PageIcon } from "@/components/page-icon";
import { ConfirmProvider } from "@/components/ui/confirm";
import { coverStyle, isImageCover } from "@/lib/covers";
import {
  COMMENT_FOCUS_HIGHLIGHT as COMMENT_HIGHLIGHT,
  findTextRange,
  highlightRegistry,
  useInlineCommentMarks,
} from "@/components/comment-marks";
import {
  emitCommentAnchor,
  selectComment,
  SHARE_COMMENT_EVENT,
  SHARE_COMMENT_FOCUS_EVENT,
  SHARE_COMMENT_SELECT_EVENT,
  type CommentAnchor,
} from "@/components/share/comment-anchor";
import { useShareWidthClass } from "@/components/share/share-width";
import {
  cachedFilePermission,
  DENIED_FILE_URL,
} from "@/lib/file-download-client";
import { cn } from "@/lib/utils";

export function ShareView({
  title,
  icon,
  cover,
  coverY,
  doc,
  updatedAt,
  label = "拾光 · 只读分享",
  commentable = false,
  shareToken,
  memberShare = false,
  crumbs = [],
  childPages = [],
}: {
  title: string;
  icon: string | null;
  cover: string | null;
  coverY: number;
  doc: string | null;
  updatedAt: string;
  label?: string;
  commentable?: boolean;
  shareToken?: string;
  memberShare?: boolean;
  crumbs?: Array<{ pageId: string; title: string }>;
  childPages?: Array<{ pageId: string; title: string; icon: string | null }>;
}) {
  const resolvePageLink = useCallback(
    (pageId: string) =>
      shareToken
        ? `/s/${shareToken}/p/${pageId}`
        : memberShare
          ? `/shared/${pageId}`
          : `/p/${pageId}`,
    [shareToken, memberShare],
  );
  const [dark, setDark] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const widthClass = useShareWidthClass();
  const editorWrapRef = useRef<HTMLDivElement>(null);
  useInlineCommentMarks(editorWrapRef, (id) => selectComment(id));
  const [selection, setSelection] = useState<{
    blockId: string | null;
    text: string;
    left: number;
    top: number;
  } | null>(null);

  useEffect(() => {
    const sync = () =>
      setDark(document.documentElement.classList.contains("dark"));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const wrap = editorWrapRef.current;
    if (!wrap) return;
    const clearHighlight = () => {
      highlightRegistry()?.delete(COMMENT_HIGHLIGHT);
    };
    let flashTimer: number | undefined;
    const locate = (anchor: CommentAnchor) => {
      const blockId = anchor.blockId;
      const block = blockId
        ? (wrap.querySelector(
            `[data-id="${CSS.escape(blockId)}"]`,
          ) as HTMLElement | null)
        : null;
      const scope = block ?? wrap;
      const range = findTextRange(scope, anchor.text);
      const target = range
        ? (range.startContainer.parentElement ?? scope)
        : block;
      if (!target) return;
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      clearHighlight();
      const HighlightCtor = (globalThis as { Highlight?: new (r: Range) => unknown })
        .Highlight;
      const registry = highlightRegistry();
      if (range && registry && HighlightCtor) {
        registry.set(COMMENT_HIGHLIGHT, new HighlightCtor(range));
      } else if (block) {
        // Text may have been edited since the comment; point at the block.
        const previousOutline = block.style.outline;
        const previousOffset = block.style.outlineOffset;
        block.style.outline =
          "2px solid color-mix(in srgb, var(--lm-accent) 45%, transparent)";
        block.style.outlineOffset = "-2px";
        window.clearTimeout(flashTimer);
        flashTimer = window.setTimeout(() => {
          block.style.outline = previousOutline;
          block.style.outlineOffset = previousOffset;
        }, 1600);
      }
    };
    const onFocus = (event: Event) => {
      const anchor = (event as CustomEvent<CommentAnchor>).detail;
      if (!anchor?.text) return;
      let attempts = 0;
      const tryLocate = () => {
        const pending =
          anchor.blockId &&
          !wrap.querySelector(`[data-id="${CSS.escape(anchor.blockId)}"]`);
        // Read-only embeds hydrate a tick after mount; wait for the block.
        if (pending && attempts < 20) {
          attempts += 1;
          window.setTimeout(tryLocate, 120);
          return;
        }
        locate(anchor);
      };
      tryLocate();
    };
    window.addEventListener(SHARE_COMMENT_FOCUS_EVENT, onFocus);
    window.addEventListener(SHARE_COMMENT_EVENT, clearHighlight);
    return () => {
      window.clearTimeout(flashTimer);
      window.removeEventListener(SHARE_COMMENT_FOCUS_EVENT, onFocus);
      window.removeEventListener(SHARE_COMMENT_EVENT, clearHighlight);
      clearHighlight();
    };
  }, []);

  useEffect(() => {
    if (!commentable) return;
    const wrap = editorWrapRef.current;
    if (!wrap) return;
    const clear = () => setSelection(null);
    const onSelect = () => {
      const active = window.getSelection();
      if (!active || active.isCollapsed || active.rangeCount === 0) {
        clear();
        return;
      }
      const range = active.getRangeAt(0);
      if (!wrap.contains(range.commonAncestorContainer)) {
        clear();
        return;
      }
      const text = active.toString().replace(/\s+/g, " ").trim().slice(0, 200);
      if (!text) {
        clear();
        return;
      }
      const node = range.commonAncestorContainer;
      const element =
        node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element);
      const blockId =
        element?.closest("[data-id]")?.getAttribute("data-id") ?? null;
      const rect = range.getBoundingClientRect();
      const left = Math.min(
        Math.max(rect.left + rect.width / 2, 64),
        window.innerWidth - 64,
      );
      setSelection({
        blockId,
        text,
        left,
        top: Math.max(rect.top, 44),
      });
    };
    let timer: number | undefined;
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(onSelect, 120);
    };
    document.addEventListener("mouseup", onSelect);
    document.addEventListener("keyup", onSelect);
    document.addEventListener("selectionchange", schedule);
    window.addEventListener("scroll", clear, true);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("mouseup", onSelect);
      document.removeEventListener("keyup", onSelect);
      document.removeEventListener("selectionchange", schedule);
      window.removeEventListener("scroll", clear, true);
    };
  }, [commentable]);

  const editor = useCreateBlockNote({
    extensions: [codeHighlightExtension],
    schema,
    initialContent: (() => {
      if (!doc) return undefined;
      try {
        const parsed = JSON.parse(doc) as unknown;
        if (Array.isArray(parsed) && parsed.length > 0) {
          return normalizeReadonlyEmbeds(parsed);
        }
      } catch {
        /* ignore */
      }
      return undefined;
    })(),
  });

  useEffect(() => {
    collectReadonlyEmbeds(doc);
    editor.isEditable = false;
    return hydrateReadonlyEmbeds(editor as never);
  }, [doc, editor]);

  // 只读分享页：允许下载的文件块点击后打开；禁止下载的给出提示。
  useEffect(() => {
    const wrap = editorWrapRef.current;
    if (!wrap) return;
    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const file = target?.closest<HTMLElement>('[data-content-type="file"]');
      if (!file) return;
      const blockId = file.closest<HTMLElement>(".bn-block")?.dataset.id;
      if (!blockId) return;
      const block = editor.getBlock(blockId);
      if (block?.type !== "file") return;
      const url = (block.props as { url?: string }).url;
      if (!url) return;
      if (url === DENIED_FILE_URL || cachedFilePermission(url) === false) {
        event.preventDefault();
        event.stopPropagation();
        setDownloadNotice("该文件已禁止下载");
        window.setTimeout(() => setDownloadNotice(null), 2600);
        return;
      }
      if (target?.closest(".bn-file-name-with-icon")) {
        event.preventDefault();
        window.open(url, "_blank", "noopener,noreferrer");
      }
    };
    wrap.addEventListener("click", onClick, true);
    return () => wrap.removeEventListener("click", onClick, true);
  }, [editor]);

  return (
    <ConfirmProvider>
      <div className="min-h-dvh bg-canvas">
      {cover && (
        <div
          className="h-[180px] w-full md:h-[240px]"
          style={{
            ...coverStyle(cover),
            backgroundPosition: isImageCover(cover)
              ? `50% ${coverY}%`
              : undefined,
          }}
        />
      )}

      <div
        className={cn(
          "mx-auto w-full px-6 pb-16 md:px-10",
          widthClass,
          cover ? "pt-0" : "pt-10",
        )}
      >
        <p className="mb-5 pt-6 text-[11px] uppercase tracking-[0.16em] text-faint">
          {label}
        </p>

        {crumbs.length > 0 && (
          <nav
            aria-label="页面路径"
            className="mb-2 flex flex-wrap items-center gap-0.5 text-[12px] text-muted"
          >
            {crumbs.map((crumb, index) => (
              <span
                key={crumb.pageId}
                className="flex min-w-0 items-center gap-0.5"
              >
                {index > 0 && (
                  <ChevronRight size={11} className="shrink-0 text-faint" />
                )}
                <Link
                  href={resolvePageLink(crumb.pageId)}
                  className="max-w-[200px] truncate rounded-[var(--lm-radius-control)] px-1 py-0.5 transition-colors hover:bg-hover hover:text-ink"
                >
                  {crumb.title.trim() || "未命名"}
                </Link>
              </span>
            ))}
          </nav>
        )}

        {icon && (
          <div className="mb-2 flex h-16 w-16 items-center justify-center rounded-lg text-[44px] leading-none">
            {icon}
          </div>
        )}

        <h1 className="text-[34px] font-semibold leading-tight tracking-[-0.02em]">
          {title.trim() || "未命名"}
        </h1>

        <div ref={editorWrapRef} className="lumen-editor relative mt-4">
          <PageLinkProvider resolve={resolvePageLink}>
            <BlockNoteView
              editor={editor}
              editable={false}
              theme={dark ? "dark" : "light"}
              formattingToolbar={false}
              linkToolbar={false}
              slashMenu={false}
              sideMenu={false}
              filePanel={false}
              tableHandles={false}
              emojiPicker={false}
              comments={false}
            />
          </PageLinkProvider>
          <CodeBlockTools containerRef={editorWrapRef} readOnly />
          <FileDownloadActions editor={editor} containerRef={editorWrapRef} />
        </div>

        {childPages.length > 0 && (
          <section className="mt-10">
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-faint">
              子页面 · {childPages.length}
            </p>
            <ul className="mt-2 space-y-0.5">
              {childPages.map((child) => (
                <li key={child.pageId}>
                  <Link
                    href={resolvePageLink(child.pageId)}
                    className="group flex h-8 items-center gap-2 rounded-[var(--lm-radius-control)] pl-1 pr-2 transition-colors hover:bg-hover"
                  >
                    <PageIcon icon={child.icon} size={15} />
                    <span className="min-w-0 flex-1 truncate text-[13px] text-ink">
                      {child.title.trim() || "未命名"}
                    </span>
                    <ChevronRight
                      size={12}
                      className="shrink-0 text-faint transition-colors group-hover:text-muted"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="mt-14 border-t border-line pt-5 text-[11.5px] text-faint">
          最后更新于{" "}
          {new Date(updatedAt).toLocaleString("zh-CN", {
            dateStyle: "medium",
            timeStyle: "short",
          })}
        </p>
      </div>

      {downloadNotice && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-[var(--lm-radius-control)] border border-line bg-surface px-3 py-2 text-[11.5px] text-muted shadow-[0_6px_24px_rgba(15,15,15,0.12)]">
          {downloadNotice}
        </div>
      )}
      {commentable && selection && (
        <button
          type="button"
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => {
            const anchor = {
              blockId: selection.blockId,
              text: selection.text,
            };
            setSelection(null);
            emitCommentAnchor(anchor);
          }}
          style={{
            left: selection.left,
            top: selection.top,
            transform: "translate(-50%, calc(-100% - 10px))",
          }}
          className="fixed z-40 flex h-8 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-[12px] text-ink shadow-[var(--shadow)] transition-colors hover:bg-hover"
          aria-label="评论选中内容"
        >
          <MessageSquare size={13} className="text-accent" />
          评论
        </button>
      )}
      </div>
    </ConfirmProvider>
  );
}
