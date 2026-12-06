"use client";

import { useState } from "react";
import { createReactBlockSpec } from "@blocknote/react";
import { MermaidDiagram } from "@/components/editor/mermaid-diagram";

function MermaidBlockView({
  block,
  editor,
}: {
  block: { props: { code?: string } };
  editor: {
    isEditable?: boolean;
    updateBlock: (...args: any[]) => void;
  };
}) {
  const code = String(block.props.code ?? "");
  const readOnly = editor.isEditable === false;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(code);

  function save() {
    editor.updateBlock(block, { props: { code: draft } });
    setEditing(false);
  }

  return (
    <div className="lm-mermaid-block relative my-2 max-w-full overflow-hidden rounded-[var(--lm-radius-card)] border border-line bg-bg">
      <div className="flex items-center justify-between gap-3 border-b border-line px-3 py-1.5 text-[10.5px] uppercase tracking-[0.12em] text-faint">
        <span>流程图</span>
        <div className="flex items-center gap-2 normal-case tracking-normal">
          {editing ? (
            <>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="lm-btn-ghost h-6 px-2 text-[10.5px]"
              >
                取消
              </button>
              <button
                type="button"
                onClick={save}
                className="lm-btn-accent h-6 rounded px-2 text-[10.5px]"
              >
                保存
              </button>
            </>
          ) : (
            <>
              <span className="text-[10px] text-faint">Mermaid</span>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => {
                    setDraft(code);
                    setEditing(true);
                  }}
                  className="lm-btn-ghost h-6 px-2 text-[10.5px]"
                >
                  编辑源码
                </button>
              )}
            </>
          )}
        </div>
      </div>
      {editing ? (
        <div className="space-y-2 p-2">
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            spellCheck={false}
            className="lm-field h-56 w-full resize-y rounded p-2.5 font-mono text-[11.5px] leading-relaxed outline-none"
            placeholder={"flowchart TD\n  A[开始] --> B[结束]"}
          />
          <p className="text-[10.5px] text-faint">
            支持 flowchart、sequenceDiagram、classDiagram 等语法；保存后自动渲染。
          </p>
        </div>
      ) : code.trim() ? (
        <div className="px-3 py-3">
          <MermaidDiagram code={code} />
        </div>
      ) : (
        <div className="px-4 py-6 text-center text-[12px] text-faint">
          {readOnly ? "空流程图" : "空流程图，点击「编辑源码」开始。"}
        </div>
      )}
    </div>
  );
}

export const MermaidBlock = createReactBlockSpec(
  {
    type: "mermaid",
    propSchema: {
      code: { default: "" },
    },
    content: "none",
  },
  {
    render: ({ block, editor }) => (
      <MermaidBlockView block={block} editor={editor} />
    ),
  },
);
