"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Copy,
  DotsSixVertical,
  Lightbulb,
  Plus,
  Quotes,
  CheckSquare,
  ChevronRight,
  Code2,
  Heading3,
  Heading4,
  ListBullet,
  ListNumbers,
  TextHOne,
  TextHTwo,
  TextT,
  Trash,
} from "@/components/ui/icons";
import type { BlockNoteEditor } from "@blocknote/core";
import { cn } from "@/lib/utils";

type Position = { id: string; top: number; left: number };
type Target = { id: string; placement: "before" | "after" };

const CONVERT = [
  { type: "paragraph", label: "正文", icon: <TextT size={18} /> },
  { type: "heading", label: "标题 1", level: 1, icon: <TextHOne size={18} /> },
  { type: "heading", label: "标题 2", level: 2, icon: <TextHTwo size={18} /> },
  { type: "heading", label: "标题 3", level: 3, icon: <Heading3 size={18} /> },
  { type: "heading", label: "标题 4", level: 4, icon: <Heading4 size={18} /> },
  { type: "checkListItem", label: "待办", icon: <CheckSquare size={18} /> },
  { type: "bulletListItem", label: "项目符号", icon: <ListBullet size={18} /> },
  { type: "numberedListItem", label: "有序列表", icon: <ListNumbers size={18} /> },
  { type: "toggleListItem", label: "折叠列表", icon: <ChevronRight size={18} /> },
  { type: "quote", label: "引用", icon: <Quotes size={18} /> },
  { type: "codeBlock", label: "代码", icon: <Code2 size={18} /> },
  { type: "callout", label: "标注", icon: <Lightbulb size={18} /> },
];

