"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Copy, Download, Fullscreen } from "@/components/ui/icons";
import { createReactBlockSpec } from "@blocknote/react";
import { useConfirm } from "@/components/ui/confirm";
import {
  boardTemplate,
  type BoardTemplate,
} from "@/components/editor/whiteboard-templates";

const Excalidraw: any = dynamic(
  () => import("@excalidraw/excalidraw").then((mod) => mod.Excalidraw),
  { ssr: false, loading: () => <BoardSkeleton /> },
);

function BoardSkeleton() {
  return (
    <div className="flex h-full items-center justify-center bg-surface/40 text-[12px] text-faint">
      正在加载画板…
    </div>
  );
}

type Scene = {
  elements?: unknown[];
  appState?: Record<string, unknown>;
  files?: Record<string, unknown>;
  assets?: Record<string, string>;
};

function parseScene(value: string): Scene {
  if (!value.trim()) return { elements: [], appState: {}, files: {}, assets: {} };
  try {
    const parsed = JSON.parse(value) as Scene;
    return {
      elements: Array.isArray(parsed.elements) ? parsed.elements : [],
      appState: parsed.appState ?? {},
      files: parsed.files ?? {},
      assets: parsed.assets ?? {},
    };
  } catch {
    return { elements: [], appState: {}, files: {}, assets: {} };
  }
}

