"use client";

import { useBlockNoteEditor, useEditorState } from "@blocknote/react";
import { Bold, Code2, Italic, Strikethrough, Underline } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

type StyleKey = "bold" | "italic" | "underline" | "strike" | "code";

const STYLES: {
  key: StyleKey;
  label: string;
  icon: React.ReactNode;
}[] = [
  { key: "bold", label: "加粗", icon: <Bold size={15} /> },
  { key: "italic", label: "斜体", icon: <Italic size={15} /> },
  {
    key: "underline",
    label: "下划线",
    icon: <Underline size={15} />,
  },
  {
    key: "strike",
    label: "删除线",
    icon: <Strikethrough size={15} />,
  },
  { key: "code", label: "行内代码", icon: <Code2 size={15} /> },
];

export function LumenFormattingToolbar() {
  const editor = useBlockNoteEditor();

  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      const styles = current.getActiveStyles();
      const block = current.getTextCursorPosition().block;
      return {
        bold: Boolean(styles.bold),
        italic: Boolean(styles.italic),
        underline: Boolean(styles.underline),
        strike: Boolean(styles.strike),
        code: Boolean(styles.code),
        type: block.type,
        level:
          block.type === "heading"
            ? Number((block.props as { level?: number }).level ?? 1)
            : 0,
      };
    },
  });

  function setBlock(kind: "paragraph" | "heading", level?: number) {
    const block = editor.getTextCursorPosition().block;
    editor.updateBlock(
      block,
      kind === "paragraph"
        ? { type: "paragraph" }
        : { type: "heading", props: { level: level ?? 1 } },
    );
    editor.focus();
  }

  return (
    <div className="lm-toolbar" role="toolbar" aria-label="文本格式">
      <button
        type="button"
        className={cn(
          "lm-tb-btn",
          state.type === "paragraph" && "is-active",
        )}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setBlock("paragraph")}
        title="正文"
      >
        正文
      </button>
      {[1, 2, 3].map((level) => (
        <button
          key={level}
          type="button"
          className={cn(
            "lm-tb-btn",
            state.type === "heading" && state.level === level && "is-active",
          )}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setBlock("heading", level)}
          title={`${level} 级标题`}
        >
          H{level}
        </button>
      ))}

      <span className="lm-tb-sep" />

      {STYLES.map((style) => (
        <button
          key={style.key}
          type="button"
          className={cn("lm-tb-btn", state[style.key] && "is-active")}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() =>
            editor.toggleStyles({ [style.key]: true } as never)
          }
          title={style.label}
          aria-label={style.label}
        >
          {style.icon}
        </button>
      ))}
    </div>
  );
}
