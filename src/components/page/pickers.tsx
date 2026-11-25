"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, FileText, House, Search, Upload } from "@/components/ui/icons";
import { PageIcon } from "@/components/page-icon";
import { ICON_CATALOG } from "@/components/ui/icon-catalog";
import {
  EMOJI_GROUP_LABELS,
  EMOJI_GROUP_ORDER,
  loadEmojis,
  type EmojiItem,
} from "@/lib/emojis";
import { Modal } from "./modal";
import type { Page } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  invalidateGalleryClient,
  loadGallery,
  peekGallery,
} from "@/lib/gallery-client";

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
  aurora: "linear-gradient(120deg,#c2e9fb 0%,#a1c4fd 50%,#8fb8f6 100%)",
  lavender: "linear-gradient(120deg,#efe6ff 0%,#d9c8f5 50%,#c0a8e8 100%)",
  mint: "linear-gradient(120deg,#e4f7ef 0%,#bfe8d8 50%,#96d3bd 100%)",
  sunset: "linear-gradient(120deg,#ffd0a1 0%,#ff9d8a 45%,#f2739b 100%)",
  ocean: "linear-gradient(120deg,#d6f0f7 0%,#9ed3e8 50%,#69b3d6 100%)",
  forest: "linear-gradient(120deg,#dfe9d5 0%,#b6cda6 50%,#8baa7c 100%)",
  berry: "linear-gradient(120deg,#f7dce6 0%,#e8aec8 50%,#cf87ad 100%)",
  clay: "linear-gradient(120deg,#f3e3d3 0%,#dfc0a5 50%,#c49a7c 100%)",
  steel: "linear-gradient(120deg,#e6ebef 0%,#c5ced6 50%,#9faab5 100%)",
  butter: "linear-gradient(120deg,#fff4cf 0%,#ffe49a 50%,#f5cd68 100%)",
  blush: "linear-gradient(120deg,#ffeef2 0%,#ffd0dc 50%,#f5aec2 100%)",
  graphite: "linear-gradient(120deg,#3a3a3a 0%,#555 50%,#707070 100%)",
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
  aurora: "极光",
  lavender: "薰衣草",
  mint: "薄荷",
  sunset: "日落",
  ocean: "海洋",
  forest: "森林",
  berry: "莓果",
  clay: "陶土",
  steel: "钢铁",
  butter: "奶油",
  blush: "胭脂",
  graphite: "石墨",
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
  title = "链接到页面",
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (page: Page) => void;
  excludeId?: string;
  filter?: (page: Page) => boolean;
  onRoot?: () => void;
  title?: string;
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
    <Modal open={open} onClose={onClose} title={title} width={480}>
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
          <House size={16} className="text-faint" />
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
            <span className="flex w-5 shrink-0 items-center justify-center">
              {page.icon ? (
                <PageIcon icon={page.icon} size={18} />
              ) : (
                <FileText size={16} className="text-faint" />
              )}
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
  const [tab, setTab] = useState<"gallery" | "library" | "upload" | "link">("gallery");
  const [gallery, setGallery] = useState<Array<{ url: string; name: string; thumbUrl?: string }>>([]);
  const [galleryReady, setGalleryReady] = useState(false);
  const [from, setFrom] = useState("#f7b7a3");
  const [to, setTo] = useState("#a8c8e6");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const customGradient = `linear-gradient(120deg, ${from} 0%, ${to} 100%)`;

  useEffect(() => {
    if (!open) return;
    setTab("gallery");
    setUrl("");
    const cached = peekGallery();
    if (cached) {
      setGallery(cached.items);
      setGalleryReady(cached.ready);
    }
    loadGallery()
      .then((data) => {
        setGallery(data.items);
        setGalleryReady(data.ready);
      })
      .catch(() => {
        if (!cached) {
          setGallery([]);
          setGalleryReady(false);
        }
      });
  }, [open]);

  async function upload(file: File) {
    setBusy(true);
    try {
      const data = new FormData();
      data.append("file", file);
      const response = await fetch("/api/upload", { method: "POST", body: data });
      if (!response.ok) return;
      const payload = (await response.json()) as { url: string };
      invalidateGalleryClient();
      onChange(payload.url);
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="封面" width={560} bordered={false} hideHeader>
      <div className="flex items-center gap-1 border-b border-line">
        {(
          [
            ["gallery", "画廊"],
            ...(galleryReady ? ([["library", "图库"]] as const) : []),
            ["upload", "上传"],
            ["link", "链接"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={cn(
              "-mb-px border-b-2 px-2.5 pb-2 text-[13px] transition-colors",
              tab === key
                ? "border-ink text-ink"
                : "border-transparent text-faint hover:text-muted",
            )}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            onChange(null);
            onClose();
          }}
          className="ml-auto pb-2 text-[13px] text-faint transition-colors hover:text-ink"
        >
          移除
        </button>
      </div>

      {tab === "gallery" && (
        <div className="pt-4">
          <div className="grid grid-cols-4 gap-2.5">
            {Object.entries(COVERS).map(([key, background]) => (
              <button
                key={key}
                onClick={() => {
                  onChange(key);
                  onClose();
                }}
                className={cn(
                  "relative h-[62px] w-full rounded-md shadow-[0_1px_2px_rgba(15,15,15,0.08)] transition duration-150 hover:-translate-y-0.5 hover:shadow-[0_6px_16px_rgba(15,15,15,0.16)]",
                  value === key && "ring-2 ring-ink/30 ring-offset-2 ring-offset-bg",
                )}
                style={{ background }}
                title={COVER_NAMES[key]}
              >
                {value === key && (
                  <Check size={14} className="absolute right-1.5 top-1.5 text-white drop-shadow" />
                )}
              </button>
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
        </div>
      )}


      {tab === "library" && (
        <div className="pt-4">
          {gallery.length === 0 ? (
            <p className="py-8 text-center text-[12.5px] text-faint">
              图库为空，先在设置里配置 S3 存储，或向该桶上传图片。
            </p>
          ) : (
            <div className="grid max-h-[360px] grid-cols-4 gap-2.5 overflow-y-auto">
              {gallery.map((item) => (
                <button
                  key={item.url}
                  type="button"
                  title={item.name}
                  onClick={() => {
                    onChange(item.url);
                    onClose();
                  }}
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
              ))}
            </div>
          )}
        </div>
      )}
      {tab === "upload" && (
        <div className="pt-5">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className="flex h-[92px] w-full flex-col items-center justify-center gap-2 rounded-md border border-dashed border-line-strong text-[13px] text-muted transition-colors hover:border-accent hover:text-accent disabled:opacity-60"
          >
            <Upload size={20} />
            {busy ? "上传中…" : "上传图片"}
          </button>
          <p className="mt-3 text-center text-[12px] text-faint">
            或将图片拖入 / 粘贴到页面后设置为封面
          </p>
        </div>
      )}

      {tab === "link" && (
        <form
          className="pt-5"
          onSubmit={(event) => {
            event.preventDefault();
            const next = url.trim();
            if (!next) return;
            onChange(next);
            onClose();
          }}
        >
          <input
            autoFocus
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="粘贴图片链接…"
            className="lm-field h-10 w-full px-3 text-[13.5px]"
          />
          <button
            type="submit"
            className="mt-4 h-9 w-full rounded-md bg-ink text-[13px] font-medium text-white transition-opacity hover:opacity-90"
          >
            提交
          </button>
          <p className="mt-3 text-center text-[12px] text-faint">
            适用于网络上任何图片。
          </p>
        </form>
      )}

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
  const [tab, setTab] = useState<"emoji" | "icon" | "upload">("emoji");
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("Smileys & Emotion");
  const [emojis, setEmojis] = useState<EmojiItem[]>([]);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setTab("emoji");
    void loadEmojis().then((items) =>
      setEmojis(
        items.flatMap((item) => {
          const char = prefersEmojiPresentation(item.char);
          return char && emojiSupported(char) ? [{ ...item, char }] : [];
        }),
      ),
    );
  }, [open]);

  const emojiList = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      return emojis
        .filter(
          (item) =>
            item.name.includes(q) ||
            (EMOJI_GROUP_LABELS[item.group] ?? "").includes(q),
        )
        .slice(0, 240);
    }
    return emojis.filter((item) => item.group === group).slice(0, 240);
  }, [emojis, group, query]);

  const iconList = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ICON_CATALOG;
    return ICON_CATALOG.filter(
      (item) => item.label.includes(q) || item.id.includes(q),
    );
  }, [query]);

  const pick = (icon: string) => {
    onChange(icon);
    onClose();
  };

  async function upload(file: File) {
    setBusy(true);
    try {
      const data = new FormData();
      data.append("file", file);
      const response = await fetch("/api/upload", { method: "POST", body: data });
      if (!response.ok) return;
      const payload = (await response.json()) as { url: string };
      pick(payload.url);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="页面图标" width={560} bordered={false} hideHeader>
      <div className="flex items-center gap-1 border-b border-line">
        {(
          [
            ["emoji", "表情符号"],
            ["icon", "图标"],
            ["upload", "上传"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={cn(
              "-mb-px border-b-2 px-2.5 pb-2 text-[13px] transition-colors",
              tab === key
                ? "border-ink text-ink"
                : "border-transparent text-faint hover:text-muted",
            )}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            onChange(null);
            onClose();
          }}
          className="ml-auto pb-2 text-[13px] text-faint transition-colors hover:text-ink"
        >
          移除
        </button>
      </div>

      {tab !== "upload" && (
        <div className="lm-field-wrap mt-4 flex items-center gap-2 rounded-md px-2.5">
          <Search size={14} className="text-faint" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="筛选…"
            className="h-9 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-faint"
          />
        </div>
      )}

      {tab === "emoji" && (
        <>
          {!query.trim() && (
            <div className="mt-3 flex flex-wrap gap-1">
              {EMOJI_GROUP_ORDER.filter(
                (name) =>
                  name !== "Component" &&
                  name !== "Flags" &&
                  emojis.some((item) => item.group === name),
              ).map(
                (name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setGroup(name)}
                    className={cn(
                      "h-7 rounded-md px-2 text-[12px] transition-colors",
                      group === name
                        ? "bg-active text-ink"
                        : "text-muted hover:bg-hover",
                    )}
                  >
                    {EMOJI_GROUP_LABELS[name]}
                  </button>
                ),
              )}
            </div>
          )}
          <div className="mt-3 grid max-h-[320px] grid-cols-9 gap-0.5 overflow-y-auto">
            {emojiList.map((item) => (
              <button
                key={item.char}
                type="button"
                title={item.name}
                onClick={() => pick(item.char)}
                className="flex h-8 w-8 items-center justify-center rounded-md text-[20px] leading-none transition-colors hover:bg-hover"
              >
                {item.char}
              </button>
            ))}
          </div>
        </>
      )}

      {tab === "icon" && (
        <div className="mt-3 grid max-h-[360px] grid-cols-9 gap-0.5 overflow-y-auto">
          {iconList.map((item) => {
            const Icon = item.Icon;
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                onClick={() => pick(`tabler:${item.id}`)}
                className="flex h-9 w-9 items-center justify-center rounded-md text-muted transition-colors hover:bg-hover hover:text-ink"
              >
                <Icon size={20} stroke={1.75} />
              </button>
            );
          })}
        </div>
      )}


      {tab === "upload" && (
        <div className="pt-5">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className="flex h-[92px] w-full flex-col items-center justify-center gap-2 rounded-md border border-dashed border-line-strong text-[13px] text-muted transition-colors hover:border-accent hover:text-accent disabled:opacity-60"
          >
            <Upload size={20} />
            {busy ? "上传中…" : "上传图片"}
          </button>
          <p className="mt-3 text-center text-[12px] text-faint">
            或粘贴图片链接后上传
          </p>
        </div>
      )}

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
    </Modal>
  );
}
let emojiCanvas: HTMLCanvasElement | null = null;

