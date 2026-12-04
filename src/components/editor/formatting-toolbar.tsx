"use client";

import { useRef, useState } from "react";
import { useBlockNoteEditor, useEditorState } from "@blocknote/react";
import {
  Bold,
  CheckSquare,
  ChevronRight,
  FileText,
  Code2,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  Italic,
  Lightbulb,
  Link2,
  ListBullet,
  ListNumbers,
  MessageSquare,
  Language,
  Palette,
  Quotes,
  Sparkles,
  Strikethrough,
  TextT,
  Underline,
} from "@/components/ui/icons";
import type { AIActionKind } from "@/components/editor/ai-action-dialog";
import { cn } from "@/lib/utils";

type StyleKey = "bold" | "italic" | "underline" | "strike" | "code";
type MenuKind = "block" | "color" | "link" | "ai" | null;

const AI_ACTIONS: { kind: AIActionKind; label: string; icon: React.ReactNode }[] = [
  { kind: "continue", label: "续写", icon: <Sparkles size={15} /> },
  { kind: "polish", label: "润色", icon: <TextT size={15} /> },
  { kind: "translate", label: "翻译", icon: <Language size={15} /> },
  { kind: "summary", label: "总结", icon: <FileText size={15} /> },
  { kind: "todos", label: "提取待办", icon: <CheckSquare size={15} /> },
];

const STYLES: {
  key: StyleKey;
  label: string;
  icon: React.ReactNode;
}[] = [
  { key: "bold", label: "加粗", icon: <Bold size={15} /> },
  { key: "italic", label: "斜体", icon: <Italic size={15} /> },
  { key: "underline", label: "下划线", icon: <Underline size={15} /> },
  { key: "strike", label: "删除线", icon: <Strikethrough size={15} /> },
  { key: "code", label: "行内代码", icon: <Code2 size={15} /> },
];

const BLOCK_OPTIONS = [
  { type: "paragraph", label: "文本", icon: <TextT size={17} /> },
  { type: "heading", level: 1, label: "标题 1", icon: <Heading1 size={17} /> },
  { type: "heading", level: 2, label: "标题 2", icon: <Heading2 size={17} /> },
  { type: "heading", level: 3, label: "标题 3", icon: <Heading3 size={17} /> },
  { type: "heading", level: 4, label: "标题 4", icon: <Heading4 size={17} /> },
  { type: "checkListItem", label: "待办事项", icon: <CheckSquare size={17} /> },
  { type: "bulletListItem", label: "项目符号列表", icon: <ListBullet size={17} /> },
  { type: "numberedListItem", label: "有序列表", icon: <ListNumbers size={17} /> },
  { type: "toggleListItem", label: "折叠列表", icon: <ChevronRight size={17} /> },
  { type: "quote", label: "引用", icon: <Quotes size={17} /> },
  { type: "codeBlock", label: "代码", icon: <Code2 size={17} /> },
  { type: "callout", label: "标注", icon: <Lightbulb size={17} /> },
];

const COLORS = [
  { name: "default", label: "默认", text: "#37352f", bg: "transparent" },
  { name: "gray", label: "灰色", text: "#787774", bg: "#f1f1ef" },
  { name: "brown", label: "棕色", text: "#9f6b53", bg: "#f4eeee" },
  { name: "orange", label: "橙色", text: "#d9730d", bg: "#faebdd" },
  { name: "yellow", label: "黄色", text: "#cb912f", bg: "#fbf3db" },
  { name: "green", label: "绿色", text: "#448361", bg: "#edf3ec" },
  { name: "blue", label: "蓝色", text: "#337ea9", bg: "#e7f3f8" },
  { name: "purple", label: "紫色", text: "#9065b0", bg: "#f6f3f9" },
  { name: "pink", label: "粉色", text: "#c14c8a", bg: "#faf1f5" },
  { name: "red", label: "红色", text: "#d44c47", bg: "#fdebec" },
];

/** 选中的节点不是可编辑文本（图片、表格等），文本样式对其无意义。 */
const NON_TEXT_NODE_TYPES = new Set([
  "image",
  "video",
  "audio",
  "file",
  "table",
  "database",
  "whiteboard",
  "htmlEmbed",
  "columns",
  "column",
]);

/** 光标所在块本身没有可编辑文本（表格单元格里的光标仍属于文本）。 */
const NON_TEXT_BLOCK_TYPES = new Set([
  "image",
  "video",
  "audio",
  "file",
  "database",
  "whiteboard",
  "htmlEmbed",
]);

