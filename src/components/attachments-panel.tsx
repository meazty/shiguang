"use client";

import { useEffect, useState } from "react";
import { Copy, FileText, Link2 } from "@/components/ui/icons";

type Attachment = {
  key: string;
  name: string;
  url: string;
  size: number;
  updatedAt: string;
  kind: string;
};

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function AttachmentsPanel() {
  const [items, setItems] = useState<Attachment[] | null>(null);
  const [source, setSource] = useState<"local" | "s3">("local");
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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

  return (
    <div className="space-y-3 pt-4">
      <div className="flex items-center justify-between">
        <p className="text-[12px] text-faint">
          {loading
            ? "读取中…"
            : error
              ? "读取失败"
              : `${source === "s3" ? "来自 S3 存储" : "来自本地存储"} · ${items?.length ?? 0} 个文件`}
        </p>
        <button
          type="button"
          onClick={() => void load()}
          className="h-7 rounded-md border border-line px-2.5 text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink"
        >
          刷新
        </button>
      </div>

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
        {items?.length === 0 && (
          <p className="px-4 py-8 text-center text-[12.5px] text-faint">
            还没有上传文件
          </p>
        )}
        {items?.map((item) => (
          <div
            key={item.url}
            className="flex items-center gap-3 border-b border-line px-3 py-2.5 last:border-0"
          >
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
            <button
              type="button"
              onClick={() =>
                window.open(item.url, "_blank", "noopener,noreferrer")
              }
              className="h-7 rounded-md px-2 text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink"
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
              className="flex h-7 items-center gap-1 rounded-md px-2 text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink"
            >
              {copied === item.url ? <Copy size={12} /> : <Link2 size={12} />}
              {copied === item.url ? "已复制" : "复制链接"}
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!window.confirm(`删除 ${item.name}？`)) return;
                await fetch(
                  `/api/attachments?key=${encodeURIComponent(item.key)}&name=${encodeURIComponent(item.name)}`,
                  { method: "DELETE" },
                );
                await load();
              }}
              className="h-7 rounded-md px-2 text-[12px] text-danger transition-colors hover:bg-danger/10"
            >
              删除
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
