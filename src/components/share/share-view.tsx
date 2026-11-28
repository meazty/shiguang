"use client";

import { useEffect, useRef, useState } from "react";
import type { PartialBlock } from "@blocknote/core";
import { BlockNoteViewRaw as BlockNoteView } from "@blocknote/react";
import { useCreateBlockNote } from "@blocknote/react";
import { schema } from "@/components/editor/schema";
import { codeHighlightExtension } from "@/components/editor/code-highlight";
import {
  collectReadonlyEmbeds,
  hydrateReadonlyEmbeds,
  normalizeReadonlyEmbeds,
} from "@/components/editor/readonly-embeds";
import { CodeBlockTools } from "@/components/editor/code-tools";
import { ConfirmProvider } from "@/components/ui/confirm";
import { coverStyle, isImageCover } from "@/components/page/pickers";
import { loadSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";

const WIDTH_CLASS = {
  narrow: "max-w-[800px]",
  standard: "max-w-[920px]",
  wide: "max-w-[1080px]",
} as const;

export function ShareView({
  title,
  icon,
  cover,
  coverY,
  doc,
  updatedAt,
}: {
  title: string;
  icon: string | null;
  cover: string | null;
  coverY: number;
  doc: string | null;
  updatedAt: string;
}) {
  const [dark, setDark] = useState(false);
  const [width, setWidth] = useState<keyof typeof WIDTH_CLASS>("standard");
  const editorWrapRef = useRef<HTMLDivElement>(null);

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
    setWidth(loadSettings().pageWidth);
    const sync = () => setWidth(loadSettings().pageWidth);
    window.addEventListener("lumen:settings", sync);
    return () => window.removeEventListener("lumen:settings", sync);
  }, []);

  const editor = useCreateBlockNote({
    extensions: [codeHighlightExtension],
    schema,
    initialContent: (() => {
      if (!doc) return undefined;
      try {
        const parsed = JSON.parse(doc) as unknown;
        if (Array.isArray(parsed) && parsed.length > 0) {
          return normalizeReadonlyEmbeds(parsed);
        }
      } catch {
        /* ignore */
      }
      return undefined;
    })(),
  });

  useEffect(() => {
    collectReadonlyEmbeds(doc);
    editor.isEditable = false;
    return hydrateReadonlyEmbeds(editor as never);
  }, [doc, editor]);

  return (
    <ConfirmProvider>
      <div className="min-h-dvh bg-canvas">
      {cover && (
        <div
          className="h-[180px] w-full md:h-[240px]"
          style={{
            ...coverStyle(cover),
            backgroundPosition: isImageCover(cover)
              ? `50% ${coverY}%`
              : undefined,
          }}
        />
      )}

      <div
        className={cn(
          "mx-auto w-full px-6 pb-16 md:px-10",
          WIDTH_CLASS[width],
          cover ? "pt-0" : "pt-10",
        )}
      >
        <p className="mb-5 pt-6 text-[11px] uppercase tracking-[0.16em] text-faint">
          拾光 · 只读分享
        </p>

        {icon && (
          <div className="mb-2 flex h-16 w-16 items-center justify-center rounded-lg text-[44px] leading-none">
            {icon}
          </div>
        )}

        <h1 className="text-[34px] font-semibold leading-tight tracking-[-0.02em]">
          {title.trim() || "未命名"}
        </h1>

        <div ref={editorWrapRef} className="lumen-editor relative mt-4">
          <BlockNoteView
            editor={editor}
            editable={false}
            theme={dark ? "dark" : "light"}
            formattingToolbar={false}
            linkToolbar={false}
            slashMenu={false}
            sideMenu={false}
            filePanel={false}
            tableHandles={false}
            emojiPicker={false}
            comments={false}
            attributionTooltip={false}
          />
          <CodeBlockTools containerRef={editorWrapRef} readOnly />
        </div>

        <p className="mt-14 border-t border-line pt-5 text-[11.5px] text-faint">
          最后更新于{" "}
          {new Date(updatedAt).toLocaleString("zh-CN", {
            dateStyle: "medium",
            timeStyle: "short",
          })}
        </p>
      </div>
      </div>
    </ConfirmProvider>
  );
}
