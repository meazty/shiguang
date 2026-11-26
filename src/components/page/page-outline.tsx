"use client";

import { useEffect, useMemo, useState } from "react";
import type { BlockNoteEditor } from "@blocknote/core";
import { ListBullet, X } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

type OutlineItem = {
  id: string;
  level: number;
  text: string;
};

function contentText(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(contentText).join("");
  if (value && typeof value === "object") {
    const record = value as { text?: unknown; content?: unknown };
    if (typeof record.text === "string") return record.text;
    if (record.content) return contentText(record.content);
  }
  return "";
}

function collectOutline(blocks: unknown): OutlineItem[] {
  const items: OutlineItem[] = [];
  const walk = (list: unknown) => {
    if (!Array.isArray(list)) return;
    for (const raw of list) {
      if (!raw || typeof raw !== "object") continue;
      const block = raw as {
        id?: string;
        type?: string;
        props?: { level?: number };
        content?: unknown;
        children?: unknown;
      };
      if (block.type === "heading" && block.id) {
        const text = contentText(block.content).trim();
        if (text) {
          items.push({
            id: block.id,
            level: Math.min(4, Math.max(1, Number(block.props?.level) || 1)),
            text,
          });
        }
      }
      walk(block.children);
    }
  };
  walk(blocks);
  return items;
}

export function PageOutline({
  editor,
}: {
  editor: BlockNoteEditor<any, any, any>;
}) {
  const [items, setItems] = useState<OutlineItem[]>(() =>
    collectOutline(editor.document),
  );
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => setItems(collectOutline(editor.document));
    sync();
    return editor.onChange(sync);
  }, [editor]);

  useEffect(() => {
    if (items.length < 2) return;
    const scroller =
      document.querySelector<HTMLElement>(".app-content") ?? window;
    let frame = 0;
    const update = () => {
      frame = 0;
      let current: OutlineItem | null = null;
      for (const item of items) {
        const element = document.querySelector<HTMLElement>(
          `.bn-block[data-id="${CSS.escape(item.id)}"]`,
        );
        if (!element) continue;
        if (element.getBoundingClientRect().top <= 180) current = item;
      }
      setActiveId(current?.id ?? items[0]?.id ?? null);
    };
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(update);
    };
    update();
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      if (frame) cancelAnimationFrame(frame);
      scroller.removeEventListener("scroll", onScroll);
    };
  }, [items]);

  const visible = useMemo(() => items.length >= 2, [items]);

  if (!visible) return null;

  const jump = (id: string) => {
    const element = document.querySelector<HTMLElement>(
      `.bn-block[data-id="${CSS.escape(id)}"]`,
    );
    element?.scrollIntoView({ behavior: "smooth", block: "start" });
    setActiveId(id);
  };

  return (
    <div className="pointer-events-none fixed right-4 top-1/2 z-20 hidden -translate-y-1/2 xl:block">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="pointer-events-auto flex h-9 items-center gap-1.5 rounded-[var(--lm-radius-control)] border border-line bg-bg/90 px-3 text-[11px] text-faint shadow-[0_2px_10px_rgba(15,15,15,0.06)] backdrop-blur transition-colors hover:text-ink"
        >
          <ListBullet size={14} />
          目录
        </button>
      ) : (
        <div className="pointer-events-auto flex max-h-[62vh] w-[258px] flex-col overflow-hidden rounded-[var(--lm-radius-card)] border border-line bg-bg/95 shadow-[0_10px_40px_rgba(15,15,15,0.12)] backdrop-blur">
          <div className="flex items-center justify-between border-b border-line px-3 py-2.5">
            <span className="flex items-center gap-1.5 text-[11.5px] font-medium text-ink">
              <ListBullet size={13} />
              页面大纲
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="关闭大纲"
              className="flex h-5 w-5 items-center justify-center rounded text-faint transition-colors hover:bg-hover hover:text-ink"
            >
              <X size={12} />
            </button>
          </div>
          <div className="overflow-y-auto p-1.5">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => jump(item.id)}
                className={cn(
                  "flex w-full items-center rounded-[var(--lm-radius-control)] py-1.5 pr-2 text-left text-[11.5px] leading-snug transition-colors",
                  activeId === item.id
                    ? "bg-hover font-medium text-ink"
                    : "text-faint hover:bg-hover hover:text-ink",
                )}
                style={{ paddingLeft: `${8 + (item.level - 1) * 12}px` }}
              >
                <span className="line-clamp-2">{item.text}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
