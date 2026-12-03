"use client";

import { useEffect, useRef } from "react";
import {
  currentCommentMarks,
  SHARE_COMMENT_MARKS_EVENT,
  type CommentMark,
} from "@/components/share/comment-anchor";

export const COMMENT_FOCUS_HIGHLIGHT = "lumen-comment-focus";
export const COMMENT_MARKS_HIGHLIGHT = "lumen-comment-marks";

export function highlightRegistry(): Map<string, unknown> | undefined {
  return (globalThis.CSS as unknown as { highlights?: Map<string, unknown> })
    ?.highlights;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Locate the quoted text inside a block, tolerating collapsed whitespace. */
export function findTextRange(
  root: HTMLElement,
  needle: string,
): Range | null {
  const target = needle.replace(/\s+/g, " ").trim();
  if (!target) return null;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  let node: Node | null;
  while ((node = walker.nextNode())) {
    if (node.nodeValue) nodes.push(node as Text);
  }
  if (nodes.length === 0) return null;
  const text = nodes.map((item) => item.nodeValue ?? "").join("");
  const pattern = new RegExp(
    target
      .split(" ")
      .map(escapeRegExp)
      .filter(Boolean)
      .join("\\s+"),
  );
  const match = pattern.exec(text);
  if (!match) return null;
  const start = match.index;
  const end = start + match[0].length;
  let offset = 0;
  let startNode: Text | null = null;
  let endNode: Text | null = null;
  let startOffset = 0;
  let endOffset = 0;
  for (const textNode of nodes) {
    const length = textNode.nodeValue?.length ?? 0;
    if (!startNode && start <= offset + length) {
      startNode = textNode;
      startOffset = start - offset;
    }
    if (end <= offset + length) {
      endNode = textNode;
      endOffset = end - offset;
      break;
    }
    offset += length;
  }
  if (!startNode || !endNode) return null;
  const range = document.createRange();
  range.setStart(startNode, startOffset);
  range.setEnd(endNode, endOffset);
  return range;
}

function caretRangeAtPoint(x: number, y: number): Range | null {
  const doc = document as Document & {
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
    caretPositionFromPoint?: (
      x: number,
      y: number,
    ) => { offsetNode: Node; offset: number } | null;
  };
  if (typeof doc.caretRangeFromPoint === "function") {
    return doc.caretRangeFromPoint(x, y);
  }
  const position = doc.caretPositionFromPoint?.(x, y);
  if (!position) return null;
  const range = document.createRange();
  range.setStart(position.offsetNode, position.offset);
  range.collapse(true);
  return range;
}

/**
 * Paints anchored comments as inline marks inside a BlockNote surface and
 * hit-tests clicks on marked text. The comment list broadcasts
 * `lumen:share-comment-marks`; the latest set is cached so a view mounting
 * after the broadcast still applies it.
 */
export function useInlineCommentMarks(
  wrapRef: React.RefObject<HTMLElement | null>,
  onSelect: (id: string) => void,
  options?: { cursorPointer?: boolean },
) {
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const cursorPointer = options?.cursorPointer ?? true;

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    let attempts = 0;
    let cursorFrame = 0;
    let markRanges: { id: string; range: Range }[] = [];

    const applyMarks = (marks: CommentMark[]) => {
      const ranges: { id: string; range: Range }[] = [];
      for (const mark of marks) {
        if (!mark.text.trim()) continue;
        const block = mark.blockId
          ? (wrap.querySelector(
              `[data-id="${CSS.escape(mark.blockId)}"]`,
            ) as HTMLElement | null)
          : null;
        const range = findTextRange(block ?? wrap, mark.text);
        if (range) ranges.push({ id: mark.id, range });
      }
      markRanges = ranges;
      const HighlightCtor = (
        globalThis as { Highlight?: new (...ranges: Range[]) => unknown }
      ).Highlight;
      const registry = highlightRegistry();
      if (!registry || !HighlightCtor) return;
      if (ranges.length > 0) {
        registry.set(
          COMMENT_MARKS_HIGHLIGHT,
          new HighlightCtor(...ranges.map((item) => item.range)),
        );
      } else {
        registry.delete(COMMENT_MARKS_HIGHLIGHT);
      }
    };

    const applyWhenReady = (marks: CommentMark[]) => {
      attempts = 0;
      const tryApply = () => {
        const pending = marks.some(
          (mark) =>
            mark.blockId &&
            !wrap.querySelector(`[data-id="${CSS.escape(mark.blockId)}"]`),
        );
        // Read-only embeds hydrate a tick after mount; wait for the blocks.
        if (pending && attempts < 20) {
          attempts += 1;
          window.setTimeout(tryApply, 120);
          return;
        }
        applyMarks(marks);
      };
      tryApply();
    };

    const onMarks = (event: Event) => {
      applyWhenReady((event as CustomEvent<CommentMark[]>).detail ?? []);
    };

    const hitTest = (x: number, y: number) => {
      const caret = caretRangeAtPoint(x, y);
      if (!caret) return null;
      return markRanges.find(({ range }) => {
        try {
          return range.isPointInRange(caret.startContainer, caret.startOffset);
        } catch {
          return false;
        }
      });
    };

    const onClick = (event: MouseEvent) => {
      const active = window.getSelection();
      if (active && !active.isCollapsed) return;
      const hit = hitTest(event.clientX, event.clientY);
      if (hit) onSelectRef.current(hit.id);
    };

    const onMove = (event: MouseEvent) => {
      if (!cursorPointer || cursorFrame) return;
      const { clientX, clientY } = event;
      cursorFrame = window.requestAnimationFrame(() => {
        cursorFrame = 0;
        wrap.style.cursor = hitTest(clientX, clientY) ? "pointer" : "";
      });
    };

    window.addEventListener(SHARE_COMMENT_MARKS_EVENT, onMarks);
    wrap.addEventListener("click", onClick);
    if (cursorPointer) wrap.addEventListener("mousemove", onMove);

    applyWhenReady(currentCommentMarks());

    return () => {
      window.cancelAnimationFrame(cursorFrame);
      wrap.style.cursor = "";
      window.removeEventListener(SHARE_COMMENT_MARKS_EVENT, onMarks);
      wrap.removeEventListener("click", onClick);
      wrap.removeEventListener("mousemove", onMove);
      markRanges = [];
      highlightRegistry()?.delete(COMMENT_MARKS_HIGHLIGHT);
    };
  }, [wrapRef, cursorPointer]);
}