function sceneSignature(scene: Scene): string {
  const appState = (scene.appState ?? {}) as {
    viewBackgroundColor?: string;
    scrollX?: number;
    scrollY?: number;
    zoom?: { value?: number };
  };
  return JSON.stringify({
    elements: (scene.elements ?? [])
      .map((element) => {
        const item = element as {
          id?: string;
          version?: number;
          versionNonce?: number;
        };
        return `${item.id ?? ""}:${item.version ?? 0}:${item.versionNonce ?? 0}`;
      })
      .join("|"),
    background: appState.viewBackgroundColor,
    scrollX: appState.scrollX,
    scrollY: appState.scrollY,
    zoom: appState.zoom?.value,
    files: Object.keys(scene.files ?? {}),
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function sceneForSave(
  scene: Scene,
  assets: Record<string, string>,
): Scene {
  const files: Record<string, unknown> = {};
  for (const [id, file] of Object.entries(scene.files ?? {})) {
    if (!assets[id]) files[id] = file;
  }
  return { ...scene, files, assets };
}

export function WhiteboardView({
  block,
  editor,
}: {
  block: {
    props: { scene?: string; height?: number; width?: number };
  };
  editor: {
    isEditable?: boolean;
    updateBlock: (...args: any[]) => void;
  };
}) {
  const scene = String(block.props.scene ?? "");
  const initialScene = useRef(parseScene(scene));
  const [size, setSize] = useState({
    width: Number(block.props.width ?? 0),
    height: Number(block.props.height ?? 420) || 420,
  });
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const wrapRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<any>(null);
  const [template, setTemplate] = useState("");
  const confirm = useConfirm();
  const latest = useRef<Scene>(initialScene.current);
  const lastContent = useRef(sceneSignature(initialScene.current));
  const assetsRef = useRef<Record<string, string>>(
    initialScene.current.assets ?? {},
  );
  const uploading = useRef(new Set<string>());
  const [ready, setReady] = useState(
    Object.keys(initialScene.current.assets ?? {}).length === 0,
  );
  const blockRef = useRef(block);
  blockRef.current = block;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [exporting, setExporting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [dark, setDark] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [visible, setVisible] = useState(false);
  const readOnly = editor.isEditable === false;

  useEffect(() => {
    const node = wrapRef.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setVisible(true);
        observer.disconnect();
      },
      { rootMargin: "400px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const assets = initialScene.current.assets ?? {};
    if (Object.keys(assets).length === 0) {
      setReady(true);
      return;
    }
    let cancelled = false;
    void (async () => {
      const files = { ...(initialScene.current.files ?? {}) };
      await Promise.all(
        Object.entries(assets).map(async ([id, url]) => {
          if ((files[id] as { dataURL?: string } | undefined)?.dataURL) return;
          try {
            const response = await fetch(url);
            if (!response.ok) return;
            const blob = await response.blob();
            files[id] = {
              id,
              mimeType: blob.type || "image/png",
              dataURL: await blobToDataUrl(blob),
              created: Date.now(),
            };
          } catch {
            /* keep the board usable without this image */
          }
        }),
      );
      if (cancelled) return;
      const hydrated = { ...initialScene.current, files };
      initialScene.current = hydrated;
      latest.current = { ...latest.current, files };
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!maximized) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMaximized(false);
    };
    document.documentElement.dataset.whiteboardMax = "1";
    window.addEventListener("keydown", onKey, true);
    return () => {
      delete document.documentElement.dataset.whiteboardMax;
      window.removeEventListener("keydown", onKey, true);
    };
  }, [maximized]);

  function toggleMaximize() {
    setMaximized((value) => !value);
  }

  useEffect(() => {
    const sync = () =>
      setDark(document.documentElement.classList.contains("dark"));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    return () => {
      if (!timer.current) return;
      clearTimeout(timer.current);
      try {
        editor.updateBlock(blockRef.current, {
          props: {
            scene: JSON.stringify(
              sceneForSave(latest.current, assetsRef.current),
            ),
          },
        });
      } catch {
        /* editor may already be unmounted */
      }
    };
  }, [editor]);

  const persist = useCallback(
    (next: Scene) => {
      latest.current = next;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        editor.updateBlock(block, {
          props: {
            scene: JSON.stringify(sceneForSave(next, assetsRef.current)),
          },
        });
      }, 700);
    },
    [block, editor],
  );

  function startResize(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startY = event.clientY;
    const startWidth =
      sizeRef.current.width || wrapRef.current?.offsetWidth || 720;
    const startHeight = sizeRef.current.height;
    const maxWidth =
      wrapRef.current?.parentElement?.clientWidth ?? startWidth;
    const move = (moveEvent: PointerEvent) => {
      setSize({
        width: Math.max(
          280,
          Math.min(maxWidth, startWidth + moveEvent.clientX - startX),
        ),
        height: Math.max(
          220,
          Math.min(900, startHeight + moveEvent.clientY - startY),
        ),
      });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      const next = sizeRef.current;
      editor.updateBlock(block, {
        props: { width: next.width, height: next.height },
      });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  async function exportPng() {
    setExporting(true);
    try {
      const { exportToBlob } = await import("@excalidraw/excalidraw");
      const blob = await exportToBlob({
        elements: latest.current.elements ?? [],
        appState: {
          ...(latest.current.appState ?? {}),
          exportBackground: true,
          viewBackgroundColor: "#ffffff",
        },
        files: latest.current.files ?? {},
        mimeType: "image/png",
      } as never);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `whiteboard-${new Date().toISOString().slice(0, 10)}.png`;
      anchor.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  }

  async function ensureUploads(files: Record<string, unknown>) {
    const pending = Object.entries(files).filter(([id, file]) => {
      const dataURL = (file as { dataURL?: string }).dataURL ?? "";
      return (
        dataURL.startsWith("data:") &&
        !assetsRef.current[id] &&
        !uploading.current.has(id)
      );
    });
    if (pending.length === 0) return;
    for (const [id] of pending) uploading.current.add(id);
    await Promise.all(
      pending.map(async ([id, file]) => {
        try {
          const dataURL = (file as { dataURL?: string }).dataURL ?? "";
          const blob = await (await fetch(dataURL)).blob();
          const form = new FormData();
          form.append("file", new File([blob], `${id}.png`, { type: blob.type }));
          const response = await fetch("/api/upload", {
            method: "POST",
            body: form,
          });
          if (!response.ok) return;
          const data = (await response.json()) as { url?: string };
          if (data.url) assetsRef.current[id] = data.url;
        } catch {
          /* keep base64 when upload fails */
        } finally {
          uploading.current.delete(id);
        }
      }),
    );
    persist(latest.current);
  }

  async function insertTemplate(kind: BoardTemplate) {
    if ((latest.current.elements ?? []).length > 0) {
      const ok = await confirm({
        title: "替换当前画板内容",
        description:
          "当前画板内容会被所选模板替换，替换后仍可使用撤销恢复。",
        confirmLabel: "替换",
      });
      if (!ok) return;
    }
    try {
      const { convertToExcalidrawElements } = await import(
        "@excalidraw/excalidraw"
      );
      const elements = convertToExcalidrawElements(
        boardTemplate(kind) as never,
      );
      apiRef.current?.updateScene({ elements });
      latest.current = { ...latest.current, elements };
      persist(latest.current);
    } catch {
      /* ignore template errors */
    }
  }

  async function setAsCover() {
    const match = window.location.pathname.match(/^\/p\/([^/]+)/);
    if (!match) return;
    setExporting(true);
    try {
      const { exportToBlob } = await import("@excalidraw/excalidraw");
      const blob = await exportToBlob({
        elements: latest.current.elements ?? [],
        appState: {
          ...(latest.current.appState ?? {}),
          exportBackground: true,
          viewBackgroundColor: "#ffffff",
        },
        files: latest.current.files ?? {},
        mimeType: "image/png",
      } as never);
      const form = new FormData();
      form.append(
        "file",
        new File([blob], "whiteboard-cover.png", { type: "image/png" }),
      );
      const upload = await fetch("/api/upload", { method: "POST", body: form });
      const data = (await upload.json()) as { url?: string };
      if (!upload.ok || !data.url) return;
      await fetch(`/api/pages/${match[1]}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ cover: data.url, coverY: 50 }),
      });
      window.location.reload();
    } catch {
      /* ignore cover errors */
    } finally {
      setExporting(false);
    }
  }

  async function copyPng() {
    setExporting(true);
    try {
      const { exportToBlob } = await import("@excalidraw/excalidraw");
      const blob = await exportToBlob({
        elements: latest.current.elements ?? [],
        appState: {
          ...(latest.current.appState ?? {}),
          exportBackground: true,
          viewBackgroundColor: "#ffffff",
        },
        files: latest.current.files ?? {},
        mimeType: "image/png",
      } as never);
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": blob }),
      ]);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard may be unavailable */
    } finally {
      setExporting(false);
    }
  }

  async function fitContent() {
    const elements = latest.current.elements ?? [];
    if (elements.length === 0) return;
    try {
      const { getCommonBounds } = await import("@excalidraw/excalidraw");
      const [x1, y1, x2, y2] = getCommonBounds(elements as never);
      const maxWidth =
        wrapRef.current?.parentElement?.clientWidth ?? sizeRef.current.width;
      const width = Math.min(
        maxWidth || 900,
        Math.max(280, Math.round(x2 - x1 + 80)),
      );
      const height = Math.min(900, Math.max(160, Math.round(y2 - y1 + 80)));
      setSize({ width, height });
      editor.updateBlock(block, { props: { width, height } });
    } catch {
      /* ignore bounds errors */
    }
  }

  async function exportSvg() {
    setExporting(true);
    try {
      const { exportToSvg } = await import("@excalidraw/excalidraw");
      const svg = await exportToSvg({
        elements: latest.current.elements ?? [],
        appState: {
          ...(latest.current.appState ?? {}),
          exportBackground: true,
          viewBackgroundColor: "#ffffff",
        },
        files: latest.current.files ?? {},
      } as never);
      const blob = new Blob([svg.outerHTML], { type: "image/svg+xml" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `whiteboard-${new Date().toISOString().slice(0, 10)}.svg`;
      anchor.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  }

  const element = (
    <div
      ref={wrapRef}
      style={
        maximized
          ? { top: 0, background: "var(--lm-bg)" }
          : { width: size.width ? `${size.width}px` : "100%" }
      }
      className={
        maximized
          ? "lm-whiteboard fixed inset-0 z-[1000] flex flex-col overflow-hidden bg-bg p-3"
          : "lm-whiteboard relative my-2 max-w-full overflow-hidden rounded-[var(--lm-radius-card)] border border-line bg-bg"
      }
    >
      <div className="relative z-10 flex items-center justify-between gap-3 border-b border-line bg-bg px-3 py-1.5 text-[10.5px] uppercase tracking-[0.12em] text-faint">
        <span>画板</span>
        <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1 normal-case tracking-normal">
          <span className="text-[10px] text-faint">
            {readOnly
              ? "只读预览"
              : maximized
                ? "Esc 退出全屏"
                : "拖动右下角调整大小"}
          </span>
          {!readOnly && (
            <>
              <select
                value={template}
                onChange={(event) => {
                  const value = event.target.value as BoardTemplate | "";
                  setTemplate("");
                  if (value) void insertTemplate(value);
                }}
                className="lm-field h-6 rounded-[var(--lm-radius-control)] px-1.5 text-[10.5px] normal-case tracking-normal text-muted"
                title="插入模板"
              >
                <option value="">模板</option>
                <option value="flow">流程图</option>
                <option value="mind">思维导图</option>
                <option value="timeline">时间线</option>
              </select>
              <button
                type="button"
                onClick={() => void setAsCover()}
                className="lm-btn-ghost h-6 gap-1 px-2 text-[10.5px]"
                title="把画板设为页面封面"
              >
                设为封面
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => void fitContent()}
            className="lm-btn-ghost h-6 gap-1 px-2 text-[10.5px]"
          >
            适应内容
          </button>
          <button
            type="button"
            onClick={toggleMaximize}
            className="lm-btn-ghost h-6 gap-1 px-2 text-[10.5px]"
          >
            <Fullscreen size={12} />
            {maximized ? "还原" : "最大化"}
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void copyPng()}
            className="lm-btn-ghost h-6 gap-1 px-2 text-[10.5px]"
            title={copied ? "已复制" : "复制图片"}
            aria-label="复制图片"
          >
            <Copy size={12} />
            {copied ? "已复制" : "复制图片"}
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void exportPng()}
            className="lm-btn-ghost h-6 gap-1 px-2 text-[10.5px]"
          >
            <Download size={12} />
            {exporting ? "导出中…" : "导出 PNG"}
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void exportSvg()}
            className="lm-btn-ghost h-6 gap-1 px-2 text-[10.5px]"
          >
            导出 SVG
          </button>
        </div>
      </div>
      <div
        style={{ height: maximized ? "calc(100dvh - 48px)" : size.height }}
        className="relative w-full [&_.excalidraw]:h-full"
      >
        {visible ? <Excalidraw
          initialData={{
            elements: initialScene.current.elements ?? [],
            appState: {
              ...(initialScene.current.appState ?? {}),
              collaborators: new Map(),
            },
            files: initialScene.current.files ?? {},
            scrollToContent: false,
          }}
          viewModeEnabled={readOnly}
          theme={dark ? "dark" : "light"}
          langCode="zh-CN"
          excalidrawAPI={(api: any) => {
            apiRef.current = api;
          }}
          onChange={(elements: any, appState: any, files: any) => {
            if (readOnly) return;
            const next = {
              elements,
              appState: appState as Record<string, unknown>,
              files: files as Record<string, unknown>,
            };
            const signature = sceneSignature(next);
            void ensureUploads(next.files);
            if (signature === lastContent.current) {
              latest.current = next;
              return;
            }
            lastContent.current = signature;
            persist(next);
          }}
          UIOptions={{
            canvasActions: {
              export: false,
              loadScene: false,
              saveToActiveFile: false,
            },
          }}
        /> : <BoardSkeleton />}
      </div>
      {editor.isEditable !== false && !maximized && (
        <div
          role="separator"
          aria-label="调整画板大小"
          onPointerDown={startResize}
          className="absolute bottom-0 right-0 z-10 h-4 w-4 cursor-nwse-resize touch-none text-faint/70 hover:text-accent"
          title="拖动调整大小"
        >
          <svg viewBox="0 0 16 16" className="h-4 w-4">
            <path
              d="M14 2 2 14M14 7 7 14"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
              fill="none"
            />
          </svg>
        </div>
      )}
    </div>
  );
  return maximized && typeof document !== "undefined"
    ? createPortal(element, document.body)
    : element;
}

export const Whiteboard = createReactBlockSpec(
  {
    type: "whiteboard",
    propSchema: {
      scene: { default: "" },
      height: { default: 420 },
      width: { default: 0 },
    },
    content: "none",
  },
  {
    render: ({ block, editor }) => (
      <WhiteboardView block={block} editor={editor} />
    ),
  },
);