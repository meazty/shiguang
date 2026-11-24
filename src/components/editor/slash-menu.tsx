"use client";

import { useEffect, useRef, useState } from "react";
import type {
  DefaultReactSuggestionItem,
  SuggestionMenuProps,
} from "@blocknote/react";
import { cn } from "@/lib/utils";

type Entry = { item: DefaultReactSuggestionItem; index: number };

export function LumenSlashMenu({
  items,
  selectedIndex,
  onItemClick,
  loadingState,
}: SuggestionMenuProps<DefaultReactSuggestionItem>) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const [scrollable, setScrollable] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    setScrollable(el.scrollHeight > el.clientHeight + 4);
  }, [items]);

  // keep the highlighted row visible when navigating with the keyboard
  useEffect(() => {
    if (selectedIndex === undefined) return;
    const el = itemRefs.current.get(selectedIndex);
    if (!el) return;
    const container = scrollRef.current;
    if (!container) return;
    const itemTop = el.offsetTop;
    const itemBottom = itemTop + el.offsetHeight;
    if (itemTop < container.scrollTop) {
      container.scrollTop = itemTop - 4;
    } else if (itemBottom > container.scrollTop + container.clientHeight) {
      container.scrollTop = itemBottom - container.clientHeight + 4;
    }
  }, [selectedIndex]);

  // BlockNote default items come with many group names; fold them into a
  // small, predictable set so the menu reads like a short outline.
  const canonicalGroup = (name: string | undefined) => {
    const value = name ?? "";
    if (value === "插入") return "插入";
    if (value === "标题" || value === "副标题") return "标题";
    if (value === "媒体") return "媒体";
    if (value === "高级功能") return "高级";
    return "基础";
  };

  const groups: { name: string; entries: Entry[] }[] = [];

  items.forEach((item, index) => {
    const name = canonicalGroup(item.group);
    let group = groups.find((candidate) => candidate.name === name);
    if (!group) {
      group = { name, entries: [] };
      groups.push(group);
    }
    group.entries.push({ item, index });
  });

  return (
    <div
      ref={scrollRef}
      className={cn("lm-menu", scrollable && "is-scrollable")}
      role="listbox"
      aria-label="插入区块"
    >
      {loadingState === "loading-initial" && (
        <div className="lm-menu-empty">加载中…</div>
      )}
      {loadingState !== "loading-initial" && items.length === 0 && (
        <div className="lm-menu-empty">没有匹配的区块</div>
      )}

      {groups.map((group) => (
        <div key={group.name || "default"} className="lm-menu-group">
          {group.name && (
            <div className="lm-menu-group-label">{group.name}</div>
          )}
          {group.entries.map(({ item, index }) => (
            <button
              key={`${item.title}-${index}`}
              ref={(element) => {
                if (element) itemRefs.current.set(index, element);
                else itemRefs.current.delete(index);
              }}
              type="button"
              role="option"
              aria-selected={index === selectedIndex}
              className={cn(
                "lm-menu-item",
                index === selectedIndex && "is-active",
              )}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onItemClick?.(item)}
            >
              <span className="lm-menu-icon">{item.icon}</span>
              <span className="lm-menu-body">
                <span className="lm-menu-title">{item.title}</span>
                {item.subtext && (
                  <span className="lm-menu-sub">{item.subtext}</span>
                )}
              </span>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
