"use client";

import { useEffect, useRef, useState } from "react";
import type { BlockNoteEditor } from "@blocknote/core";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  TextAa,
} from "@/components/ui/icons";
import { cn } from "@/lib/utils";

type ActiveImage = {
  id: string;
  top: number;
  left: number;
  width: number;
  previewWidth?: number;
  caption: string;
  alignment: "left" | "center" | "right" | "justify";
};

export function ImageTools({
  editor,
  containerRef,
  onEdit,
}: {
  editor: BlockNoteEditor<any, any, any>;
  containerRef: React.RefObject<HTMLDivElement | null>;
  onEdit: () => void;
}) {
  const [active, setActive] = useState<ActiveImage | null>(null);
  const [captionOpen, setCaptionOpen] = useState(false);
  const [caption, setCaption] = useState("");
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRef = useRef<ActiveImage | null>(null);
  activeRef.current = active;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const onMove = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest(".lm-image-tools")) return;
      const image = target?.closest<HTMLElement>('[data-content-type="image"]');
      if (!image) {
        if (hideTimer.current) clearTimeout(hideTimer.current);
        hideTimer.current = setTimeout(() => {
          setActive(null);
          setCaptionOpen(false);
        }, 180);
        return;
      }
      if (hideTimer.current) clearTimeout(hideTimer.current);
      const block = image.closest<HTMLElement>(".bn-block");
      const id = block?.dataset.id;
      if (!id) return;
      const editorBlock = editor.getBlock(id);
      const props = (editorBlock?.props ?? {}) as {
        previewWidth?: number;
        caption?: string;
        textAlignment?: "left" | "center" | "right" | "justify";
      };
      const base = container.getBoundingClientRect();
      const rect = image.getBoundingClientRect();
      setActive((current) => {
        if (
          current &&
          current.id === id &&
          captionOpen &&
          current.caption !== (props.caption ?? "")
        ) {
          return { ...current, top: rect.top - base.top, left: rect.left - base.left };
        }
        return {
          id,
          top: Math.max(4, rect.top - base.top - 34),
          left: Math.max(4, rect.left - base.left + 8),
          width: rect.width,
          previewWidth: props.previewWidth,
          caption: props.caption ?? "",
          alignment: props.textAlignment ?? "left",
        };
      });
      setCaption(props.caption ?? "");
    };

    container.addEventListener("pointermove", onMove);
    return () => {
      container.removeEventListener("pointermove", onMove);
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [containerRef, editor, captionOpen]);

  function patch(patch: Record<string, unknown>) {
    const current = activeRef.current;
    if (!current) return;
    editor.updateBlock(current.id, { props: patch } as never);
    setActive((value) => (value ? { ...value, ...patch } : value));
    onEdit();
  }

  function applyWidth(fraction: number | null) {
    const current = activeRef.current;
    if (!current) return;
    const editorWidth =
      containerRef.current?.querySelector(".bn-editor")?.clientWidth ?? 800;
    const width =
      fraction === null ? undefined : Math.max(120, Math.round(editorWidth * fraction));
    patch({ previewWidth: width });
  }

  if (!active) return null;

  return (
    <div
      className="lm-image-tools"
      style={{ top: active.top, left: active.left }}
      onPointerEnter={() => {
        if (hideTimer.current) clearTimeout(hideTimer.current);
      }}
      onPointerLeave={() => {
        hideTimer.current = setTimeout(() => setActive(null), 160);
      }}
    >
      <div className="lm-image-tools-row">
        {[
          { key: "left", icon: <AlignLeft size={15} />, label: "左对齐" },
          { key: "center", icon: <AlignCenter size={15} />, label: "居中" },
          { key: "right", icon: <AlignRight size={15} />, label: "右对齐" },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            title={item.label}
            onClick={() => patch({ textAlignment: item.key })}
            className={cn(
              "lm-image-tool",
              active.alignment === item.key && "is-active",
            )}
          >
            {item.icon}
          </button>
        ))}
        <span className="lm-image-tool-sep" />
        {[0.25, 0.5, 0.75].map((fraction) => (
          <button
            key={fraction}
            type="button"
            title={`${fraction * 100}% 宽度`}
            onClick={() => applyWidth(fraction)}
            className="lm-image-tool lm-image-width"
          >
            {fraction * 100}
          </button>
        ))}
        <button
          type="button"
          title="全宽"
          onClick={() => applyWidth(null)}
          className="lm-image-tool lm-image-width"
        >
          全
        </button>
        <span className="lm-image-tool-sep" />
        <button
          type="button"
          title="图注"
          onClick={() => {
            setCaption(active.caption);
            setCaptionOpen((value) => !value);
          }}
          className={cn("lm-image-tool", captionOpen && "is-active")}
        >
          <TextAa size={15} />
        </button>
      </div>

      {captionOpen && (
        <div className="lm-image-caption">
          <input
            autoFocus
            value={caption}
            onChange={(event) => setCaption(event.target.value)}
            onBlur={() => {
              patch({ caption });
              setCaptionOpen(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                patch({ caption });
                setCaptionOpen(false);
              }
              if (event.key === "Escape") setCaptionOpen(false);
            }}
            placeholder="写一句图注，回车保存"
            className="lm-field h-8 w-full px-2 text-[12px] outline-none placeholder:text-faint"
          />
        </div>
      )}
    </div>
  );
}
