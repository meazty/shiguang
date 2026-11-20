"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, FileText, Search } from "@/components/ui/icons";
import { Modal } from "./modal";
import type { Page } from "@/lib/types";
import { cn } from "@/lib/utils";

export const COVERS: Record<string, string> = {
  dawn: "linear-gradient(120deg,#ffd9a8 0%,#f7b7a3 48%,#e9a0b3 100%)",
  mist: "linear-gradient(120deg,#cfe2f3 0%,#a8c8e6 50%,#8fb4da 100%)",
  moss: "linear-gradient(120deg,#d3e3cd 0%,#b3cdaa 50%,#93b58c 100%)",
  dusk: "linear-gradient(120deg,#ded4f0 0%,#c3b4e2 50%,#a795cf 100%)",
  sand: "linear-gradient(120deg,#f0e2c8 0%,#ddc9a4 50%,#c9b087 100%)",
  ink: "linear-gradient(120deg,#2f2f2f 0%,#454545 52%,#5c5c5c 100%)",
};

const COVER_NAMES: Record<string, string> = {
  dawn: "晨曦",
  mist: "雾蓝",
  moss: "苔绿",
  dusk: "暮紫",
  sand: "沙丘",
  ink: "墨色",
};

const EMOJIS = [
  "📝","📄","📌","📎","📚","🗂️","🧭","💡","✨","🔥","🌱","🌿",
  "🍃","☕","🧠","🎯","🧩","🛠️","🧪","📊","📈","🗓️","⏳","🔖",
  "❤️","🌙","☀️","🌊","🏔️","🏠","🚀","🎨","🎧","🍀","🪴","🕯️",
];

export function PagePicker({
  open,
  onClose,
  onSelect,
  excludeId,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (page: Page) => void;
  excludeId?: string;
}) {
  const [pages, setPages] = useState<Page[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) return;
    setQuery("");
    fetch("/api/pages")
      .then((r) => r.json())
      .then((data: { pages: Page[] }) => setPages(data.pages))
      .catch(() => setPages([]));
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return pages
      .filter((p) => p.id !== excludeId)
      .filter((p) => !q || (p.title || "未命名").toLowerCase().includes(q))
      .slice(0, 40);
  }, [pages, query, excludeId]);

  return (
    <Modal open={open} onClose={onClose} title="链接到页面" width={480}>
      <div className="lm-field-wrap flex items-center gap-2 rounded-md px-2.5">
        <Search size={14} className="text-faint" />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索页面…"
          className="h-9 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-faint"
        />
      </div>
      <div className="-mx-1 mt-2">
        {filtered.map((page) => (
          <button
            key={page.id}
            onClick={() => {
              onSelect(page);
              onClose();
            }}
            className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-[13.5px] transition-colors hover:bg-hover"
          >
            <span className="w-5 text-center text-[14px]">
              {page.icon ?? <FileText size={13} className="mx-auto text-faint" />}
            </span>
            <span className="min-w-0 flex-1 truncate">
              {page.title.trim() || "未命名"}
            </span>
          </button>
        ))}
        {filtered.length === 0 && (
          <p className="px-2 py-3 text-[12.5px] text-faint">没有匹配的页面</p>
        )}
      </div>
    </Modal>
  );
}

export function CoverPicker({
  open,
  onClose,
  value,
  onChange,
}: {
  open: boolean;
  onClose: () => void;
  value: string | null;
  onChange: (cover: string | null) => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title="封面" width={440}>
      <div className="grid grid-cols-3 gap-3">
        {Object.entries(COVERS).map(([key, background]) => (
          <div key={key} className="group">
            <button
              onClick={() => {
                onChange(key);
                onClose();
              }}
              className={cn(
                "relative h-[68px] w-full rounded-md border transition-transform duration-150 hover:-translate-y-0.5",
                value === key
                  ? "border-ink/40 ring-1 ring-ink/25"
                  : "border-transparent",
              )}
              style={{ background }}
            >
              {value === key && (
                <Check
                  size={14}
                  className="absolute right-1.5 top-1.5 text-white drop-shadow"
                />
              )}
            </button>
            <p className="mt-1.5 text-center text-[11.5px] text-faint">
              {COVER_NAMES[key] ?? key}
            </p>
          </div>
        ))}
      </div>
      <button
        onClick={() => {
          onChange(null);
          onClose();
        }}
        className="mt-4 text-[12.5px] text-muted transition-colors hover:text-ink"
      >
        移除封面
      </button>
    </Modal>
  );
}

export function IconPicker({
  open,
  onClose,
  onChange,
}: {
  open: boolean;
  onClose: () => void;
  onChange: (icon: string | null) => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title="页面图标" width={392}>
      <div className="grid grid-cols-9 gap-0.5">
        {EMOJIS.map((emoji) => (
          <button
            key={emoji}
            onClick={() => {
              onChange(emoji);
              onClose();
            }}
            className="flex h-9 w-9 items-center justify-center rounded-md text-[19px] transition-colors hover:bg-hover"
          >
            {emoji}
          </button>
        ))}
      </div>
      <button
        onClick={() => {
          onChange(null);
          onClose();
        }}
        className="mt-3 text-[12.5px] text-muted transition-colors hover:text-ink"
      >
        移除图标
      </button>
    </Modal>
  );
}
