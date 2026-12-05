"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

const Excalidraw: any = dynamic(
  () => import("@excalidraw/excalidraw").then((mod) => mod.Excalidraw),
  { ssr: false, loading: () => <PreviewSkeleton /> },
);

type Scene = {
  elements?: unknown[];
  appState?: Record<string, unknown>;
  files?: Record<string, unknown>;
  assets?: Record<string, string>;
};

function PreviewSkeleton() {
  return (
    <div className="flex h-full items-center justify-center text-[11.5px] text-faint">
      正在加载画板预览…
    </div>
  );
}

function parseScene(value: string): Scene {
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

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function WhiteboardPreview({
  scene,
  height = 240,
}: {
  scene: string;
  height?: number;
}) {
  const [initial, setInitial] = useState<Scene | null>(null);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const parsed = parseScene(scene);
    const assets = parsed.assets ?? {};
    if (Object.keys(assets).length === 0) {
      setInitial(parsed);
      return;
    }
    void (async () => {
      const files = { ...(parsed.files ?? {}) };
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
            /* preview still shows the rest of the scene */
          }
        }),
      );
      if (!cancelled) setInitial({ ...parsed, files });
    })();
    return () => {
      cancelled = true;
    };
  }, [scene]);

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

  return (
    <div
      style={{ height }}
      className="lm-whiteboard relative overflow-hidden rounded-[var(--lm-radius-control)] border border-line bg-bg"
    >
      {initial ? (
        <Excalidraw
          initialData={{
            elements: initial.elements ?? [],
            appState: {
              ...(initial.appState ?? {}),
              collaborators: new Map(),
            },
            files: initial.files ?? {},
            scrollToContent: true,
          }}
          viewModeEnabled
          theme={dark ? "dark" : "light"}
          langCode="zh-CN"
          UIOptions={{
            canvasActions: {
              export: false,
              loadScene: false,
              saveToActiveFile: false,
            },
          }}
        />
      ) : (
        <PreviewSkeleton />
      )}
    </div>
  );
}