export function LumenFormattingToolbar() {
  const editor = useBlockNoteEditor();
  const [menu, setMenu] = useState<MenuKind>(null);
  const [menuBelow, setMenuBelow] = useState(false);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [link, setLink] = useState("");

  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      const styles = current.getActiveStyles();
      let type = "";
      let level = 0;
      let hide = false;
      try {
        const block = current.getTextCursorPosition().block;
        type = block.type;
        level =
          block.type === "heading"
            ? Number((block.props as { level?: number }).level ?? 1)
            : 0;
      } catch {
        hide = true;
      }
      const selectedNode = (
        current.prosemirrorState.selection as unknown as {
          node?: { type?: { name?: string } };
        }
      ).node;
      const selectedName = selectedNode?.type?.name ?? "";
      if (
        NON_TEXT_NODE_TYPES.has(selectedName) ||
        NON_TEXT_BLOCK_TYPES.has(type)
      ) {
        hide = true;
      }
      return {
        bold: Boolean(styles.bold),
        italic: Boolean(styles.italic),
        underline: Boolean(styles.underline),
        strike: Boolean(styles.strike),
        code: Boolean(styles.code),
        type,
        level,
        hide,
      };
    },
  });

  function applyBlock(option: (typeof BLOCK_OPTIONS)[number]) {
    const block = editor.getTextCursorPosition().block;
    if (option.type === "heading") {
      editor.updateBlock(block, {
        type: "heading",
        props: { level: option.level ?? 1 },
      });
    } else if (option.type === "callout") {
      editor.updateBlock(block, {
        type: "callout",
        props: { emoji: "💡" },
      } as never);
    } else {
      editor.updateBlock(block, { type: option.type as never });
    }
    editor.focus();
    setMenu(null);
  }

  function applyColor(kind: "textColor" | "backgroundColor", color: string) {
    editor.addStyles({ [kind]: color } as never);
    editor.focus();
    setMenu(null);
  }

  function toggleMenu(value: Exclude<MenuKind, null>) {
    const next = menu === value ? null : value;
    if (next) {
      setMenuBelow((toolbarRef.current?.getBoundingClientRect().top ?? 0) < 280);
    }
    setMenu(next);
  }

  function runAI(kind: AIActionKind, label: string) {
    const text = editor.getSelectedText();
    window.dispatchEvent(
      new CustomEvent("lumen:ai-action", {
        detail: { kind, label, text },
      }),
    );
    setMenu(null);
    editor.focus();
  }

  function clearFormatting() {
    editor.removeStyles({
      bold: true,
      italic: true,
      underline: true,
      strike: true,
      code: true,
      textColor: "default",
      backgroundColor: "default",
    } as never);
    editor.focus();
  }

  function applyLink() {
    const url = link.trim();
    if (!url) return;
    try {
      const api = editor as unknown as {
        createLink?: (url: string, text?: string) => void;
      };
      api.createLink?.(url);
    } catch {
      /* ignore invalid links */
    }
    setLink("");
    setMenu(null);
    editor.focus();
  }

  const activeLabel =
    state.type === "heading"
      ? `标题 ${state.level}`
      : BLOCK_OPTIONS.find((option) => option.type === state.type)?.label ??
        "文本";

  if (state.hide) return null;

  return (
    <div
      ref={toolbarRef}
      className="lm-toolbar"
      role="toolbar"
      aria-label="文本格式"
    >
      <div className="relative">
        <button
          type="button"
          className={cn("lm-tb-btn lm-tb-block", menu === "block" && "is-active")}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => toggleMenu("block")}
          title="文本样式"
        >
          <TextT size={15} />
          <span className="lm-tb-block-label">{activeLabel}</span>
          <ChevronRight size={12} className="lm-tb-caret" />
        </button>
      </div>

      <span className="lm-tb-sep" />

      {STYLES.map((style) => (
        <button
          key={style.key}
          type="button"
          className={cn("lm-tb-btn", state[style.key] && "is-active")}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => editor.toggleStyles({ [style.key]: true } as never)}
          title={style.label}
          aria-label={style.label}
        >
          {style.icon}
        </button>
      ))}

      <span className="lm-tb-sep" />

      <div className="relative">
        <button
          type="button"
          className={cn("lm-tb-btn", menu === "color" && "is-active")}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => toggleMenu("color")}
          title="文字与背景颜色"
          aria-label="颜色"
        >
          <Palette size={15} />
        </button>
      </div>

      <div className="relative">
        <button
          type="button"
          className={cn("lm-tb-btn", menu === "link" && "is-active")}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => toggleMenu("link")}
          title="链接"
          aria-label="链接"
        >
          <Link2 size={15} />
        </button>
      </div>

      <button
        type="button"
        className="lm-tb-btn lm-tb-text"
        onMouseDown={(event) => event.preventDefault()}
        onClick={clearFormatting}
        title="清除格式"
      >
        Tx
      </button>
      <span className="lm-tb-sep" />
      <div className="relative">
        <button
          type="button"
          className={cn("lm-tb-btn", menu === "ai" && "is-active")}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => toggleMenu("ai")}
          title="AI 写作"
          aria-label="AI 写作"
        >
          <Sparkles size={15} />
        </button>
        {menu === "ai" && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} />
            <div
              className="lm-toolbar-menu"
              style={{ left: "auto", right: 0, width: 196 }}
            >
              <p className="lm-toolbar-menu-label">AI</p>
              {AI_ACTIONS.map((action) => (
                <button
                  key={action.kind}
                  type="button"
                  className="lm-toolbar-menu-item"
                  onClick={() => runAI(action.kind, action.label)}
                >
                  {action.icon}
                  <span className="flex-1 text-left">{action.label}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      <button
        type="button"
        className="lm-tb-btn"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() =>
          window.dispatchEvent(new CustomEvent("lumen:comment-selection"))
        }
        title="评论"
        aria-label="评论"
      >
        <MessageSquare size={15} />
      </button>

      {menu === "block" && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} />
          <div
            className={cn(
              "lm-toolbar-menu lm-toolbar-menu-cols",
              menuBelow && "lm-toolbar-menu-down",
            )}
          >
            {[BLOCK_OPTIONS.slice(0, 6), BLOCK_OPTIONS.slice(6)].map(
              (column, columnIndex) => (
                <div key={columnIndex} className="lm-toolbar-menu-col">
                  {column.map((option) => {
                    const active =
                      (option.type === "heading" &&
                        state.type === "heading" &&
                        state.level === option.level) ||
                      (option.type !== "heading" && state.type === option.type);
                    return (
                      <button
                        key={`${option.type}-${option.level ?? 0}`}
                        type="button"
                        className={cn(
                          "lm-toolbar-menu-item",
                          active && "is-active",
                        )}
                        onClick={() => applyBlock(option)}
                      >
                        {option.icon}
                        <span className="flex-1 text-left">{option.label}</span>
                        {active && <span className="text-[12px]">✓</span>}
                      </button>
                    );
                  })}
                </div>
              ),
            )}
          </div>
        </>
      )}

      {menu === "color" && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} />
          <div className="lm-table-palette lm-toolbar-palette">
            <p className="lm-table-palette-title">文本颜色</p>
            <div className="lm-table-swatches">
              {COLORS.map((color) => (
                <button
                  key={color.name}
                  type="button"
                  title={color.label}
                  onClick={() => applyColor("textColor", color.name)}
                  className="lm-table-swatch"
                  style={{ color: color.text }}
                >
                  A
                </button>
              ))}
            </div>
            <p className="lm-table-palette-title">背景颜色</p>
            <div className="lm-table-swatches">
              {COLORS.map((color) => (
                <button
                  key={color.name}
                  type="button"
                  title={color.label}
                  onClick={() => applyColor("backgroundColor", color.name)}
                  className="lm-table-swatch lm-table-swatch-bg"
                  style={{ background: color.bg }}
                />
              ))}
            </div>
          </div>
        </>
      )}

      {menu === "link" && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} />
          <div className="lm-toolbar-link">
            <input
              autoFocus
              value={link}
              onChange={(event) => setLink(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") applyLink();
                if (event.key === "Escape") setMenu(null);
              }}
              placeholder="粘贴链接…"
              className="lm-field h-8 min-w-0 flex-1 px-2 text-[12.5px] outline-none"
            />
            <button
              type="button"
              onClick={applyLink}
              className="h-8 shrink-0 rounded-md lm-btn-accent px-2.5 text-[12px] font-medium"
            >
              应用
            </button>
          </div>
        </>
      )}
    </div>
  );
}
