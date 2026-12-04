"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { PageIcon } from "@/components/page-icon";
import { preloadPageView } from "@/components/page/page-client";
import { CalendarDays, Clock, FileText, Star } from "@/components/ui/icons";
import { coverStyle, isImageCover } from "@/lib/covers";
import { cn, relativeTime } from "@/lib/utils";

export type HomePageItem = {
  id: string;
  title: string;
  icon: string | null;
  cover?: string | null;
  pinned: boolean;
  parentId: string | null;
  tags: string[];
  updatedAt: string;
};

type Tab = "recent" | "favorites" | "diary" | "notes";

const TABS: { key: Tab; label: string; icon: React.ReactNode }[] = [
  { key: "recent", label: "最近更新", icon: <Clock size={16} /> },
  { key: "favorites", label: "收藏", icon: <Star size={16} /> },
  { key: "diary", label: "日记", icon: <CalendarDays size={16} /> },
  { key: "notes", label: "笔记", icon: <FileText size={16} /> },
];

export function HomeTabs({
  pages,
  initialTag = null,
}: {
  pages: HomePageItem[];
  initialTag?: string | null;
}) {
  const [tab, setTab] = useState<Tab>("recent");
  const [tagFilter, setTagFilter] = useState<string | null>(initialTag);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Cover files can disappear after SSR; errors raised before hydration
    // never reach the React handler, so sweep for already-failed images.
    listRef.current
      ?.querySelectorAll<HTMLImageElement>("img[data-cover]")
      .forEach((img) => {
        if (img.complete && img.naturalWidth === 0) img.style.display = "none";
      });
  });

  const groups = useMemo(() => {
    const sorted = [...pages].sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const diaryParentIds = new Set(
      sorted
        .filter((page) => page.title.trim() === "日记")
        .map((page) => page.id),
    );
    const days = new Set<string>();
    for (let index = 0; index < 7; index += 1) {
      const date = new Date();
      date.setDate(date.getDate() - index);
      days.add(
        [
          date.getFullYear(),
          String(date.getMonth() + 1).padStart(2, "0"),
          String(date.getDate()).padStart(2, "0"),
        ].join("-"),
      );
    }
    return {
      recent: sorted,
      favorites: sorted.filter((page) => page.pinned),
      diary: sorted.filter(
        (page) =>
          Boolean(page.parentId && diaryParentIds.has(page.parentId)) &&
          days.has(page.title.trim()),
      ),
      notes: sorted.filter(
        (page) => new Date(page.updatedAt).getTime() >= weekAgo,
      ),
    };
  }, [pages]);

  const tags = useMemo(
    () =>
      Array.from(new Set(pages.flatMap((page) => page.tags ?? []))).sort(
        (a, b) => a.localeCompare(b, "zh-CN"),
      ),
    [pages],
  );
  const items = groups[tab].filter(
    (page) => !tagFilter || page.tags.includes(tagFilter),
  );
  const favoritesTab = tab === "favorites";
  const empty =
    tab === "favorites"
      ? "还没有收藏的页面"
      : tab === "diary"
        ? "最近 7 天还没有日记"
        : tab === "notes"
          ? "最近一周还没有笔记"
          : "还没有笔记";

  return (
    <section className="mt-11">
      <div className="flex items-center gap-1 overflow-x-auto border-b border-line pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={cn(
              "flex shrink-0 items-center gap-2 whitespace-nowrap rounded-[var(--lm-radius-control)] px-3 py-1.5 text-[13.5px] transition-colors",
              tab === item.key
                ? "bg-accent-soft font-medium text-accent"
                : "text-faint hover:bg-hover/70 hover:text-muted",
            )}
          >
            <span
              className={cn(
                "flex items-center",
                tab === item.key ? "text-accent" : "text-faint",
              )}
            >
              {item.icon}
            </span>
            {item.label}
            <span
              className={cn(
                "min-w-[18px] rounded-full px-1 py-0.5 text-center text-[10.5px] tabular-nums",
                tab === item.key
                  ? "bg-canvas text-accent"
                  : "bg-surface/70 text-faint",
              )}
            >
              {groups[item.key].length}
            </span>
          </button>
        ))}
      </div>

      {tab === "diary" && (
        <div className="flex justify-end pt-2">
          <Link
            href="/diary"
            className="inline-flex items-center gap-1 text-[11.5px] text-accent transition-opacity hover:opacity-80"
          >
            <CalendarDays size={13} />
            月历视图
          </Link>
        </div>
      )}

      {tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-3">
          <button
            type="button"
            onClick={() => setTagFilter(null)}
            className={cn(
              "h-6 rounded-full border px-2 text-[11.5px] transition-colors",
              !tagFilter
                ? "border-ink lm-btn-accent"
                : "border-line text-faint hover:text-muted",
            )}
          >
            全部
          </button>
          {tags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setTagFilter(tagFilter === tag ? null : tag)}
              className={cn(
                "h-6 rounded-full border px-2 text-[11.5px] transition-colors",
                tagFilter === tag
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-line text-faint hover:text-muted",
              )}
            >
              #{tag}
            </button>
          ))}
        </div>
      )}

      {items.length === 0 ? (
        <div className="mt-3 rounded-lg border border-dashed border-line-strong px-6 py-16 text-center">
          <p className="text-[14px] text-muted">
            {tagFilter ? "这个标签下还没有页面" : empty}
          </p>
          <p className="mt-1 text-[12.5px] text-faint">
            点击「新建页面」开始，或按 ⌘K 随时搜索
          </p>
        </div>
      ) : (
        <div ref={listRef} className="mt-2">
          {items.map((page) => (
            <Link
              key={page.id}
              href={`/p/${page.id}`}
              onPointerEnter={preloadPageView}
              onFocus={preloadPageView}
              className="group flex h-[34px] items-center gap-2.5 rounded-md px-2 transition-colors hover:bg-hover"
            >
              <span className="flex w-[20px] shrink-0 items-center justify-center">
                {favoritesTab ? (
                  <Star
                    size={13}
                    className="fill-current text-accent"
                  />
                ) : (
                  <PageIcon icon={page.icon} size={18} />
                )}
              </span>
              <span className="min-w-0 flex-1 truncate text-[14px]">
                {page.title.trim() || "未命名"}
              </span>
              {page.cover &&
                (isImageCover(page.cover) ? (
                  <img
                    src={page.cover}
                    alt=""
                    data-cover
                    onError={(event) => {
                      event.currentTarget.style.display = "none";
                    }}
                    className="h-7 w-10 shrink-0 rounded-[var(--lm-radius-control)] border border-line object-cover"
                  />
                ) : (
                  <span
                    aria-hidden
                    style={coverStyle(page.cover)}
                    className="h-7 w-10 shrink-0 rounded-[var(--lm-radius-control)] border border-line"
                  />
                ))}
              <span className="shrink-0 text-[11.5px] text-faint">
                {relativeTime(page.updatedAt)}
              </span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
