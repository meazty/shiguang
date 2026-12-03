"use client";

import { useEffect, useState } from "react";
import type { BlockNoteEditor } from "@blocknote/core";
import { Download } from "@/components/ui/icons";
import {
  cachedFilePermission,
  collectFileBlocks,
  fetchFilePermissions,
  onFilePermissionChange,
} from "@/lib/file-download-client";

type Action = { id: string; url: string; top: number; right: number };

/**
 * 在允许下载的文件块末尾渲染「下载」按钮。BlockNote 会重建块节点，
 * DOM 属性标记会被替换掉，因此按钮以覆盖层按布局计算位置。
 * 禁止下载的文件不渲染任何按钮。
 */
export function FileDownloadActions({
  editor,
  containerRef,
}: {
  editor: BlockNoteEditor<any, any, any>;
  containerRef: React.RefObject<HTMLDivElement | null>;
}) {
  const [actions, setActions] = useState<Action[]>([]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const requested = new Set<string>();

    const update = () => {
      if (cancelled) return;
      const blocks = collectFileBlocks(editor as never);
      const base = container.getBoundingClientRect();
      const next: Action[] = [];
      for (const block of blocks) {
        if (cachedFilePermission(block.url) !== true) continue;
        const target =
          container.querySelector<HTMLElement>(
            `[data-id="${CSS.escape(block.id)}"] [data-content-type="file"]`,
          ) ??
          container.querySelector<HTMLElement>(
            `[data-id="${CSS.escape(block.id)}"]`,
          );
        if (!target) continue;
        const rect = target.getBoundingClientRect();
        if (rect.width === 0) continue;
        next.push({
          id: block.id,
          url: block.url,
          top: rect.top - base.top + Math.max(2, (rect.height - 22) / 2),
          right: Math.max(8, base.right - rect.right + 10),
        });
      }
      setActions((prev) =>
        prev.length === next.length &&
        prev.every(
          (item, index) =>
            item.id === next[index].id &&
            item.url === next[index].url &&
            Math.abs(item.top - next[index].top) < 1 &&
            Math.abs(item.right - next[index].right) < 1,
        )
          ? prev
          : next,
      );
      const missing = [
        ...new Set(
          blocks
            .filter((block) => cachedFilePermission(block.url) === undefined)
            .map((block) => block.url)
            .filter((url) => !requested.has(url)),
        ),
      ];
      if (missing.length > 0) {
        for (const url of missing) requested.add(url);
        void fetchFilePermissions(missing);
      }
    };

    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(update, 120);
    };

    update();
    const off = editor.onChange(schedule);
    const unsubscribe = onFilePermissionChange(schedule);
    const observer = new MutationObserver(schedule);
    observer.observe(container, { childList: true, subtree: true });
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      observer.disconnect();
      off();
      unsubscribe();
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
    };
  }, [editor, containerRef]);

  if (actions.length === 0) return null;

  return (
    <>
      {actions.map((action) => (
        <a
          key={action.id}
          className="lm-file-download"
          style={{ top: action.top, right: action.right }}
          href={action.url}
          download
          onClick={(event) => event.stopPropagation()}
        >
          <Download size={12} />
          下载
        </a>
      ))}
    </>
  );
}
