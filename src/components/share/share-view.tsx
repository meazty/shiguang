"use client";

import { useEffect, useState } from "react";
import {
  BlockNoteSchema,
  defaultBlockSpecs,
  defaultInlineContentSpecs,
  type PartialBlock,
} from "@blocknote/core";
import { BlockNoteViewRaw as BlockNoteView } from "@blocknote/react";
import { useCreateBlockNote } from "@blocknote/react";
import { PageLink } from "@/components/editor/page-link";
import { Callout } from "@/components/editor/callout";
import { Toggle } from "@/components/editor/toggle";
import { Column, Columns } from "@/components/editor/columns";

const schema = BlockNoteSchema.create({
  blockSpecs: { ...defaultBlockSpecs, callout: Callout(), toggle: Toggle(), columns: Columns(), column: Column() },
  inlineContentSpecs: {
    ...defaultInlineContentSpecs,
    pageLink: PageLink,
  },
});

export function ShareView({
  title,
  doc,
  updatedAt,
}: {
  title: string;
  doc: string | null;
  updatedAt: string;
}) {
  const [dark, setDark] = useState(false);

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

  const editor = useCreateBlockNote({
    schema,
    initialContent: (() => {
      if (!doc) return undefined;
      try {
        const parsed = JSON.parse(doc) as unknown;
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed as PartialBlock[];
        }
      } catch {
        /* ignore */
      }
      return undefined;
    })(),
  });

  return (
    <div className="min-h-dvh bg-canvas">
      <div className="mx-auto w-full max-w-[760px] px-6 py-14 md:px-10">
        <p className="mb-6 text-[11px] uppercase tracking-[0.16em] text-faint">
          拾光 · 只读分享
        </p>
        <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.02em]">
          {title.trim() || "未命名"}
        </h1>
        <div className="lumen-editor mt-4">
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
  );
}
