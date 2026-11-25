"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/utils";

type Todo = {
  blockId: string;
  text: string;
  pageId: string;
  pageTitle: string;
};

export function ReviewTodoList({ todos }: { todos: Todo[] }) {
  const router = useRouter();
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);

  async function complete(todo: Todo) {
    const key = `${todo.pageId}:${todo.blockId}`;
    if (busy || checked.has(key)) return;
    setBusy(key);
    setChecked((prev) => new Set(prev).add(key));
    try {
      const response = await fetch("/api/review/todos", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pageId: todo.pageId, blockId: todo.blockId }),
      });
      if (!response.ok) throw new Error("完成失败");
      setTimeout(() => router.refresh(), 500);
    } catch {
      setChecked((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      {todos.map((todo) => {
        const key = `${todo.pageId}:${todo.blockId}`;
        const isChecked = checked.has(key);
        return (
          <div
            key={key}
            className="flex items-start gap-2 border-b border-line py-2.5 last:border-0 hover:bg-hover"
          >
            <button
              type="button"
              onClick={() => void complete(todo)}
              aria-label={isChecked ? "已完成" : "标记完成"}
              aria-pressed={isChecked}
              className={cn(
                "lm-review-checkbox mt-[5px] cursor-pointer p-0",
                isChecked && "is-checked",
              )}
            />
            <Link
              href={`/p/${todo.pageId}`}
              className={cn("min-w-0 flex-1", isChecked && "opacity-55")}
            >
              <span
                className={cn(
                  "block truncate text-[13px]",
                  isChecked && "line-through",
                )}
              >
                {todo.text}
              </span>
              <span className="mt-0.5 block truncate text-[11px] text-faint">
                {todo.pageTitle}
              </span>
            </Link>
          </div>
        );
      })}
    </>
  );
}
