"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  MagnifyingGlass,
  Trash,
} from "@/components/ui/icons";
import { useConfirm } from "@/components/ui/confirm";
import {
  invalidateGalleryClient,
  loadGallery,
  type GalleryItem,
} from "@/lib/gallery-client";

export function GalleryPanel({
  onSelect,
}: {
  onSelect: (url: string) => void;
}) {
  const confirm = useConfirm();
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [usage, setUsage] = useState<Record<string, number>>({});
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [usageKey, setUsageKey] = useState<string | null>(null);
  const [references, setReferences] = useState<
    Array<{ pageId: string; title: string; kind: string }>
  >([]);
  const [usageTotal, setUsageTotal] = useState(0);
  const [usageLoading, setUsageLoading] = useState(false);

  async function refresh(force = false) {
    setLoading(true);
    try {
      const data = await loadGallery(force);
      setItems(data.items);
      setUsage(data.usage);
      setReady(data.ready);
    } catch {
      setReady(false);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => item.name.toLowerCase().includes(q));
  }, [items, query]);

  async function showUsage(item: GalleryItem) {
    if (!item.key) return;
    if (usageKey === item.key) {
      setUsageKey(null);
      return;
    }
    setUsageKey(item.key);
    setUsageLoading(true);
    setReferences([]);
    setUsageTotal(0);
    try {
      const response = await fetch(
        `/api/gallery/usage?key=${encodeURIComponent(item.key)}`,
      );
      const data = (await response.json()) as {
        references?: Array<{ pageId: string; title: string; kind: string }>;
        total?: number;
      };
      setReferences(data.references ?? []);
      setUsageTotal(data.total ?? 0);
    } catch {
      setError("使用位置加载失败");
    } finally {
      setUsageLoading(false);
    }
  }

  async function copy(item: GalleryItem) {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}${item.url}`,
      );
      setCopied(item.key ?? item.url);
      setTimeout(() => setCopied(null), 1600);
    } catch {
      setError("复制失败，浏览器拒绝了剪贴板访问");
    }
  }

  async function remove(item: GalleryItem) {
    const used = usage[item.key ?? ""] ?? 0;
    if (used > 0) return;
    const ok = await confirm({
      title: "删除图片",
      description: `“${item.name}”会从图库中永久删除，无法恢复。`,
      confirmLabel: "删除图片",
      danger: true,
    });
    if (!ok) return;
    setError(null);
    const response = await fetch("/api/gallery", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key: item.key }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      error?: string;
    };
    if (!response.ok) {
      setError(data.error ?? "删除失败");
      return;
    }
    invalidateGalleryClient();
    setItems((current) => current.filter((entry) => entry.key !== item.key));
  }

  if (!ready) {
    return (
      <p className="py-8 text-center text-[12.5px] text-faint">
        {loading ? "正在加载图库…" : "图库未配置，先在设置里连接 S3 存储。"}
      </p>
    );
  }

  return (
    <div>
      <div className="flex items-center gap-2">
        <div className="lm-field-wrap flex h-8 flex-1 items-center gap-2 px-2.5">
          <MagnifyingGlass size={14} className="text-faint" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索文件名…"
            className="h-full min-w-0 flex-1 bg-transparent text-[12.5px] outline-none placeholder:text-faint"
          />
        </div>
        <span className="shrink-0 text-[11px] tabular-nums text-faint">
          {filtered.length} / {items.length}
        </span>
      </div>

      {error && (
        <p className="mt-2 text-[11.5px] leading-relaxed text-danger">{error}</p>
      )}

      {usageKey && (
        <div className="mt-2 rounded-[var(--lm-radius-control)] border border-line bg-surface p-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[11.5px] font-medium text-ink">使用位置</p>
            <button
              type="button"
              onClick={() => setUsageKey(null)}
              className="text-[10.5px] text-faint hover:text-ink"
            >
              收起
            </button>
          </div>
          {usageLoading ? (
            <p className="py-1.5 text-[11px] text-faint">正在查找…</p>
          ) : references.length === 0 ? (
            <p className="py-1.5 text-[11px] text-faint">
              只在图库中出现，没有页面引用。
            </p>
          ) : (
            <div className="mt-1 space-y-0.5">
              {references.map((reference) => (
                <Link
                  key={reference.pageId}
                  href={`/p/${reference.pageId}`}
                  className="flex items-center gap-2 rounded px-1 py-1 text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-ink"
                >
                  <span className="min-w-0 flex-1 truncate">
                    {reference.title}
                  </span>
                  <span className="shrink-0 text-[10px] text-faint">
                    {reference.kind}
                  </span>
                </Link>
              ))}
              {usageTotal > references.length && (
                <p className="px-1 pt-1 text-[10.5px] text-faint">
                  另有 {usageTotal - references.length} 处非页面引用
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {filtered.length === 0 ? (
        <p className="py-8 text-center text-[12.5px] text-faint">
          {query.trim() ? "没有匹配的图片" : "图库还是空的"}
        </p>
      ) : (
        <div className="mt-3 grid max-h-[360px] grid-cols-4 gap-2.5 overflow-y-auto">
          {filtered.map((item) => {
            const used = usage[item.key ?? ""] ?? 0;
            const active = copied === (item.key ?? item.url);
            return (
              <div key={item.url} className="group relative">
                <button
                  type="button"
                  title={item.name}
                  onClick={() => onSelect(item.url)}
                  className="h-[62px] w-full overflow-hidden rounded-md shadow-[0_1px_2px_rgba(15,15,15,0.08)] transition duration-150 hover:-translate-y-0.5 hover:shadow-[0_6px_16px_rgba(15,15,15,0.16)]"
                >
                  <img
                    src={item.thumbUrl ?? item.url}
                    alt={item.name}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                </button>
                {used > 0 && (
                  <button
                    type="button"
                    title="查看使用位置"
                    onClick={() => void showUsage(item)}
                    className="absolute bottom-1 left-1 rounded bg-black/55 px-1 py-0.5 text-[9.5px] text-white transition-colors hover:bg-black/75"
                  >
                    使用中
                  </button>
                )}
                <div className="absolute right-1 top-1 flex gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                  <button
                    type="button"
                    title="复制链接"
                    onClick={() => void copy(item)}
                    className="flex h-5 w-5 items-center justify-center rounded bg-black/55 text-white transition-colors hover:bg-black/75"
                  >
                    {active ? <Check size={12} /> : <Copy size={12} />}
                  </button>
                  <button
                    type="button"
                    title={used > 0 ? "仍在使用，不能删除" : "删除图片"}
                    disabled={used > 0}
                    onClick={() => void remove(item)}
                    className="flex h-5 w-5 items-center justify-center rounded bg-black/55 text-white transition-colors hover:bg-danger/80 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Trash size={12} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <p className="pt-2 text-[10.5px] text-faint">
        使用中的图片需先从页面中移除，才能删除。
      </p>
    </div>
  );
}
