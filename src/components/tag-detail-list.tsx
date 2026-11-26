"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Checkbox } from "@/components/ui/checkbox";
import { useConfirm } from "@/components/ui/confirm";
import { Check, FileText, Trash } from "@/components/ui/icons";
import type { Page } from "@/lib/types";
import { relativeTime } from "@/lib/utils";

export function TagDetailList({ tag, pages }: { tag: string; pages: Page[] }) {
  const router = useRouter();
  const confirm = useConfirm();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const allSelected =
    pages.length > 0 && pages.every((page) => selected.has(page.id));
  const someSelected = pages.some((page) => selected.has(page.id));

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected((current) => {
      const next = new Set(current);
      if (allSelected) {
        for (const page of pages) next.delete(page.id);
      } else {
        for (const page of pages) next.add(page.id);
      }
      return next;
    });
  }

  function invert() {
    setSelected((current) => {
      const next = new Set(current);
      for (const page of pages) {
        if (next.has(page.id)) next.delete(page.id);
        else next.add(page.id);
      }
      return next;
    });
  }

  async function removeTag() {
    if (selected.size === 0 || busy) return;
    const targets = pages.filter((page) => selected.has(page.id));
    const ok = await confirm({
      title: "移除标签",
      description: `从选中的 ${targets.length} 个页面移除「#${tag}」？页面本身不会删除。`,
      confirmLabel: "移除标签",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    setMessage(null);
    try {
      for (const page of targets) {
        const tags = (page.tags ?? []).filter((item) => item !== tag);
        const response = await fetch(`/api/pages/${page.id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ tags }),
        });
        if (!response.ok) {
          const data = (await response.json()) as { error?: string };
          throw new Error(data.error ?? "移除失败");
        }
      }
      setSelected(new Set());
      const params = new URLSearchParams(window.location.search);
      params.set("removed", String(targets.length));
      router.replace(`${window.location.pathname}?${params.toString()}`);
    } catch (cause) {
      setMessage((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="mt-3 flex items-center gap-3">
        <div className="flex items-center gap-1.5">
          <Checkbox
            checked={allSelected}
            indeterminate={!allSelected && someSelected}
            onChange={toggleAll}
            label="全选页面"
          />
          <span className="text-[11px] text-muted">全选</span>
        </div>
        <button
          type="button"
          onClick={invert}
          className="text-[10.5px] text-faint transition-colors hover:text-ink"
        >
          反选
        </button>
        {selected.size > 0 && (
          <>
            <span className="text-[11.5px] text-muted">
              已选 {selected.size} 个页面
            </span>
            <button
              type="button"
              onClick={() => void removeTag()}
              disabled={busy}
              className="inline-flex h-7 items-center gap-1 rounded-[var(--lm-radius-control)] border border-danger/30 px-2.5 text-[11.5px] text-danger transition-colors hover:bg-danger/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy ? <Check size={12} /> : <Trash size={12} />}
              移除 #{tag}
            </button>
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              className="text-[10.5px] text-faint transition-colors hover:text-ink"
            >
              取消选择
            </button>
          </>
        )}
      </div>

      {message && (
        <p className="mt-3 text-[11.5px] text-accent">{message}</p>
      )}

      <div className="mt-3 overflow-hidden rounded-[var(--lm-radius-card)] border border-line">
        {pages.map((page) => (
          <div
            key={page.id}
            className="flex items-center gap-3 border-b border-line px-4 py-3.5 transition-colors last:border-0 hover:bg-hover"
          >
            <Checkbox
              checked={selected.has(page.id)}
              onChange={() => toggle(page.id)}
              label={`选择页面 ${page.title || "未命名"}`}
            />
            <Link
              href={`/p/${page.id}`}
              className="flex min-w-0 flex-1 items-center gap-3"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--lm-radius-control)] bg-surface text-faint">
                {page.icon ? (
                  <span className="text-[16px] leading-none">{page.icon}</span>
                ) : (
                  <FileText size={15} />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] font-medium text-ink">
                  {page.title.trim() || "未命名"}
                </span>
                <span className="mt-0.5 block text-[11px] text-faint">
                  更新于 {relativeTime(page.updatedAt)}
                </span>
              </span>
              <span className="shrink-0 text-[11px] text-faint">
                {page.pinned ? "已收藏" : ""}
              </span>
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
