"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { PresenceCursor, PresenceViewer } from "@/lib/presence";

const COLORS = ["#e5484d", "#3e63dd", "#12a594", "#f76b15", "#8e4ec6", "#ab6400"];

function colorFor(accountId: string): string {
  let hash = 0;
  for (let index = 0; index < accountId.length; index += 1) {
    hash = (hash * 31 + accountId.charCodeAt(index)) >>> 0;
  }
  return COLORS[hash % COLORS.length];
}

type Rect = { left: number; top: number; height: number; width: number };
type Position = { caret: Rect; selection: Rect | null };

function locate(block: Element, offset: number): { node: Node; offset: number } {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  let remaining = Math.max(0, offset);
  let last: Text | null = null;
  let node = walker.nextNode() as Text | null;
  while (node) {
    last = node;
    if (remaining <= node.data.length) return { node, offset: remaining };
    remaining -= node.data.length;
    node = walker.nextNode() as Text | null;
  }
  if (last) return { node: last, offset: last.data.length };
  return { node: block, offset: 0 };
}

function measure(blockId: string, cursor: PresenceCursor): Position | null {
  const block = document.querySelector(`[data-id="${CSS.escape(blockId)}"]`);
  if (!block) return null;
  try {
    const start = locate(block, cursor.offset);
    const caretRange = document.createRange();
    caretRange.setStart(start.node, start.offset);
    caretRange.collapse(true);
    const rect = caretRange.getClientRects()[0] ?? block.getBoundingClientRect();
    const caret: Rect = {
      left: rect.left,
      top: rect.top,
      height: Math.max(rect.height, 16),
      width: 0,
    };
    let selection: Rect | null = null;
    if (cursor.end !== undefined && cursor.end > cursor.offset) {
      const end = locate(block, cursor.end);
      const selectionRange = document.createRange();
      selectionRange.setStart(start.node, start.offset);
      selectionRange.setEnd(end.node, end.offset);
      const box = selectionRange.getClientRects()[0];
      if (box) {
        selection = {
          left: box.left,
          top: box.top,
          height: box.height,
          width: box.width,
        };
      }
    }
    return { caret, selection };
  } catch {
    return null;
  }
}

export function RemoteCursors({ viewers }: { viewers: PresenceViewer[] }) {
  const [mounted, setMounted] = useState(false);
  const [positions, setPositions] = useState<Record<string, Position>>({});

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const tracked = viewers.filter((viewer) => viewer.cursor);
    if (tracked.length === 0) {
      setPositions({});
      return;
    }
    const update = () => {
      const next: Record<string, Position> = {};
      for (const viewer of tracked) {
        const position = measure(viewer.cursor!.blockId, viewer.cursor!);
        if (position) next[viewer.accountId] = position;
      }
      setPositions(next);
    };
    update();
    const timer = setInterval(update, 1000);
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      clearInterval(timer);
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [mounted, viewers]);

  if (!mounted || viewers.length === 0) return null;

  return createPortal(
    <>
      {viewers.map((viewer) => {
        const position = positions[viewer.accountId];
        if (!position) return null;
        const color = colorFor(viewer.accountId);
        return (
          <div
            key={viewer.accountId}
            aria-hidden
            className="pointer-events-none"
            data-remote-cursor={viewer.accountId}
          >
            {position.selection && (
              <span
                style={{
                  position: "fixed",
                  left: position.selection.left,
                  top: position.selection.top,
                  width: position.selection.width,
                  height: position.selection.height,
                  backgroundColor: color,
                  opacity: 0.16,
                  zIndex: 39,
                }}
              />
            )}
            <span
              style={{
                position: "fixed",
                left: position.caret.left,
                top: position.caret.top,
                width: 2,
                height: position.caret.height,
                backgroundColor: color,
                zIndex: 40,
              }}
            />
            <span
              data-remote-cursor-label
              style={{
                position: "fixed",
                left: position.caret.left,
                top: Math.max(position.caret.top - 16, 0),
                backgroundColor: color,
                color: "#fff",
                fontSize: 10,
                lineHeight: "16px",
                padding: "0 4px",
                borderRadius: 4,
                whiteSpace: "nowrap",
                zIndex: 41,
              }}
            >
              {viewer.name || viewer.username}
            </span>
          </div>
        );
      })}
    </>,
    document.body,
  );
}
