"use client";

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
              title={item.title}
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
              </span>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
