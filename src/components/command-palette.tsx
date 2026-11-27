"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MagnifyingGlass, Plus, Sparkles } from "@/components/ui/icons";
import { PageIcon } from "@/components/page-icon";
import type { SearchHit } from "@/lib/pages";
import { cn } from "@/lib/utils";
import { parseSearchQuery as parseSearch } from "@/lib/search-query";
import { searchOfflinePages } from "@/lib/offline-search";

type Item =
  | { kind: "page"; page: SearchHit }
  | { kind: "create"; title: string };

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchHit[]>([]);
  const [active, setActive] = useState(0);
  const [semantic, setSemantic] = useState(false);
  const [semanticBusy, setSemanticBusy] = useState(false);
  const [offlineSearch, setOfflineSearch] = useState(false);
  const parsed = useMemo(() => parseSearch(query), [query]);
  const hasFilters = Object.keys(parsed.filters).length > 0;
  const useSemantic = semantic && !hasFilters;
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setResults([]);
      setActive(0);
      setSemantic(false);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSemanticBusy(useSemantic);
      try {
        const params = new URLSearchParams({ q: parsed.text });
        for (const [key, value] of Object.entries(parsed.filters)) {
          params.set(key, value);
        }
        const res = await fetch(
          useSemantic
            ? `/api/search/semantic?q=${encodeURIComponent(parsed.text)}`
            : `/api/search?${params.toString()}`,
          { signal: controller.signal },
        );
        const data = (await res.json()) as { pages: SearchHit[] };
        setResults(data.pages);
        setOfflineSearch(false);
        setActive(0);
      } catch {
        if (!controller.signal.aborted) {
          setResults(await searchOfflinePages(parsed.text));
          setOfflineSearch(true);
          setActive(0);
        }
      } finally {
        setSemanticBusy(false);
      }
    }, useSemantic ? 450 : 120);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, open, semantic, parsed, useSemantic]);

  const items: Item[] = [
    ...(parsed.text
      ? [{ kind: "create" as const, title: parsed.text }]
      : [{ kind: "create" as const, title: "未命名页面" }]),
    ...results.map((page) => ({ kind: "page" as const, page })),
  ];

  const create = useCallback(
    async (title: string) => {
      const res = await fetch("/api/pages", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title }),
      });
      const data = (await res.json()) as { page: { id: string } };
      onClose();
      router.push(`/p/${data.page.id}`);
      router.refresh();
    },
    [onClose, router],
  );

  function choose(item: Item) {
    if (item.kind === "create") {
      void create(item.title);
    } else {
      onClose();
      const suffix = item.page.blockId
        ? `?highlight=${encodeURIComponent(item.page.blockId)}`
        : "";
      router.push(`/p/${item.page.id}${suffix}`);
    }
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, items.length - 1));
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const item = items[active];
      if (item) choose(item);
    }
  }

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-index="${active}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [active]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/25 px-4 pt-[12vh] backdrop-blur-[2px]"
      onMouseDown={onClose}
    >
      <div
        className="surface w-full max-w-[580px] animate-in overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <div className="p-2 pb-1">
          <div className="lm-field-wrap flex h-10 items-center gap-2 rounded-md px-3">
            <MagnifyingGlass size={16} className="text-faint" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索页面，或输入标题新建…"
              className="h-full flex-1 bg-transparent text-[14px] outline-none placeholder:text-faint"
            />
            <button
              type="button"
              onClick={() => setSemantic((value) => !value)}
              aria-pressed={semantic}
              title="用 AI 按语义重排候选页面"
              className={cn(
                "flex h-6 items-center gap-1 rounded-[var(--lm-radius-control)] px-1.5 text-[10.5px] transition-colors",
                semantic
                  ? "bg-accent-soft text-accent"
                  : "text-faint hover:bg-hover hover:text-muted",
              )}
            >
              <Sparkles size={12} />
              {semanticBusy ? "AI…" : "AI"}
            </button>
            <kbd className="rounded border border-line px-1.5 text-[10px] text-faint">
              ESC
            </kbd>
          </div>
        </div>

        <div ref={listRef} className="max-h-[46vh] overflow-y-auto p-1.5">
          {items.map((item, index) => (
            <button
              key={item.kind === "page" ? item.page.id : "create"}
              data-index={index}
              onMouseEnter={() => setActive(index)}
              onClick={() => choose(item)}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[13.5px]",
                active === index ? "bg-hover" : "",
              )}
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-md border border-line text-[12px] text-faint">
                {item.kind === "create" ? (
                  <Plus size={16} />
                ) : (
                  <PageIcon icon={item.page.icon} size={16} />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate">
                  {item.kind === "create" ? (
                    `新建「${item.title}」`
                  ) : (
                    <Highlight
                      text={item.page.title.trim() || "未命名"}
                      query={parsed.text}
                    />
                  )}
                </span>
                {item.kind === "page" && item.page.snippet && (
                  <span className="mt-0.5 block truncate text-[11.5px] text-faint">
                    <Highlight text={item.page.snippet} query={parsed.text} />
                  </span>
                )}
              </span>
              {item.kind === "create" ? (
                <span className="text-[11px] text-faint">新建</span>
              ) : (
                <span className="text-[11px] text-faint">页面</span>
              )}
            </button>
          ))}

          {query && results.length === 0 && (
            <p className="px-3 py-2 text-[12.5px] text-faint">没有匹配的页面</p>
          )}
        </div>
        {query.trim() && (
          <div className="border-t border-line px-3 py-2">
            <Link
              href={`/search?q=${encodeURIComponent(query)}`}
              onClick={onClose}
              className="text-[11.5px] text-faint transition-colors hover:text-ink"
            >
              在搜索结果页查看全部 →
            </Link>
            {offlineSearch && (
              <p className="mt-1.5 text-[10.5px] text-faint">
                离线索引 · 搜索最近同步的页面
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** Highlights every occurrence of the query inside a snippet. */
function Highlight({ text, query }: { text: string; query: string }) {
  const needle = query.trim();
  if (!needle) return <>{text}</>;

  const lower = text.toLowerCase();
  const target = needle.toLowerCase();
  const parts: ReactNode[] = [];
  let cursor = 0;
  let index = lower.indexOf(target);

  while (index >= 0) {
    if (index > cursor) parts.push(text.slice(cursor, index));
    parts.push(
      <mark
        key={index}
        className="rounded-[3px] bg-accent/15 px-0.5 text-ink"
      >
        {text.slice(index, index + needle.length)}
      </mark>,
    );
    cursor = index + needle.length;
    index = lower.indexOf(target, cursor);
  }

  if (cursor < text.length) parts.push(text.slice(cursor));
  return <>{parts}</>;
}