export function BlockHandle({
  editor,
  containerRef,
  onEdit,
}: {
  editor: BlockNoteEditor<any, any, any>;
  containerRef: React.RefObject<HTMLDivElement | null>;
  onEdit: () => void;
}) {
  const [position, setPosition] = useState<Position | null>(null);
  const [mobile, setMobile] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [convertOpen, setConvertOpen] = useState(false);
  const [dropLine, setDropLine] = useState<{ top: number } | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const menuRef = useRef(false);
  const lastTarget = useRef<HTMLElement | null>(null);
  const dragRef = useRef<{
    id: string;
    moved: boolean;
    target: Target | null;
  } | null>(null);

  menuRef.current = menuOpen;

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const sync = () => setMobile(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  const locate = useCallback(
    (target: EventTarget | null) => {
      const container = containerRef.current;
      if (!container || !(target instanceof HTMLElement)) return null;
      const outer = target.closest(".bn-block-outer") as HTMLElement | null;
      if (!outer || !container.contains(outer)) return null;
      const id = outer.getAttribute("data-id");
      if (!id) return null;
      const base = container.getBoundingClientRect();
      const outerRect = outer.getBoundingClientRect();
      // Centre the handle on the first line of text, not on the whole block —
      // multi-line paragraphs and headings otherwise leave the dots hanging.
      const probe =
        outer.querySelector<HTMLElement>(".bn-inline-content") ??
        outer.querySelector<HTMLElement>(".bn-block-content") ??
        outer;
      const probeRect = probe.getBoundingClientRect();
      const lineHeight = parseFloat(getComputedStyle(probe).lineHeight) || 24;
      const centerY = probeRect.top + Math.min(lineHeight, probeRect.height) / 2;
      return {
        id,
        top: centerY - base.top - 11,
        left: outerRect.left - base.left - (mobile ? 28 : 44),
      };
    },
    [containerRef, mobile],
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const onMove = (event: MouseEvent) => {
      if (menuRef.current || dragRef.current) return;
      if (event.target instanceof HTMLElement) lastTarget.current = event.target;
      const next = locate(event.target);
      if (!next) return;
      setPosition((prev) =>
        prev && prev.id === next.id && Math.abs(prev.top - next.top) < 1
          ? prev
          : next,
      );
    };

    const onLeave = () => {
      if (mobile || menuRef.current || dragRef.current) return;
      if (hideTimer.current) clearTimeout(hideTimer.current);
      hideTimer.current = setTimeout(() => {
        if (!menuRef.current && !dragRef.current) setPosition(null);
      }, 180);
    };

    // Typing or pressing Enter moves the block without a pointer event; without
    // this the handle stays anchored to the block it was last hovered over.
    let pending = 0;
    const unsubscribe = editor.onChange(() => {
      if (menuRef.current || dragRef.current) return;
      if (pending) return;
      pending = requestAnimationFrame(() => {
        pending = 0;
        const next = locate(lastTarget.current);
        if (next) setPosition(next);
      });
    });
    container.addEventListener("mousemove", onMove);
    container.addEventListener("mouseleave", onLeave);
    return () => {
      unsubscribe();
      if (pending) cancelAnimationFrame(pending);
      container.removeEventListener("mousemove", onMove);
      container.removeEventListener("mouseleave", onLeave);
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [containerRef, locate, mobile]);

  useEffect(() => {
    if (!mobile) return;
    const container = containerRef.current;
    if (!container) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest(".lm-handle, .lm-block-menu")
      ) {
        return;
      }
      const next = locate(target);
      if (next) {
        lastTarget.current = target as HTMLElement;
        setPosition(next);
      } else {
        setPosition(null);
      }
    };
    container.addEventListener("pointerdown", onPointerDown);
    return () => container.removeEventListener("pointerdown", onPointerDown);
  }, [containerRef, locate, mobile]);

  if (!position) return null;
  const blockId = position.id;

  function closeMenu() {
    setMenuOpen(false);
    setConvertOpen(false);
  }

  function move(sourceId: string, targetId: string, placement: "before" | "after") {
    const source = editor.getBlock(sourceId);
    if (!source) return;
    const { id: _id, ...rest } = source;
    void _id;
    editor.removeBlocks([sourceId]);
    editor.insertBlocks([rest], targetId, placement);
    onEdit();
  }

  function beginDrag(event: React.PointerEvent) {
    event.preventDefault();
    const startX = event.clientX;
    const startY = event.clientY;
    const state: { id: string; moved: boolean; target: Target | null } = {
      id: blockId,
      moved: false,
      target: null,
    };
    dragRef.current = state;

    const onPointerMove = (moveEvent: PointerEvent) => {
      if (
        Math.abs(moveEvent.clientX - startX) +
          Math.abs(moveEvent.clientY - startY) >
        4
      ) {
        state.moved = true;
        document.body.style.cursor = "grabbing";
      }
      if (!state.moved) return;
      const element = (
        document.elementFromPoint(moveEvent.clientX, moveEvent.clientY) as
          | HTMLElement
          | null
      )?.closest(".bn-block-outer") as HTMLElement | null;
      const container = containerRef.current;
      if (!element || !container) return;
      const rect = element.getBoundingClientRect();
      const base = container.getBoundingClientRect();
      const before = moveEvent.clientY < rect.top + rect.height / 2;
      state.target = {
        id: element.getAttribute("data-id") ?? "",
        placement: before ? "before" : "after",
      };
      setDropLine({ top: (before ? rect.top : rect.bottom) - base.top });
    };

    const onPointerUp = () => {
      window.removeEventListener("pointermove", onPointerMove);
      document.body.style.cursor = "";
      const finished = dragRef.current;
      dragRef.current = null;
      setDropLine(null);
      if (!finished) return;
      if (!finished.moved || !finished.target || finished.target.id === finished.id) {
        setMenuOpen(true);
        setConvertOpen(false);
        return;
      }
      if (finished.target.id !== finished.id) {
        move(finished.id, finished.target.id, finished.target.placement);
      }
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp, { once: true });
  }

  function insertBelow() {
    const [created] = editor.insertBlocks(
      [{ type: "paragraph" }],
      blockId,
      "after",
    );
    editor.setTextCursorPosition(created.id, "start");
    editor.focus();
    onEdit();
  }

  function convert(type: string, level?: number) {
    if (type === "callout") {
      editor.updateBlock(blockId, { type: "callout", props: { emoji: "💡" } });
    } else if (type === "heading") {
      editor.updateBlock(blockId, {
        type: "heading",
        props: { level: level ?? 1 },
      });
    } else {
      editor.updateBlock(blockId, { type });
    }
    onEdit();
    closeMenu();
  }

  function insertSide(placement: "before" | "after") {
    const [created] = editor.insertBlocks(
      [{ type: "paragraph" }],
      blockId,
      placement,
    );
    editor.setTextCursorPosition(created.id, "start");
    editor.focus();
    onEdit();
    closeMenu();
  }

  function clearContent() {
    editor.updateBlock(blockId, { content: [] });
    onEdit();
    closeMenu();
  }

  function duplicate() {
    const block = editor.getBlock(blockId);
    if (block) {
      const { id: _id, ...rest } = block;
      void _id;
      editor.insertBlocks([rest], blockId, "after");
    }
    onEdit();
    closeMenu();
  }

  function remove() {
    editor.removeBlocks([blockId]);
    onEdit();
    closeMenu();
    setPosition(null);
  }

  return (
    <>
      <div
        className={cn("lm-handle", menuOpen && "is-open")}
        style={{ top: position.top, left: position.left }}
        onMouseEnter={() => {
          if (hideTimer.current) clearTimeout(hideTimer.current);
        }}
      >
        <button
          type="button"
          className={cn("lm-handle-btn", mobile && "hidden")}
          title="在下方插入块"
          onClick={insertBelow}
        >
          <Plus size={17} />
        </button>
        <button
          type="button"
          className="lm-handle-btn"
          title="拖动排序，点击打开菜单"
          onPointerDown={beginDrag}
          onClick={() => {
            setMenuOpen(true);
            setConvertOpen(false);
          }}
        >
          <DotsSixVertical size={17} />
        </button>
      </div>

      {dropLine && <div className="lm-drop-line" style={{ top: dropLine.top }} />}

      {menuOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={closeMenu} />
          <div
            className="lm-block-menu"
            style={{
              top: position.top + 30,
              left: Math.max(position.left + 24, 0),
            }}
          >
            <button
              onClick={() => {
                editor.moveBlocksUp(blockId);
                onEdit();
                closeMenu();
              }}
            >
              <ArrowUp size={20} />
              上移
            </button>
            <button
              onClick={() => {
                editor.moveBlocksDown(blockId);
                onEdit();
                closeMenu();
              }}
            >
              <ArrowDown size={20} />
              下移
            </button>
            <button onClick={() => insertSide("before")}>
              <ArrowLeft size={20} />
              在左侧插入
            </button>
            <button onClick={() => insertSide("after")}>
              <ArrowRight size={20} />
              在右侧插入
            </button>
            <button onClick={duplicate}>
              <Copy size={20} />
              复制块
            </button>
            <button onClick={clearContent}>
              <TextT size={20} />
              清除内容
            </button>
            <div className="lm-block-menu-sep" />
            <div className="lm-block-convert">
              <button
                type="button"
                className="lm-block-menu-trigger"
                aria-expanded={convertOpen}
                onClick={() => setConvertOpen((value) => !value)}
              >
                <TextT size={20} />
                <span className="flex-1">转为</span>
                <ChevronRight
                  size={14}
                  className={convertOpen ? "rotate-90" : ""}
                />
              </button>
              {convertOpen && (
                <div className="lm-block-convert-menu">
                  <div className="lm-block-convert-col">
                    {CONVERT.slice(0, 6).map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => convert(item.type, item.level)}
                      >
                        {item.icon}
                        {item.label}
                      </button>
                    ))}
                  </div>
                  <div className="lm-block-convert-col">
                    {CONVERT.slice(6).map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => convert(item.type, item.level)}
                      >
                        {item.icon}
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="lm-block-menu-sep" />
            <button className="is-danger" onClick={remove}>
              <Trash size={20} />
              删除块
            </button>
          </div>
        </>
      )}
    </>
  );
}
