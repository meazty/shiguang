"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, CheckSquare, Clock } from "@/components/ui/icons";
import { PageIcon } from "@/components/page-icon";
import { cn, relativeTime } from "@/lib/utils";
import type { TaskItem } from "@/lib/tasks";

type Tab = "open" | "done";

export function TasksView() {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("open");
  const [busy, setBusy] = useState<string | null>(null);

  async function load() {
    const response = await fetch("/api/tasks");
    const data = (await response.json()) as { tasks?: TaskItem[] };
    setTasks(data.tasks ?? []);
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, []);

  const open = tasks.filter((task) => !task.checked);
  const done = tasks.filter((task) => task.checked);
  const visible = tab === "open" ? open : done;

  const groups = useMemo(() => {
    const map = new Map<
      string,
      {
        pageId: string;
        pageTitle: string;
        pageIcon: string | null;
        pageUpdatedAt: string;
        tags: string[];
        tasks: TaskItem[];
      }
    >();
    for (const task of visible) {
      const group = map.get(task.pageId) ?? {
        pageId: task.pageId,
        pageTitle: task.pageTitle,
        pageIcon: task.pageIcon,
        pageUpdatedAt: task.pageUpdatedAt,
        tags: task.tags,
        tasks: [],
      };
      group.tasks.push(task);
      map.set(task.pageId, group);
    }
    return [...map.values()].sort(
      (a, b) =>
        new Date(b.pageUpdatedAt).getTime() -
        new Date(a.pageUpdatedAt).getTime(),
    );
  }, [visible]);

  async function toggle(task: TaskItem) {
    if (busy) return;
    setBusy(task.blockId);
    const nextChecked = !task.checked;
    setTasks((current) =>
      current.map((item) =>
        item.blockId === task.blockId && item.pageId === task.pageId
          ? { ...item, checked: nextChecked }
          : item,
      ),
    );
    try {
      const response = await fetch("/api/tasks/toggle", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          pageId: task.pageId,
          blockId: task.blockId,
          checked: nextChecked,
        }),
      });
      if (!response.ok) throw new Error("更新失败");
    } catch {
      setTasks((current) =>
        current.map((item) =>
          item.blockId === task.blockId && item.pageId === task.pageId
            ? { ...item, checked: task.checked }
            : item,
        ),
      );
    } finally {
      setBusy(null);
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
          <p className="text-[12px] tracking-wide text-faint">所有页面</p>
          <h1 className="mt-1.5 text-[28px] font-bold leading-tight tracking-[-0.02em]">
            待办
          </h1>
          <p className="mt-1.5 text-[12.5px] text-faint">
            {loading
              ? "正在汇总…"
              : `${open.length} 个未完成 · ${done.length} 个已完成`}
          </p>
        </div>
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft text-accent">
          <CheckSquare size={20} />
        </span>
      </div>

      <div className="mt-7 flex items-center gap-1 border-b border-line">
        {[
          { key: "open" as const, label: "未完成", count: open.length },
          { key: "done" as const, label: "已完成", count: done.length },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={cn(
              "-mb-px flex items-center gap-2 border-b-2 px-3 pb-2.5 text-[13px] transition-colors",
              tab === item.key
                ? "border-ink font-medium text-ink"
                : "border-transparent text-faint hover:text-muted",
            )}
          >
            {item.label}
            <span className="min-w-[18px] rounded-full bg-surface px-1 py-0.5 text-center text-[10.5px] tabular-nums text-faint">
              {item.count}
            </span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="mt-4 space-y-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-11 animate-pulse rounded-md bg-surface"
            />
          ))}
        </div>
      ) : groups.length === 0 ? (
        <div className="mt-4 rounded-lg border border-dashed border-line-strong px-6 py-14 text-center">
          <p className="text-[14px] text-muted">
            {tab === "open" ? "所有待办都完成了" : "还没有已完成的待办"}
          </p>
          <p className="mt-1 text-[12px] text-faint">
            在任意页面输入 `/待办` 或勾选清单项，都会汇总到这里。
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-5">
          {groups.map((group) => (
            <section key={group.pageId}>
              <div className="flex items-center gap-2 px-1">
                <PageIcon icon={group.pageIcon} size={14} />
                <Link
                  href={`/p/${group.pageId}`}
                  className="min-w-0 truncate text-[12px] font-medium text-muted transition-colors hover:text-ink"
                >
                  {group.pageTitle}
                </Link>
                <span className="text-[10.5px] tabular-nums text-faint">
                  {group.tasks.length}
                </span>
                <span className="ml-auto flex shrink-0 items-center gap-1 text-[10.5px] text-faint">
                  <Clock size={11} />
                  {relativeTime(group.pageUpdatedAt)}
                </span>
              </div>
              <div className="mt-1.5 overflow-hidden rounded-[var(--lm-radius-card)] border border-line">
                {group.tasks.map((task) => (
                  <div
                    key={task.blockId}
                    className="flex items-start gap-2.5 border-b border-line px-3 py-2.5 last:border-0"
                  >
                    <button
                      type="button"
                      onClick={() => void toggle(task)}
                      disabled={busy === task.blockId}
                      aria-label={task.checked ? "标记为未完成" : "标记为完成"}
                      className={cn(
                        "mt-[1px] flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border transition-colors",
                        task.checked
                          ? "border-accent bg-accent text-white"
                          : "border-line-strong text-transparent hover:border-accent",
                      )}
                    >
                      <Check size={11} />
                    </button>
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "text-[13px] leading-relaxed",
                          task.checked
                            ? "text-faint line-through"
                            : "text-ink",
                        )}
                      >
                        {task.text}
                      </p>
                      {task.tags.length > 0 && (
                        <p className="mt-0.5 flex flex-wrap gap-1">
                          {task.tags.map((tag) => (
                            <span
                              key={tag}
                              className="text-[10.5px] text-faint"
                            >
                              #{tag}
                            </span>
                          ))}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
