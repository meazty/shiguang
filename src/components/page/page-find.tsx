"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { BlockNoteEditor } from "@blocknote/core";
import { MagnifyingGlass, X } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

type Match = { id: string; text: string };

function textOf(block: unknown): string {
  if (!block || typeof block !== "object") return "";
  const item = block as { content?: unknown; children?: unknown };
  const content = Array.isArray(item.content)
    ? item.content
        .map((node) => {
          if (!node || typeof node !== "object") return "";
          const inline = node as { text?: string; content?: unknown };
          return `${inline.text ?? ""}${textOf(inline)}`;
        })
        .join("")
    : "";
  const children = Array.isArray(item.children)
    ? item.children.map((child) => textOf(child)).join("\n")
    : "";
  return `${content}\n${children}`;
}

export function PageFind({
  editor,
  open,
  onClose,
}: {
  editor: BlockNoteEditor<any, any, any>;
  open: boolean;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const matches = useMemo<Match[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return editor.document
      .map((block) => ({ id: block.id, text: textOf(block) }))
      .filter((block) => block.text.toLowerCase().includes(q))
      .map((block) => ({ id: block.id, text: block.text.trim() }));
  }, [editor, query]);

  useEffect(() => {
    if (!open) return;
    setIndex(0);
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [open]);

  useEffect(() => {
    setIndex(0);
  }, [query]);

  function jump(nextIndex: number) {
    if (matches.length === 0) return;
    const safe = ((nextIndex % matches.length) + matches.length) % matches.length;
    setIndex(safe);
    const match = matches[safe];
    editor.setTextCursorPosition(match.id, "start");
    const element = document.querySelector<HTMLElement>(
      `.bn-block[data-id="${match.id}"]`,
    );
    element?.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  if (!open) return null;

  return (
    <div className="lm-find">
      <div className="lm-find-row">
        <MagnifyingGlass size={15} className="shrink-0 text-faint" />
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") onClose();
            if (event.key === "Enter") {
              event.preventDefault();
              jump(index + (event.shiftKey ? -1 : 1));
            }
          }}
          placeholder="在当前页面查找…"
          className="min-w-0 flex-1 bg-transparent text-[12.5px] text-ink outline-none placeholder:text-faint"
        />
        <span className="w-[56px] shrink-0 text-right text-[11px] tabular-nums text-faint">
          {query.trim()
            ? matches.length === 0
              ? "无结果"
              : `${index + 1} / ${matches.length}`
            : ""}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭查找"
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-faint transition-colors hover:bg-hover hover:text-ink"
        >
          <X size={13} />
        </button>
      </div>
      {index >= 0 && matches[index] && (
        <p className="lm-find-hint truncate">{matches[index].text}</p>
      )}
    </div>
  );
}
