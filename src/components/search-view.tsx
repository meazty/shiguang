"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MagnifyingGlass } from "@/components/ui/icons";
import { PageIcon } from "@/components/page-icon";
import type { SearchHit } from "@/lib/pages";
import { parseSearchQuery } from "@/lib/search-query";
import { relativeTime } from "@/lib/utils";

export function SearchView({ initialQuery = "" }: { initialQuery?: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [ran, setRan] = useState(false);

  async function search(value: string) {
    const parsed = parseSearchQuery(value);
    const params = new URLSearchParams({ q: parsed.text });
    for (const [key, filter] of Object.entries(parsed.filters)) {
      params.set(key, filter);
    }
    setLoading(true);
    setRan(true);
    try {
      const response = await fetch(`/api/search?${params.toString()}`);
      const data = (await response.json()) as { pages?: SearchHit[] };
      setResults(data.pages ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialQuery) void search(initialQuery);
  }, [initialQuery]);

  const parsed = parseSearchQuery(query);

  return (
    <div className="page-shell mx-auto w-full px-6 py-10 md:px-10">
      <p className="text-[12px] tracking-wide text-faint">全文检索</p>
      <h1 className="mt-1.5 text-[28px] font-bold leading-tight tracking-[-0.02em]">
        搜索
      </h1>

      <form
        className="mt-6 flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void search(query);
        }}
      >
        <div className="lm-field-wrap flex h-10 flex-1 items-center gap-2 px-3">
          <MagnifyingGlass size={16} className="text-faint" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索页面，或输入 tag:设计 / before:2026-11-01 / has:image"
            className="h-full min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-faint"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="h-10 rounded-[var(--lm-radius-control)] bg-ink px-4 text-[13px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {loading ? "搜索中…" : "搜索"}
        </button>
      </form>

      {(parsed.filters.tag ||
        parsed.filters.before ||
        parsed.filters.after ||
        parsed.filters.has) && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {Object.entries(parsed.filters).map(([key, value]) => (
            <span
              key={key}
              className="rounded-full border border-line px-2 py-0.5 text-[11px] text-faint"
            >
              {key}: {value}
            </span>
          ))}
        </div>
      )}

      <div className="mt-6">
        {!ran ? (
          <p className="py-10 text-center text-[12.5px] text-faint">
            输入关键词，支持按标签、日期和图片筛选
          </p>
        ) : loading ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="h-14 animate-pulse rounded-md bg-surface"
              />
            ))}
          </div>
        ) : results.length === 0 ? (
          <p className="py-10 text-center text-[12.5px] text-faint">
            没有找到匹配的页面
          </p>
        ) : (
          <>
            <p className="mb-2 text-[11.5px] text-faint">
              {results.length} 个结果
            </p>
            <div className="overflow-hidden rounded-[var(--lm-radius-card)] border border-line">
              {results.map((page) => (
                <Link
                  key={page.id}
                  href={`/p/${page.id}${page.blockId ? `?highlight=${encodeURIComponent(page.blockId)}` : ""}`}
                  className="block border-b border-line px-3 py-2.5 transition-colors last:border-0 hover:bg-hover"
                >
                  <div className="flex items-center gap-2">
                    <PageIcon icon={page.icon} size={15} />
                    <span className="min-w-0 flex-1 truncate text-[13px] text-ink">
                      {page.title.trim() || "未命名"}
                    </span>
                    <span className="shrink-0 text-[10.5px] text-faint">
                      {relativeTime(page.updatedAt)}
                    </span>
                  </div>
                  {page.snippet && (
                    <p className="mt-1 line-clamp-2 pl-[23px] text-[11.5px] leading-relaxed text-faint">
                      {page.snippet}
                    </p>
                  )}
                </Link>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
