"use client";

import { useEffect, useMemo, useState } from "react";
import type {
  DefaultReactSuggestionItem,
  SuggestionMenuProps,
} from "@blocknote/react";
import { cn } from "@/lib/utils";

type Entry = { item: DefaultReactSuggestionItem; index: number };
type Column = { name: string; entries: Entry[] };

export function LumenSlashMenu({
  items,
  selectedIndex,
  onItemClick,
  loadingState,
}: SuggestionMenuProps<DefaultReactSuggestionItem>) {
  const [active, setActive] = useState(selectedIndex ?? 0);
  const signature = items.map((item) => item.title).join("|");

  useEffect(() => {
    setActive(selectedIndex ?? 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  // BlockNote default items come with many group names; fold them into a
  // small, predictable set so the menu reads like a short outline.
  const canonicalGroup = (name: string | undefined) => {
    const value = name ?? "";
    if (value === "插入") return "插入";
    if (value === "标题" || value === "副标题") return "标题";
    if (value === "媒体" || value === "高级功能") return "媒体与表格";
    if (value === "AI") return "AI";
    return "基础";
  };

  const columns = useMemo(() => {
    const next: Column[] = [];
    items.forEach((item, index) => {
      const name = canonicalGroup(item.group);
      let group = next.find((candidate) => candidate.name === name);
      if (!group) {
        group = { name, entries: [] };
        next.push(group);
      }
      group.entries.push({ item, index });
    });
    return next;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      const currentColumn = columns.findIndex((column) =>
        column.entries.some((entry) => entry.index === active),
      );
      if (currentColumn < 0) return;
      const currentRow = columns[currentColumn].entries.findIndex(
        (entry) => entry.index === active,
      );

      if (event.key === "ArrowDown") {
        event.preventDefault();
        event.stopPropagation();
        const next = columns[currentColumn].entries[
          Math.min(currentRow + 1, columns[currentColumn].entries.length - 1)
        ];
        if (next) setActive(next.index);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        event.stopPropagation();
        const next = columns[currentColumn].entries[Math.max(currentRow - 1, 0)];
        if (next) setActive(next.index);
      } else if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        const target = columns[currentColumn + (event.key === "ArrowRight" ? 1 : -1)];
        if (!target) return;
        event.preventDefault();
        event.stopPropagation();
        const next = target.entries[Math.min(currentRow, target.entries.length - 1)];
        if (next) setActive(next.index);
      } else if (event.key === "Enter" && !event.shiftKey) {
        const entry = columns
          .flatMap((column) => column.entries)
          .find((candidate) => candidate.index === active);
        if (!entry) return;
        event.preventDefault();
        event.stopPropagation();
        onItemClick?.(entry.item);
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [active, columns, onItemClick]);

  return (
    <div
      className="lm-menu is-horizontal"
      role="listbox"
      aria-label="插入区块"
    >
      {loadingState === "loading-initial" && (
        <div className="lm-menu-empty">加载中…</div>
      )}
      {loadingState !== "loading-initial" && items.length === 0 && (
        <div className="lm-menu-empty">没有匹配的区块</div>
      )}

      {columns.map((group) => (
        <div key={group.name || "default"} className="lm-menu-group">
          {group.name && (
            <div className="lm-menu-group-label">{group.name}</div>
          )}
          {group.entries.map(({ item, index }) => (
            <button
              key={`${item.title}-${index}`}
              type="button"
              role="option"
              title={item.title}
              aria-selected={index === active}
              className={cn(
                "lm-menu-item",
                index === active && "is-active",
              )}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActive(index)}
              onClick={() => onItemClick?.(item)}
            >
              <span className="lm-menu-icon">{item.icon}</span>
              <span className="lm-menu-body">
                <span className="lm-menu-title">{item.title}</span>
              </span>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
