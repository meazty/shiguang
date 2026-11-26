"use client";

import { useEffect, useState } from "react";
import { FileText, ArrowUpRight } from "@/components/ui/icons";
import { Modal } from "@/components/page/modal";

export type PreviewAttachment = {
  url: string;
  name: string;
  kind: string;
};

const IMAGE = new Set(["png", "jpg", "jpeg", "webp", "gif", "avif", "svg", "bmp", "heic"]);
const VIDEO = new Set(["mp4", "webm", "mov", "mkv", "m4v"]);
const AUDIO = new Set(["mp3", "wav", "ogg", "m4a", "flac", "aac"]);
const TEXT = new Set(["txt", "md", "json", "csv", "log", "xml", "yaml", "yml", "ts", "js", "css", "html"]);

export function AttachmentPreview({
  item,
  open,
  onClose,
}: {
  item: PreviewAttachment | null;
  open: boolean;
  onClose: () => void;
}) {
  const [text, setText] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ext = item?.kind.toLowerCase() ?? "";

  useEffect(() => {
    if (!open || !item) return;
    setText(null);
    setError(null);
    if (!TEXT.has(ext)) return;
    const controller = new AbortController();
    setLoading(true);
    fetch(item.url, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`读取失败（${response.status}）`);
        return response.text();
      })
      .then((value) => setText(value.slice(0, 30000)))
      .catch((cause) => {
        if ((cause as Error).name !== "AbortError") {
          setError((cause as Error).message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [open, item, ext]);

  if (!item) return null;

  const openExternal = () =>
    window.open(item.url, "_blank", "noopener,noreferrer");

  return (
    <Modal open={open} onClose={onClose} title={item.name} width={900}>
      <div className="flex min-h-[240px] max-h-[70vh] items-center justify-center overflow-auto rounded-[var(--lm-radius-card)] border border-line bg-surface p-2">
        {IMAGE.has(ext) ? (
          <img
            src={item.url}
            alt={item.name}
            className="max-h-[66vh] max-w-full cursor-zoom-in rounded-md object-contain"
            onClick={openExternal}
          />
        ) : VIDEO.has(ext) ? (
          <video src={item.url} controls className="max-h-[66vh] max-w-full rounded-md" />
        ) : AUDIO.has(ext) ? (
          <audio src={item.url} controls className="w-full" />
        ) : ext === "pdf" ? (
          <iframe
            src={item.url}
            title={item.name}
            className="h-[66vh] w-full rounded-md bg-white"
          />
        ) : TEXT.has(ext) ? (
          <div className="h-full w-full">
            {loading ? (
              <p className="py-16 text-center text-[12.5px] text-faint">
                正在读取…
              </p>
            ) : error ? (
              <p className="py-16 text-center text-[12.5px] text-danger">
                {error}
              </p>
            ) : (
              <pre className="max-h-[64vh] overflow-auto whitespace-pre-wrap break-words px-3 py-2 font-mono text-[12px] leading-relaxed text-ink">
                {text}
              </pre>
            )}
          </div>
        ) : (
          <div className="py-14 text-center">
            <FileText size={28} className="mx-auto text-faint" />
            <p className="mt-3 text-[13px] text-muted">这个格式暂不支持预览</p>
            <p className="mt-1 text-[11.5px] text-faint">
              可以下载后用本地应用打开
            </p>
          </div>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between">
        <span className="text-[11px] text-faint">
          {item.kind ? item.kind.toUpperCase() : "文件"}
        </span>
        <button
          type="button"
          onClick={openExternal}
          className="inline-flex h-8 items-center gap-1.5 rounded-[var(--lm-radius-control)] border border-line px-3 text-[12.5px] text-muted transition-colors hover:bg-hover hover:text-ink"
        >
          <ArrowUpRight size={13} />
          在新标签打开
        </button>
      </div>
    </Modal>
  );
}