/** Detect glyphs the platform emoji font cannot draw (they show as tofu). */
function emojiSupported(char: string): boolean {
  if (typeof document === "undefined") return true;
  emojiCanvas ??= document.createElement("canvas");
  emojiCanvas.width = 24;
  emojiCanvas.height = 24;
  const ctx = emojiCanvas.getContext("2d");
  if (!ctx) return true;
  const paint = (text: string) => {
    ctx.clearRect(0, 0, 24, 24);
    ctx.font =
      "20px 'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif";
    ctx.textBaseline = "top";
    ctx.fillText(text, 0, 0);
    return ctx.getImageData(0, 0, 24, 24).data.join(",");
  };
  const missing = paint("\u{10FFFF}");
  const missing2 = paint("\u{FFFFF}");
  const rendered = paint(char);
  return rendered !== missing && rendered !== missing2;
}
/** Text-default symbols need VS16 to render as color emoji; otherwise skip. */
function prefersEmojiPresentation(char: string): string | null {
  const code = char.codePointAt(0) ?? 0;
  if (code >= 0x1f000) return char;
  const withSelector = `${char}\uFE0F`;
  return emojiSupported(withSelector) ? withSelector : null;
}
export function ImagePicker({
  open,
  onClose,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (url: string) => void;
}) {
  const [tab, setTab] = useState<"upload" | "library">("upload");
  const [gallery, setGallery] = useState<Array<{ url: string; name: string; thumbUrl?: string }>>([]);
  const [galleryReady, setGalleryReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setTab("upload");
    const cached = peekGallery();
    if (cached) {
      setGallery(cached.items);
      setGalleryReady(cached.ready);
    }
    loadGallery()
      .then((data) => {
        setGallery(data.items);
        setGalleryReady(data.ready);
      })
      .catch(() => {
        if (!cached) {
          setGallery([]);
          setGalleryReady(false);
        }
      });
  }, [open]);

  async function upload(file: File) {
    setBusy(true);
    try {
      const data = new FormData();
      data.append("file", file);
      const response = await fetch("/api/upload", { method: "POST", body: data });
      if (!response.ok) return;
      const payload = (await response.json()) as { url: string };
      invalidateGalleryClient();
      onSelect(payload.url);
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="插入图片"
      width={560}
      bordered={false}
      hideHeader
    >
      <div className="flex items-center gap-1 border-b border-line">
        {(
          [
            ["upload", "上传"],
            ...(galleryReady ? ([["library", "图库"]] as const) : []),
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={cn(
              "-mb-px border-b-2 px-2.5 pb-2 text-[13px] transition-colors",
              tab === key
                ? "border-ink text-ink"
                : "border-transparent text-faint hover:text-muted",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "upload" && (
        <div className="pt-5">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className="flex h-[92px] w-full flex-col items-center justify-center gap-2 rounded-md border border-dashed border-line-strong text-[13px] text-muted transition-colors hover:border-accent hover:text-accent disabled:opacity-60"
          >
            <Upload size={20} />
            {busy ? "上传中…" : "上传图片"}
          </button>
          <p className="mt-3 text-center text-[12px] text-faint">
            上传后会插入到当前光标位置。
          </p>
        </div>
      )}

      {tab === "library" && (
        <div className="grid max-h-[380px] grid-cols-4 gap-2.5 overflow-y-auto pt-4">
          {gallery.map((item) => (
            <button
              key={item.url}
              type="button"
              title={item.name}
              onClick={() => {
                onSelect(item.url);
                onClose();
              }}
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
          ))}
        </div>
      )}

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
    </Modal>
  );
}