"use client";

import { useRef, useState } from "react";
import { Modal } from "@/components/page/modal";
import { Code, Upload } from "@/components/ui/icons";

export function HtmlImportDialog({
  open,
  onClose,
  onSnippet,
  onImport,
}: {
  open: boolean;
  onClose: () => void;
  onSnippet: (html: string) => void;
  onImport: (html: string) => void;
}) {
  const [source, setSource] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  function close() {
    setSource("");
    onClose();
  }

  function readFile(file: File) {
    const reader = new FileReader();
    reader.onload = () => setSource(String(reader.result ?? ""));
    reader.readAsText(file);
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title="插入 HTML"
      width={720}
      footer={
        <div className="flex items-center justify-end gap-2">
          <button type="button" onClick={close} className="lm-btn-secondary">
            取消
          </button>
          <button
            type="button"
            disabled={!source.trim()}
            onClick={() => {
              onImport(source);
              close();
            }}
            className="lm-btn-secondary"
          >
            解析为笔记
          </button>
          <button
            type="button"
            disabled={!source.trim()}
            onClick={() => {
              onSnippet(source);
              close();
            }}
            className="lm-btn-accent h-8 rounded-[var(--lm-radius-control)] border border-transparent px-3 text-[12px] font-medium"
          >
            作为片段插入
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[12.5px] leading-relaxed text-muted">
            粘贴 HTML 片段，或导入一个完整的 HTML 页面。片段会在沙箱中渲染，脚本不会执行。
          </p>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="lm-btn-secondary h-8 gap-1.5 px-2.5 text-[11.5px]"
          >
            <Upload size={13} />
            导入 HTML 文件
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="text/html,.html,.htm"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) readFile(file);
              event.target.value = "";
            }}
          />
        </div>
        <textarea
          value={source}
          onChange={(event) => setSource(event.target.value)}
          placeholder={'例如：<div class="card">Hello</div>'}
          className="lm-field h-64 w-full resize-y rounded-[var(--lm-radius-control)] p-3 font-mono text-[12px] leading-relaxed outline-none"
          spellCheck={false}
        />
        <div className="flex items-center gap-1.5 text-[11px] text-faint">
          <Code size={13} />
          「解析为笔记」会转换成可编辑的标题、段落、列表和表格；script / style 会被忽略。
        </div>
      </div>
    </Modal>
  );
}
