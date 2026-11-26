"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileText, ArrowUpRight, RotateCcw, Fullscreen } from "@/components/ui/icons";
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
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(
    null,
  );
  const pdfRef = useRef<HTMLIFrameElement>(null);
  const ext = item?.kind.toLowerCase() ?? "";

  useEffect(() => {
    if (!open || !item) return;
    setText(null);
    setError(null);
    setZoom(1);
    setRotation(0);
    setPan({ x: 0, y: 0 });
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
      {IMAGE.has(ext) && (
        <div className="mb-2 flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => setZoom((value) => Math.max(0.5, value - 0.25))}
            className="flex h-7 w-7 items-center justify-center rounded-[var(--lm-radius-control)] border border-line text-[15px] text-muted transition-colors hover:bg-hover hover:text-ink"
            aria-label="缩小"
          >
            −
          </button>
          <span className="w-12 text-center text-[11px] tabular-nums text-faint">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((value) => Math.min(3, value + 0.25))}
            className="flex h-7 w-7 items-center justify-center rounded-[var(--lm-radius-control)] border border-line text-[15px] text-muted transition-colors hover:bg-hover hover:text-ink"
            aria-label="放大"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setRotation(0);
              setPan({ x: 0, y: 0 });
            }}
            className="ml-1 flex h-7 items-center rounded-[var(--lm-radius-control)] border border-line px-2 text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-ink"
          >
            重置
          </button>
          <button
            type="button"
            onClick={() => setRotation((value) => (value + 90) % 360)}
            className="flex h-7 w-7 items-center justify-center rounded-[var(--lm-radius-control)] border border-line text-muted transition-colors hover:bg-hover hover:text-ink"
            title="旋转 90°"
            aria-label="旋转 90 度"
          >
            <RotateCcw size={13} />
          </button>
          <a
            href={item.url}
            download={item.name}
            className="flex h-7 w-7 items-center justify-center rounded-[var(--lm-radius-control)] border border-line text-muted transition-colors hover:bg-hover hover:text-ink"
            title="下载"
            aria-label="下载"
          >
            <Download size={13} />
          </a>
        </div>
      )}
      {ext === "pdf" && (
        <div className="mb-2 flex items-center justify-end">
          <button
            type="button"
            onClick={() => {
              pdfRef.current?.requestFullscreen?.().catch(() => undefined);
            }}
            className="inline-flex h-7 items-center gap-1.5 rounded-[var(--lm-radius-control)] border border-line px-2.5 text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-ink"
          >
            <Fullscreen size={13} />
            全屏
          </button>
        </div>
      )}
      <div className="flex min-h-[240px] max-h-[70vh] items-center justify-center overflow-hidden rounded-[var(--lm-radius-card)] border border-line bg-surface p-2">
        {IMAGE.has(ext) ? (
          <img
            src={item.url}
            alt={item.name}
            draggable={false}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = {
                x: event.clientX,
                y: event.clientY,
                px: pan.x,
                py: pan.y,
              };
              setDragging(true);
            }}
            onPointerMove={(event) => {
              if (!drag.current) return;
              setPan({
                x: drag.current.px + event.clientX - drag.current.x,
                y: drag.current.py + event.clientY - drag.current.y,
              });
            }}
            onPointerUp={(event) => {
              drag.current = null;
              setDragging(false);
              event.currentTarget.releasePointerCapture(event.pointerId);
            }}
            onPointerCancel={() => {
              drag.current = null;
              setDragging(false);
            }}
            className="h-auto max-h-[66vh] max-w-none select-none rounded-md object-contain transition-transform duration-150"
            style={{
              width: `${zoom * 100}%`,
              transform: `translate(${pan.x}px, ${pan.y}px) rotate(${rotation}deg)`,
              cursor: dragging ? "grabbing" : "grab",
            }}
          />
        ) : VIDEO.has(ext) ? (
          <video src={item.url} controls className="max-h-[66vh] max-w-full rounded-md" />
        ) : AUDIO.has(ext) ? (
          <audio src={item.url} controls className="w-full" />
        ) : ext === "pdf" ? (
          <iframe
            ref={pdfRef}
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
        <div className="flex items-center gap-1.5">
          {!IMAGE.has(ext) && (
            <a
              href={item.url}
              download={item.name}
              className="inline-flex h-8 items-center gap-1.5 rounded-[var(--lm-radius-control)] border border-line px-3 text-[12.5px] text-muted transition-colors hover:bg-hover hover:text-ink"
            >
              <Download size={13} />
              下载
            </a>
          )}
          <button
            type="button"
            onClick={openExternal}
            className="inline-flex h-8 items-center gap-1.5 rounded-[var(--lm-radius-control)] border border-line px-3 text-[12.5px] text-muted transition-colors hover:bg-hover hover:text-ink"
          >
            <ArrowUpRight size={13} />
            在新标签打开
          </button>
        </div>
      </div>
    </Modal>
  );
}
