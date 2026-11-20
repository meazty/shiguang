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
  const [scrollable, setScrollable] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    setScrollable(el.scrollHeight > el.clientHeight + 4);
  }, [items]);

  const groups: { name: string; entries: Entry[] }[] = [];

  items.forEach((item, index) => {
    const name = item.group ?? "";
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
