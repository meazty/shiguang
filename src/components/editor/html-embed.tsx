"use client";

import { createReactBlockSpec } from "@blocknote/react";

function documentFor(html: string): string {
  if (/<html[\s>]/i.test(html)) return html;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    :root { color-scheme: light dark; }
    body { margin: 0; padding: 14px 16px; font: 14px/1.65 -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; color: #37352f; background: transparent; }
    img, video, svg { max-width: 100%; height: auto; }
    pre { overflow: auto; }
    a { color: #2f6f63; }
  </style></head><body>${html}</body></html>`;
}

export const HtmlEmbed = createReactBlockSpec(
  {
    type: "htmlEmbed",
    propSchema: {
      html: { default: "" },
      height: { default: 260 },
    },
    content: "none",
  },
  {
    render: ({ block }) => {
      const html = block.props.html;
      if (!html.trim()) {
        return (
          <div className="my-2 rounded-[var(--lm-radius-card)] border border-dashed border-line-strong px-4 py-6 text-center text-[12px] text-faint">
            空 HTML 块
          </div>
        );
      }
      return (
        <div className="lm-html-embed my-2 overflow-hidden rounded-[var(--lm-radius-card)] border border-line bg-bg">
          <div className="flex items-center justify-between border-b border-line px-3 py-1.5 text-[10.5px] uppercase tracking-[0.12em] text-faint">
            <span>HTML 片段</span>
            <span className="normal-case tracking-normal">沙箱预览</span>
          </div>
          <iframe
            title="HTML 片段预览"
            sandbox=""
            referrerPolicy="no-referrer"
            loading="lazy"
            srcDoc={documentFor(html)}
            style={{ height: Math.max(80, Math.min(1200, block.props.height)) }}
            className="block w-full border-0 bg-white"
          />
        </div>
      );
    },
  },
);
