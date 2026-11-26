"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, MagnifyingGlass, Trash, Type } from "@/components/ui/icons";
import { useConfirm } from "@/components/ui/confirm";
import { Checkbox } from "@/components/ui/checkbox";
import type { TagStat } from "@/lib/tags";
import { relativeTime } from "@/lib/utils";
import {
  TAG_COLOR_LABELS,
  tagColorClass,
  tagColorIndex,
} from "@/lib/tag-color";

export function TagsView() {
  const confirm = useConfirm();
  const router = useRouter();
  const [tags, setTags] = useState<TagStat[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [colorFilter, setColorFilter] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"updated" | "name" | "count">("updated");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [mergeTarget, setMergeTarget] = useState("");

  const colors = Array.from(
    new Set(tags.map((tag) => tagColorIndex(tag.tag))),
  ).sort((a, b) => a - b);
  const query = search.trim().toLowerCase();
  const visible = tags
    .filter(
      (tag) =>
        (colorFilter === null || tagColorIndex(tag.tag) === colorFilter) &&
        (!query || tag.tag.toLowerCase().includes(query)),
    )
    .sort((a, b) => {
      if (sort === "name") return a.tag.localeCompare(b.tag, "zh-CN");
      if (sort === "count") {
        return b.count - a.count || a.tag.localeCompare(b.tag, "zh-CN");
      }
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  const allSelected =
    visible.length > 0 && visible.every((tag) => selected.has(tag.tag));
  const someSelected = visible.some((tag) => selected.has(tag.tag));

  async function load() {
    const response = await fetch("/api/tags");
    const data = (await response.json()) as { tags?: TagStat[] };
    setTags(data.tags ?? []);
  }

  useEffect(() => {
    void load();
  }, []);

  function startEdit(tag: TagStat) {
    setEditing(tag.tag);
    setValue(tag.tag);
    setMessage(null);
  }

  async function save(from: string) {
    const to = value.trim().replace(/^#/, "");
    if (!to || busy) return;
    setBusy(true);
    try {
      const response = await fetch("/api/tags", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ from, to }),
      });
      const data = (await response.json()) as {
        changed?: number;
        tags?: TagStat[];
        error?: string;
      };
      if (!response.ok) throw new Error(data.error ?? "重命名失败");
      setTags(data.tags ?? []);
      router.refresh();
      setEditing(null);
      setMessage(
        data.changed
          ? `已更新 ${data.changed} 个页面`
          : "没有页面使用这个标签",
      );
    } catch (cause) {
      setMessage((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(tag: TagStat) {
    const ok = await confirm({
      title: "删除标签",
      description: `从 ${tag.count} 个页面移除「#${tag.tag}」？页面本身不会删除。`,
      confirmLabel: "删除标签",
      danger: true,
    });
    if (!ok) return;
    const response = await fetch(
      `/api/tags?tag=${encodeURIComponent(tag.tag)}`,
      { method: "DELETE" },
    );
    const data = (await response.json()) as { tags?: TagStat[] };
    setTags(data.tags ?? []);
    router.refresh();
    setMessage("标签已删除");
  }

  function toggleSelected(tag: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(tag)) next.delete(tag);
      else next.add(tag);
      return next;
    });
  }

  function toggleAllVisible() {
    setSelected((current) => {
      const next = new Set(current);
      if (allSelected) {
        for (const tag of visible) next.delete(tag.tag);
      } else {
        for (const tag of visible) next.add(tag.tag);
      }
      return next;
    });
  }

  function invertVisible() {
    setSelected((current) => {
      const next = new Set(current);
      for (const tag of visible) {
        if (next.has(tag.tag)) next.delete(tag.tag);
        else next.add(tag.tag);
      }
      return next;
    });
  }

  async function removeSelected() {
    if (selected.size === 0 || busy) return;
    const targets = Array.from(selected);
    const ok = await confirm({
      title: "删除选中标签",
      description: `从页面中移除选中的 ${targets.length} 个标签？页面本身不会删除。`,
      confirmLabel: "删除标签",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    setMessage(null);
    try {
      let changed = 0;
      for (const tag of targets) {
        const response = await fetch(
          `/api/tags?tag=${encodeURIComponent(tag)}`,
          { method: "DELETE" },
        );
        const data = (await response.json()) as {
          changed?: number;
          error?: string;
        };
        if (!response.ok) throw new Error(data.error ?? "删除失败");
        changed += data.changed ?? 0;
      }
      const response = await fetch("/api/tags");
      const data = (await response.json()) as { tags?: TagStat[] };
      setTags(data.tags ?? []);
      router.refresh();
      setSelected(new Set());
      setMergeTarget("");
      setMessage(`已删除 ${targets.length} 个标签，更新 ${changed} 个页面`);
    } catch (cause) {
      setMessage((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function mergeSelected() {
    if (!mergeTarget || selected.size === 0 || busy) return;
    const sources = Array.from(selected).filter(
      (tag) => tag !== mergeTarget,
    );
    if (sources.length === 0) return;
    setBusy(true);
    setMessage(null);
    try {
      let changed = 0;
      for (const from of sources) {
        const response = await fetch("/api/tags", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ from, to: mergeTarget }),
        });
        const data = (await response.json()) as {
          changed?: number;
          error?: string;
        };
        if (!response.ok) throw new Error(data.error ?? "合并失败");
        changed += data.changed ?? 0;
      }
      const response = await fetch("/api/tags");
      const data = (await response.json()) as { tags?: TagStat[] };
      setTags(data.tags ?? []);
      router.refresh();
      setSelected(new Set());
      setMergeTarget("");
      setMessage(
        `已合并 ${sources.length} 个标签，更新 ${changed} 个页面`,
      );
    } catch (cause) {
      setMessage((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-shell mx-auto w-full px-6 py-10 md:px-10">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-[12px] text-faint transition-colors hover:text-ink"
      >
        <ArrowLeft size={14} />
        返回首页
      </Link>

      <div className="mt-8 flex items-end justify-between gap-4">
        <div>
          <p className="text-[12px] tracking-wide text-faint">整理分类</p>
          <h1 className="mt-1.5 text-[28px] font-bold leading-tight tracking-[-0.02em]">
            标签
          </h1>
          <p className="mt-1.5 text-[12.5px] text-faint">
            {tags.length > 0
              ? query || colorFilter !== null
                ? `${visible.length} / ${tags.length} 个标签`
                : `${tags.length} 个标签`
              : "还没有标签"}
          </p>
        </div>
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft text-accent">
          <Type size={20} />
        </span>
      </div>

      {message && (
        <p className="mt-4 text-[11.5px] text-accent">{message}</p>
      )}

      {tags.length > 0 && (
        <div className="relative mt-5 max-w-[320px]">
          <MagnifyingGlass
            size={13}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint"
          />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="搜索标签名称"
            className="lm-field h-8 w-full pl-8 pr-14 text-[12px] outline-none placeholder:text-faint"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[10.5px] text-faint transition-colors hover:text-ink"
            >
              清空
            </button>
          )}
        </div>
      )}

      {tags.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[10.5px] text-faint">排序</span>
          {[
            { key: "updated" as const, label: "最近更新" },
            { key: "name" as const, label: "名称" },
            { key: "count" as const, label: "页面数" },
          ].map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() => setSort(option.key)}
              className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                sort === option.key
                  ? "border-ink/25 bg-hover text-ink"
                  : "border-line text-faint hover:bg-hover hover:text-muted"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}

      {tags.length > 0 && (
        <div className="mt-5 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setColorFilter(null)}
            className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
              colorFilter === null
                ? "border-ink/25 bg-hover text-ink"
                : "border-line text-faint hover:bg-hover hover:text-muted"
            }`}
          >
            全部 {tags.length}
          </button>
          {colors.map((color) => (
            <button
              key={color}
              type="button"
              onClick={() =>
                setColorFilter(colorFilter === color ? null : color)
              }
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                colorFilter === color
                  ? "border-ink/25 bg-hover text-ink"
                  : "border-line text-faint hover:bg-hover hover:text-muted"
              }`}
            >
              <span
                className={`tag-dot h-1.5 w-1.5 rounded-full tag-color-${color}`}
              />
              {TAG_COLOR_LABELS[color]}
              <span className="ml-0.5 opacity-60">
                {tags.filter((tag) => tagColorIndex(tag.tag) === color).length}
              </span>
            </button>
          ))}
        </div>
      )}

      {visible.length > 0 && (
        <div className="mt-3 flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <Checkbox
              checked={allSelected}
              indeterminate={!allSelected && someSelected}
              onChange={toggleAllVisible}
              label="全选当前列表"
            />
            <span className="text-[11px] text-muted">全选</span>
          </div>
          <button
            type="button"
            onClick={invertVisible}
            className="text-[10.5px] text-faint transition-colors hover:text-ink"
          >
            反选
          </button>
        </div>
      )}

      {selected.size > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[var(--lm-radius-control)] border border-line bg-surface px-2.5 py-2">
          <span className="text-[11.5px] text-muted">
            已选 {selected.size} 个标签
          </span>
          <select
            value={mergeTarget}
            onChange={(event) => setMergeTarget(event.target.value)}
            className="lm-field h-7 max-w-[180px] px-2 text-[11.5px] outline-none"
          >
            <option value="">合并到…</option>
            {tags
              .filter((tag) => !selected.has(tag.tag))
              .map((tag) => (
                <option key={tag.tag} value={tag.tag}>
                  #{tag.tag}
                </option>
              ))}
          </select>
          <button
            type="button"
            onClick={() => void mergeSelected()}
            disabled={!mergeTarget || busy}
            className="h-7 rounded-[var(--lm-radius-control)] border border-line px-2.5 text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            合并
          </button>
          <button
            type="button"
            onClick={() => void removeSelected()}
            disabled={busy}
            className="h-7 rounded-[var(--lm-radius-control)] border border-danger/30 px-2.5 text-[11.5px] text-danger transition-colors hover:bg-danger/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            删除
          </button>
          <button
            type="button"
            onClick={() => {
              setSelected(new Set());
              setMergeTarget("");
            }}
            className="text-[10.5px] text-faint transition-colors hover:text-ink"
          >
            取消选择
          </button>
        </div>
      )}

      <div className="mt-5 overflow-hidden rounded-[var(--lm-radius-card)] border border-line">
        {tags.length === 0 ? (
          <p className="px-4 py-10 text-center text-[12.5px] text-faint">
            在页面标题下添加标签后，可在这里统一重命名、合并或删除。
          </p>
        ) : visible.length === 0 ? (
          <p className="px-4 py-10 text-center text-[12.5px] text-faint">
            {query ? "没有匹配的标签" : "这个颜色下还没有标签。"}
          </p>
        ) : (
          visible.map((tag) => (
            <div
              key={tag.tag}
              className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0"
            >
              <Checkbox
                checked={selected.has(tag.tag)}
                onChange={() => toggleSelected(tag.tag)}
                label={`选择标签 ${tag.tag}`}
              />
              <span className="min-w-0 flex-1">
                {editing === tag.tag ? (
                  <span className="flex items-center gap-1.5">
                    <span className="text-[13px] text-faint">#</span>
                    <input
                      autoFocus
                      value={value}
                      onChange={(event) => setValue(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") void save(tag.tag);
                        if (event.key === "Escape") setEditing(null);
                      }}
                      maxLength={20}
                      className="lm-field h-7 w-[180px] px-2 text-[12.5px] outline-none"
                    />
                    <span className="text-[10.5px] text-faint">
                      输入已有标签会合并
                    </span>
                  </span>
                ) : (
                  <span className="flex items-baseline gap-2">
                    <Link
                      href={`/tags/${encodeURIComponent(tag.tag)}`}
                      className="flex items-center gap-1.5 text-[13.5px] font-medium text-ink transition-colors hover:text-accent"
                    >
                      <span
                        className={`tag-dot h-1.5 w-1.5 shrink-0 rounded-full ${tagColorClass(tag.tag)}`}
                      />
                      #{tag.tag}
                    </Link>
                    <span className="text-[11px] text-faint">
                      {tag.count} 个页面
                    </span>
                  </span>
                )}
              </span>
              <span className="shrink-0 text-[10.5px] text-faint">
                {relativeTime(tag.updatedAt)}
              </span>
              {editing === tag.tag ? (
                <button
                  type="button"
                  disabled={busy || !value.trim()}
                  onClick={() => void save(tag.tag)}
                  className="flex h-7 w-7 items-center justify-center rounded text-accent transition-colors hover:bg-accent-soft disabled:opacity-40"
                  title="保存"
                >
                  <Check size={14} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => startEdit(tag)}
                  className="flex h-7 w-7 items-center justify-center rounded text-faint transition-colors hover:bg-hover hover:text-ink"
                  title="重命名或合并"
                >
                  <Type size={13} />
                </button>
              )}
              <button
                type="button"
                onClick={() => void remove(tag)}
                className="flex h-7 w-7 items-center justify-center rounded text-faint transition-colors hover:bg-danger/10 hover:text-danger"
                title="删除标签"
              >
                <Trash size={13} />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
