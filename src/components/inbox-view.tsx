"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Archive,
  ArrowLeft,
  ArrowUpRight,
  CalendarDots,
  Plus,
  Trash,
} from "@/components/ui/icons";
import { useConfirm } from "@/components/ui/confirm";
import { getActiveWorkspaceId } from "@/lib/active-workspace";
import { relativeTime } from "@/lib/utils";
import {
  listOfflineInbox,
  queueOfflineInbox,
  removeOfflineInbox,
} from "@/lib/offline-outbox";

type Item = { id: string; content: string; createdAt: string };

function offlineItemsAsItems(): Item[] {
  return listOfflineInbox().map((item) => ({
    id: item.id,
    content: item.content,
    createdAt: new Date(item.createdAt).toISOString(),
  }));
}

function paragraph(text: string) {
  return {
    id: crypto.randomUUID(),
    type: "paragraph",
    props: {
      textColor: "default",
      backgroundColor: "default",
      textAlignment: "left",
    },
    content: [{ type: "text", text, styles: {} }],
    children: [],
  };
}

export function InboxView() {
  const router = useRouter();
  const confirm = useConfirm();
  const [items, setItems] = useState<Item[]>([]);
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [offlineItems, setOfflineItems] = useState<Item[]>([]);

  async function load() {
    const response = await fetch("/api/inbox");
    const data = (await response.json()) as { items?: Item[] };
    setItems(data.items ?? []);
    setOfflineItems(offlineItemsAsItems());
  }

  useEffect(() => {
    void load();
  }, []);

  async function add() {
    if (!content.trim() || busy) return;
    setBusy(true);
    try {
      const response = await fetch("/api/inbox", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ content }),
      });
      if (!response.ok) throw new Error("保存失败");
      setContent("");
      await load();
      setMessage("已收集");
    } catch {
      queueOfflineInbox(content.trim());
      setContent("");
      setOfflineItems(offlineItemsAsItems());
      setMessage("已离线收集，联网后自动同步");
    } finally {
      setBusy(false);
    }
  }

  async function remove(item: Item) {
    const ok = await confirm({
      title: "删除这条收集",
      description: "删除后不能恢复。",
      confirmLabel: "删除",
      danger: true,
    });
    if (!ok) return;
    await fetch(`/api/inbox/${item.id}`, { method: "DELETE" });
    await load();
  }

  async function toPage(item: Item) {
    setBusy(true);
    try {
      const lines = item.content
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      const title = (lines[0] ?? "收集箱笔记").slice(0, 80);
      const response = await fetch("/api/pages", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title,
          workspaceId: getActiveWorkspaceId(),
          doc: lines.map(paragraph),
        }),
      });
      const data = (await response.json()) as { page?: { id: string } };
      if (!data.page) return;
      await fetch(`/api/inbox/${item.id}`, { method: "DELETE" });
      router.push(`/p/${data.page.id}`);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function toDaily(item: Item) {
    setBusy(true);
    try {
      const daily = await fetch("/api/daily", { method: "POST" });
      const data = (await daily.json()) as { page?: { id: string } };
      if (!data.page) return;
      const docResponse = await fetch(`/api/pages/${data.page.id}/doc`);
      const docData = (await docResponse.json()) as { doc?: string | null };
      let blocks: unknown[] = [];
      if (docData.doc) {
        try {
          const parsed = JSON.parse(docData.doc);
          if (Array.isArray(parsed)) blocks = parsed;
        } catch {
          blocks = [];
        }
      }
      blocks.push(paragraph(item.content));
      const put = await fetch(`/api/pages/${data.page.id}/doc`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ doc: blocks }),
      });
      if (!put.ok) return;
      await fetch(`/api/inbox/${item.id}`, { method: "DELETE" });
      await load();
      setMessage("已加入今日日记");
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
          <p className="text-[12px] tracking-wide text-faint">稍后整理</p>
          <h1 className="mt-1.5 text-[28px] font-bold leading-tight tracking-[-0.02em]">
            收集箱
          </h1>
          <p className="mt-1.5 text-[12.5px] text-faint">
            {items.length + offlineItems.length > 0
              ? `${items.length + offlineItems.length} 条待整理`
              : "还没有收集内容"}
          </p>
        </div>
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft text-accent">
          <Archive size={20} />
        </span>
      </div>

      <div className="mt-7 rounded-[var(--lm-radius-card)] border border-line p-3">
        <textarea
          value={content}
          onChange={(event) => setContent(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              void add();
            }
          }}
          rows={3}
          placeholder="记一句话、一个链接，或突然想到的事…"
          className="lm-field w-full resize-none px-3 py-2.5 text-[13px] leading-relaxed outline-none placeholder:text-faint"
        />
        <div className="mt-2 flex items-center justify-between">
          <span className="text-[11px] text-faint">
            {message ?? "⌘/Ctrl + Enter 收集"}
          </span>
          <button
            type="button"
            onClick={() => void add()}
            disabled={!content.trim() || busy}
            className="inline-flex h-7 items-center gap-1 rounded-[var(--lm-radius-control)] bg-ink px-2.5 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            <Plus size={13} />
            收集
          </button>
        </div>
      </div>

      <div className="mt-5 space-y-2">
        {offlineItems.map((item) => (
          <article
            key={item.id}
            className="rounded-[var(--lm-radius-card)] border border-dashed border-line-strong bg-surface/40 p-3.5"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-ink">
                {item.content}
              </p>
              <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-[10px] text-faint">
                待同步
              </span>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <span className="mr-auto text-[10.5px] text-faint">
                {relativeTime(item.createdAt)}
              </span>
              <button
                type="button"
                onClick={() => {
                  removeOfflineInbox(item.id);
                  setOfflineItems(offlineItemsAsItems());
                }}
                className="inline-flex h-7 items-center gap-1 rounded-[var(--lm-radius-control)] px-2 text-[11.5px] text-danger transition-colors hover:bg-danger/10"
              >
                <Trash size={12} />
                删除
              </button>
            </div>
          </article>
        ))}
        {items.map((item) => (
          <article
            key={item.id}
            className="rounded-[var(--lm-radius-card)] border border-line p-3.5"
          >
            <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-ink">
              {item.content}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="mr-auto text-[10.5px] text-faint">
                {relativeTime(item.createdAt)}
              </span>
              <button
                type="button"
                onClick={() => void toPage(item)}
                disabled={busy}
                className="inline-flex h-7 items-center gap-1 rounded-[var(--lm-radius-control)] border border-line px-2 text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
              >
                <ArrowUpRight size={12} />
                转为页面
              </button>
              <button
                type="button"
                onClick={() => void toDaily(item)}
                disabled={busy}
                className="inline-flex h-7 items-center gap-1 rounded-[var(--lm-radius-control)] border border-line px-2 text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
              >
                <CalendarDots size={12} />
                加到日记
              </button>
              <button
                type="button"
                onClick={() => void remove(item)}
                disabled={busy}
                className="inline-flex h-7 items-center gap-1 rounded-[var(--lm-radius-control)] px-2 text-[11.5px] text-danger transition-colors hover:bg-danger/10 disabled:opacity-50"
              >
                <Trash size={12} />
                删除
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
