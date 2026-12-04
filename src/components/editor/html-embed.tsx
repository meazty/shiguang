"use client";

import { useEffect, useRef, useState } from "react";
import { createReactBlockSpec } from "@blocknote/react";

function documentFor(html: string, dark: boolean): string {
  if (/<html[\s>]/i.test(html)) return html;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    :root { color-scheme: ${dark ? "dark" : "light"}; }
    body { margin: 0; padding: 14px 16px; font: 14px/1.65 -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; color: ${dark ? "#d4d4d4" : "#37352f"}; background: transparent; }
    img, video, svg { max-width: 100%; height: auto; }
    pre { overflow: auto; }
    a { color: ${dark ? "#7fc4b2" : "#2f6f63"}; }
    html { scrollbar-width: thin; scrollbar-color: rgba(155, 154, 151, 0.5) transparent; }
    ::-webkit-scrollbar { width: 6px; height: 6px; background: transparent; }
    ::-webkit-scrollbar-button { width: 0; height: 0; display: none; }
    ::-webkit-scrollbar-track,
    ::-webkit-scrollbar-track-piece,
    ::-webkit-scrollbar-corner { background: transparent; }
    ::-webkit-scrollbar-thumb {
      background: transparent;
      border-radius: 999px;
    }
    html:hover ::-webkit-scrollbar-thumb {
      background: rgba(155, 154, 151, 0.45);
    }
    ::-webkit-scrollbar-thumb:hover { background: rgba(155, 154, 151, 0.72); }
  </style></head><body>${html}</body></html>`;
}

function HtmlEmbedView({
  block,
  editor,
}: {
  block: {
    props: { html?: string; height?: number | string; width?: number | string };
  };
  editor: {
    isEditable?: boolean;
    updateBlock: (...args: any[]) => void;
  };
}) {
  const html = String(block.props.html ?? "");
  const readOnly = editor.isEditable === false;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(html);
  const [size, setSize] = useState(() => ({
    width: Number(block.props.width ?? 0),
    height: Number(block.props.height ?? 260) || 260,
  }));
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const wrapRef = useRef<HTMLDivElement>(null);
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const sync = () =>
      setDark(document.documentElement.classList.contains("dark"));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    window.addEventListener("lumen:settings", sync);
    return () => {
      observer.disconnect();
      window.removeEventListener("lumen:settings", sync);
    };
  }, []);


  function startResize(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startY = event.clientY;
    const startWidth =
      sizeRef.current.width || wrapRef.current?.offsetWidth || 640;
    const startHeight = sizeRef.current.height;
    const maxWidth =
      wrapRef.current?.parentElement?.clientWidth ?? startWidth;
    const move = (moveEvent: PointerEvent) => {
      const nextWidth = Math.max(
        200,
        Math.min(maxWidth, startWidth + moveEvent.clientX - startX),
      );
      const nextHeight = Math.max(
        80,
        Math.min(1200, startHeight + moveEvent.clientY - startY),
      );
      setSize({ width: nextWidth, height: nextHeight });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      const next = sizeRef.current;
      editor.updateBlock(block, {
        props: { width: next.width, height: next.height },
      });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  function save() {
    editor.updateBlock(block, {
      props: { html: draft },
    });
    setEditing(false);
  }

  return (
    <div
      ref={wrapRef}
      style={{ width: size.width ? `${size.width}px` : "100%" }}
      className="lm-html-embed relative my-2 max-w-full overflow-hidden rounded-[var(--lm-radius-card)] border border-line bg-bg"
    >
      <div className="flex items-center justify-between gap-3 border-b border-line px-3 py-1.5 text-[10.5px] uppercase tracking-[0.12em] text-faint">
        <span>HTML 片段</span>
        <div className="flex items-center gap-2 normal-case tracking-normal">
          {editing ? (
            <>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="lm-btn-ghost h-6 px-2 text-[10.5px]"
              >
                取消
              </button>
              <button
                type="button"
                onClick={save}
                className="lm-btn-accent h-6 rounded px-2 text-[10.5px]"
              >
                保存
              </button>
            </>
          ) : (
            <>
              <span className="text-[10px] text-faint">沙箱预览</span>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => {
                    setDraft(html);
                    setEditing(true);
                  }}
                  className="lm-btn-ghost h-6 px-2 text-[10.5px]"
                >
                  编辑源码
                </button>
              )}
            </>
          )}
        </div>
      </div>
      {editing ? (
        <div className="space-y-2 p-2">
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            spellCheck={false}
            className="lm-field h-56 w-full resize-y rounded p-2.5 font-mono text-[11.5px] leading-relaxed outline-none"
            placeholder="<div>HTML</div>"
          />
          <p className="text-[10.5px] text-faint">
            脚本不会执行；保存后立即更新沙箱预览。
          </p>
        </div>
      ) : html.trim() ? (
        <>
          <iframe
            title="HTML 片段预览"
            sandbox=""
            referrerPolicy="no-referrer"
            loading="lazy"
            srcDoc={documentFor(html, dark)}
            style={{ height: Math.max(80, Math.min(1200, size.height)) }}
            className="block w-full border-0 bg-transparent"
          />
          {!readOnly && (
            <div
              role="separator"
              aria-label="调整 HTML 片段大小"
              onPointerDown={startResize}
              className="absolute bottom-0 right-0 h-4 w-4 cursor-nwse-resize touch-none text-faint/70 hover:text-accent"
              title="拖动调整大小"
            >
              <svg viewBox="0 0 16 16" className="h-4 w-4">
                <path
                  d="M14 2 2 14M14 7 7 14"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  fill="none"
                />
              </svg>
            </div>
          )}
        </>
      ) : (
        <div className="px-4 py-6 text-center text-[12px] text-faint">
          {readOnly ? "空 HTML 片段" : "空 HTML 块，点击「编辑源码」开始。"}
        </div>
      )}
    </div>
  );
}

export const HtmlEmbed = createReactBlockSpec(
  {
    type: "htmlEmbed",
    propSchema: {
      html: { default: "" },
      height: { default: 260 },
      width: { default: 0 },
    },
    content: "inline",
  },
  {
    render: ({ block, editor }) => (
      <HtmlEmbedView block={block} editor={editor} />
    ),
  },
);
