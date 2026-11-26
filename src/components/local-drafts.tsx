"use client";

import { useEffect, useState } from "react";
import { FileText } from "@/components/ui/icons";
import {
  listLocalPages,
  openLocalPage,
  type LocalPage,
} from "@/lib/local-pages";

export function LocalDrafts() {
  const [pages, setPages] = useState<LocalPage[]>([]);

  useEffect(() => {
    const sync = () => setPages(listLocalPages());
    sync();
    window.addEventListener("shiguang:local-pages", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("shiguang:local-pages", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  if (pages.length === 0) return null;

  return (
    <div className="px-2 pt-2">
      <div className="flex items-center justify-between px-1 pb-1">
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-faint">
          本机草稿
        </span>
        <span className="text-[10.5px] text-faint">{pages.length}</span>
      </div>
      <div className="space-y-0.5">
        {pages.slice(0, 5).map((page) => (
          <button
            key={page.id}
            type="button"
            onClick={() => openLocalPage(page.id)}
            className="flex h-7 w-full items-center gap-2 rounded-[var(--lm-radius-control)] px-1.5 text-left text-[12.5px] text-muted transition-colors hover:bg-hover hover:text-ink"
          >
            <FileText size={14} className="shrink-0 text-faint" />
            <span className="min-w-0 flex-1 truncate">
              {page.title.trim() || "未命名"}
            </span>
            <span className="shrink-0 rounded-full bg-surface px-1.5 text-[9.5px] text-faint">
              本机
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
