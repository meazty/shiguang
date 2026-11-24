"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, FileText, House, Search } from "@/components/ui/icons";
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
  sky: "linear-gradient(120deg,#dff0ff 0%,#b8dcf8 50%,#8ec5ef 100%)",
  peach: "linear-gradient(120deg,#ffe3d3 0%,#ffc2b3 50%,#f5a3a8 100%)",
  lime: "linear-gradient(120deg,#eef7cf 0%,#d4e9a3 50%,#b4d47f 100%)",
  sea: "linear-gradient(120deg,#dcf3ef 0%,#a9dcd6 50%,#7cc4c1 100%)",
  rose: "linear-gradient(120deg,#ffe1ea 0%,#f6bfd2 50%,#e59ab6 100%)",
  fog: "linear-gradient(120deg,#f2f1ee 0%,#dedcd7 50%,#c6c3bc 100%)",
};

const COVER_NAMES: Record<string, string> = {
  dawn: "晨曦",
  mist: "雾蓝",
  moss: "苔绿",
  dusk: "暮紫",
  sand: "沙丘",
  ink: "墨色",
  sky: "晴空",
  peach: "蜜桃",
  lime: "青柠",
  sea: "海盐",
  rose: "玫瑰",
  fog: "晨雾",
};

export function isImageCover(value: string | null): value is string {
  if (!value) return false;
  return !COVERS[value] && !value.startsWith("linear-gradient(");
}

export function coverStyle(value: string): React.CSSProperties {
  if (COVERS[value]) return { background: COVERS[value] };
  if (value.startsWith("linear-gradient(")) return { background: value };
  return {
    backgroundImage: `url("${value}")`,
    backgroundSize: "cover",
    backgroundPosition: "center",
  };
}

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
  filter,
  onRoot,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (page: Page) => void;
  excludeId?: string;
  filter?: (page: Page) => boolean;
  onRoot?: () => void;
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
      .filter((p) => (filter ? filter(p) : true))
      .filter((p) => !q || (p.title || "未命名").toLowerCase().includes(q))
      .slice(0, 40);
  }, [pages, query, excludeId, filter]);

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
      {onRoot && (
        <button
          onClick={() => {
            onRoot();
            onClose();
          }}
          className="mt-2 flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-[13.5px] transition-colors hover:bg-hover"
        >
          <House size={14} className="text-faint" />
          顶层（无父页面）
        </button>
      )}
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
  const [from, setFrom] = useState("#f7b7a3");
  const [to, setTo] = useState("#a8c8e6");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const customGradient = `linear-gradient(120deg, ${from} 0%, ${to} 100%)`;

  async function upload(file: File) {
    setBusy(true);
    try {
      const data = new FormData();
      data.append("file", file);
      const response = await fetch("/api/upload", { method: "POST", body: data });
      if (!response.ok) return;
      const payload = (await response.json()) as { url: string };
      onChange(payload.url);
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="封面" width={472} bordered={false}>
      <div className="grid grid-cols-3 gap-3">
        {Object.entries(COVERS).map(([key, background]) => (
          <div key={key} className="group">
            <button
              onClick={() => {
                onChange(key);
                onClose();
              }}
              className={cn(
                "relative h-[68px] w-full rounded-lg shadow-[0_1px_2px_rgba(15,15,15,0.08)] transition duration-150 hover:-translate-y-0.5 hover:shadow-[0_6px_16px_rgba(15,15,15,0.16)]",
                value === key && "ring-2 ring-ink/30 ring-offset-2 ring-offset-bg",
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

      <div className="mt-5">
        <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-faint">
          自定义渐变
        </p>
        <div className="mt-2 flex items-center gap-2">
          <input
            type="color"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            aria-label="渐变起始色"
            className="h-8 w-9 cursor-pointer rounded-md border border-line bg-transparent p-0.5"
          />
          <input
            type="color"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            aria-label="渐变结束色"
            className="h-8 w-9 cursor-pointer rounded-md border border-line bg-transparent p-0.5"
          />
          <span
            className="h-8 flex-1 rounded-md shadow-[inset_0_0_0_1px_rgba(15,15,15,0.06)]"
            style={{ background: customGradient }}
          />
          <button
            type="button"
            onClick={() => {
              onChange(customGradient);
              onClose();
            }}
            className="h-8 rounded-md bg-ink px-3 text-[12px] font-medium text-white transition-opacity hover:opacity-90"
          >
            应用
          </button>
        </div>
      </div>

      <div className="mt-5 flex items-center gap-4">
        <span className="text-[11.5px] text-faint">图片封面可上下拖动调整位置</span>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className="text-[12.5px] text-muted transition-colors hover:text-ink disabled:opacity-50"
        >
          {busy ? "上传中…" : "上传图片"}
        </button>
        <button
          onClick={() => {
            onChange(null);
            onClose();
          }}
          className="text-[12.5px] text-muted transition-colors hover:text-ink"
        >
          移除封面
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void upload(file);
            event.target.value = "";
          }}
        />
      </div>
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
