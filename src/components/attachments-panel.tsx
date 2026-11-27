"use client";

import { useEffect, useMemo, useState } from "react";
import { UsageLocations } from "@/components/usage-locations";
import { AttachmentPreview } from "@/components/attachment-preview";
import { Copy, FileText, Link2 } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { useConfirm } from "@/components/ui/confirm";

type Kind = "image" | "video" | "audio" | "document" | "archive" | "other";
type Attachment = {
  key: string;
  name: string;
  url: string;
  size: number;
  updatedAt: string;
  kind: string;
};

const GROUPS: Array<{ key: "all" | Kind; label: string }> = [
  { key: "all", label: "所有文件" },
  { key: "image", label: "图片" },
  { key: "video", label: "视频" },
  { key: "audio", label: "音频" },
  { key: "document", label: "文档" },
  { key: "archive", label: "压缩包" },
  { key: "other", label: "其他" },
];

const EXTENSIONS: Record<Kind, string[]> = {
  image: ["png", "jpg", "jpeg", "webp", "gif", "avif", "svg", "bmp", "heic"],
  video: ["mp4", "webm", "mov", "mkv", "avi", "m4v"],
  audio: ["mp3", "wav", "ogg", "m4a", "flac", "aac"],
  document: ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "md", "json", "csv", "log"],
  archive: ["zip", "rar", "7z", "tar", "gz"],
  other: [],
};

function groupOf(kind: string): Kind {
  const ext = kind.toLowerCase();
  for (const group of ["image", "video", "audio", "document", "archive"] as const) {
    if (EXTENSIONS[group].includes(ext)) return group;
  }
  return "other";
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function AttachmentsPanel() {
  const confirm = useConfirm();
  const [items, setItems] = useState<Attachment[] | null>(null);
  const [source, setSource] = useState<"local" | "s3">("local");
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<"all" | Kind>("all");
  const [orphans, setOrphans] = useState<Attachment[] | null>(null);
  const [scanning, setScanning] = useState(false);
  const [orphanMessage, setOrphanMessage] = useState<string | null>(null);
  const [usageKey, setUsageKey] = useState<string | null>(null);
  const [preview, setPreview] = useState<Attachment | null>(null);
  const [usageLoading, setUsageLoading] = useState(false);
  const [references, setReferences] = useState<
    Array<{ pageId: string; title: string; kind: string }>
  >([]);
  const [breakdown, setBreakdown] = useState<
    Array<{ label: string; count: number }>
  >([]);
  const [detailRefs, setDetailRefs] = useState<
    Array<{ label: string; pageId: string | null; title: string }>
  >([]);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/attachments");
      const data = (await response.json()) as {
        items?: Attachment[];
        source?: "local" | "s3";
        error?: string;
      };
      if (!response.ok) throw new Error(data.error ?? "读取附件失败");
      setItems(data.items ?? []);
      setSource(data.source ?? "local");
    } catch (cause) {
      setError((cause as Error).message);
      setItems([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function showUsage(item: Attachment) {
    if (usageKey === item.key) {
      setUsageKey(null);
      return;
    }
    setUsageKey(item.key);
    setUsageLoading(true);
    setReferences([]);
    setBreakdown([]);
    setDetailRefs([]);
    try {
      const params = new URLSearchParams({ key: item.key, url: item.url });
      const response = await fetch(
        `/api/attachments/usage?${params.toString()}`,
      );
      const data = (await response.json()) as {
        references?: Array<{ pageId: string; title: string; kind: string }>;
        breakdown?: Array<{ label: string; count: number }>;
        details?: Array<{
          label: string;
          pageId: string | null;
          title: string;
        }>;
      };
      setReferences(data.references ?? []);
      setBreakdown(data.breakdown ?? []);
      setDetailRefs(data.details ?? []);
    } catch {
      setReferences([]);
      setBreakdown([]);
      setDetailRefs([]);
    } finally {
      setUsageLoading(false);
    }
  }

  async function scanOrphans() {
    setScanning(true);
    setOrphanMessage(null);
    try {
      const response = await fetch("/api/attachments/orphans");
      const data = (await response.json()) as {
        items?: Attachment[];
        error?: string;
      };
      if (!response.ok) throw new Error(data.error ?? "检查失败");
      const found = data.items ?? [];
      setOrphans(found);
      setOrphanMessage(
        found.length === 0
          ? "没有发现未被页面引用的文件"
          : `发现 ${found.length} 个未被任何页面、封面或评论引用的文件`,
      );
    } catch (cause) {
      setOrphanMessage((cause as Error).message);
    } finally {
      setScanning(false);
    }
  }

  async function cleanOrphans() {
    if (!orphans || orphans.length === 0) return;
    const ok = await confirm({
      title: "清理未使用文件",
      description: `删除 ${orphans.length} 个没有被任何页面引用的文件？此操作无法撤销。`,
      confirmLabel: "全部删除",
      danger: true,
    });
    if (!ok) return;
    try {
      const response = await fetch("/api/attachments/orphans", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ keys: orphans.map((item) => item.key) }),
      });
      const data = (await response.json()) as {
        deleted?: number;
        error?: string;
      };
      if (!response.ok) throw new Error(data.error ?? "清理失败");
      setOrphanMessage(`已删除 ${data.deleted ?? 0} 个未使用文件`);
      setOrphans(null);
      await load();
    } catch (cause) {
      setOrphanMessage((cause as Error).message);
    }
  }

  const groups = useMemo(() => {
    const list = items ?? [];
    const counts = new Map<string, number>();
    for (const item of list) {
      const group = groupOf(item.kind);
      counts.set(group, (counts.get(group) ?? 0) + 1);
    }
    return { list, counts };
  }, [items]);

  const visible =
    tab === "all"
      ? groups.list
      : groups.list.filter((item) => groupOf(item.kind) === tab);

  return (
    <div className="space-y-4 pt-4">
      <div className="flex items-center gap-0.5 overflow-x-auto border-b border-line [scrollbar-width:none]">
        {GROUPS.map((group) => {
          const count =
            group.key === "all"
              ? groups.list.length
              : (groups.counts.get(group.key) ?? 0);
          return (
            <button
              key={group.key}
              type="button"
              onClick={() => setTab(group.key)}
              className={cn(
                "-mb-px flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-2.5 pb-2 text-[12.5px] transition-colors",
                tab === group.key
                  ? "border-ink text-ink"
                  : "border-transparent text-faint hover:text-muted",
              )}
            >
              {group.label}
              <span className="text-[10.5px] text-faint">{count}</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="min-w-0 text-[12px] leading-relaxed text-faint">
          {loading
            ? "读取中…"
            : error
              ? "读取失败"
              : `${source === "s3" ? "来自 S3 存储" : "来自本地存储"} · ${tab === "all" ? (items?.length ?? 0) : visible.length} 个文件`}
        </p>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => void scanOrphans()}
            disabled={scanning}
            className="h-7 whitespace-nowrap rounded-md border border-line px-2.5 text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
          >
            {scanning ? "检查中…" : "检查未使用"}
          </button>
          <button
            type="button"
            onClick={() => void load()}
            className="h-7 whitespace-nowrap rounded-md border border-line px-2.5 text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink"
          >
            刷新
          </button>
        </div>
      </div>

      {orphanMessage && (
        <div className="flex items-center justify-between gap-3 rounded-[var(--lm-radius-card)] border border-line bg-surface px-3 py-2">
          <p className="min-w-0 flex-1 text-[12px] text-muted">
            {orphanMessage}
          </p>
          {orphans && orphans.length > 0 && (
            <button
              type="button"
              onClick={() => void cleanOrphans()}
              className="shrink-0 rounded-[var(--lm-radius-control)] px-2 py-1 text-[12px] text-danger transition-colors hover:bg-danger/10"
            >
              全部删除
            </button>
          )}
        </div>
      )}

      {usageKey && (
        <UsageLocations
          loading={usageLoading}
          references={references}
          onClose={() => setUsageKey(null)}
          details={breakdown}
          detailRefs={detailRefs}
        />
      )}

      {error && (
        <div className="rounded-[var(--lm-radius-card)] border border-danger/30 bg-danger/5 px-3 py-2 text-[12px] text-danger">
          读取附件失败：{error}
          <button
            type="button"
            onClick={() => void load()}
            className="ml-2 underline underline-offset-2"
          >
            重试
          </button>
        </div>
      )}

      <div className="overflow-hidden rounded-[var(--lm-radius-card)] border border-line">
        {visible.length === 0 && (
          <p className="px-4 py-8 text-center text-[12.5px] text-faint">
            {tab === "all" ? "还没有上传文件" : "这个分类下还没有文件"}
          </p>
        )}
        {visible.map((item) => (
          <div
            key={item.url}
            className="flex flex-col gap-2 border-b border-line p-3 last:border-0 sm:flex-row sm:items-center sm:gap-3 sm:py-2.5"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--lm-radius-control)] bg-surface text-faint">
                <FileText size={16} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] text-ink">{item.name}</p>
                <p className="text-[11px] text-faint">
                  {formatSize(item.size)}
                  {item.kind ? ` · ${item.kind.toUpperCase()}` : ""}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1 pl-11 sm:shrink-0 sm:justify-end sm:pl-0">
              <button
                type="button"
                onClick={() => setPreview(item)}
                className="h-7 shrink-0 whitespace-nowrap rounded-md px-2 text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink"
              >
                预览
              </button>
              <button
                type="button"
                onClick={() => void showUsage(item)}
                className="h-7 shrink-0 whitespace-nowrap rounded-md px-2 text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink"
              >
                引用
              </button>
              <button
                type="button"
                onClick={() =>
                  window.open(item.url, "_blank", "noopener,noreferrer")
                }
                className="h-7 shrink-0 whitespace-nowrap rounded-md px-2 text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink"
              >
                打开
              </button>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(
                    `${window.location.origin}${item.url}`,
                  );
                  setCopied(item.url);
                  setTimeout(() => setCopied(null), 1200);
                }}
                className="flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink"
              >
                {copied === item.url ? <Copy size={12} /> : <Link2 size={12} />}
                {copied === item.url ? "已复制" : "复制链接"}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await confirm({
                    title: "删除附件",
                    description: `删除「${item.name}」？此操作无法撤销。`,
                    confirmLabel: "删除",
                    danger: true,
                  });
                  if (!ok) return;
                  await fetch(
                    `/api/attachments?key=${encodeURIComponent(item.key)}&name=${encodeURIComponent(item.name)}`,
                    { method: "DELETE" },
                  );
                  await load();
                }}
                className="h-7 shrink-0 whitespace-nowrap rounded-md px-2 text-[12px] text-danger transition-colors hover:bg-danger/10"
              >
                删除
              </button>
            </div>
          </div>
        ))}
      </div>
      <AttachmentPreview
        item={preview}
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
      />
    </div>
  );
}
