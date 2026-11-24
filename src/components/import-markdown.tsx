"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BlockNoteEditor } from "@blocknote/core";
import { schema } from "@/components/editor/schema";
import { repairMarkdownBlocks } from "@/components/editor/markdown-fix";
import { Upload } from "@/components/ui/icons";

/**
 * Reads a Markdown file, converts it to blocks with the same schema the editor
 * uses, then creates a page and stores the blocks.
 */
export function ImportMarkdown({ onDone }: { onDone?: () => void } = {}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function importFile(file: File) {
    setBusy(true);
    setMessage(null);
    try {
      const text = await file.text();
      const editor = BlockNoteEditor.create({ schema });
      const parsed = repairMarkdownBlocks(editor.tryParseMarkdownToBlocks(text));

      // Use a leading H1 as the page title (Notion-style) and drop the block,
      // otherwise the title would repeat the first heading.
      let blocks = parsed;
      let title =
        file.name.replace(/\.(md|markdown|txt)$/i, "").trim() || "导入的笔记";
      const first = parsed[0];
      if (first && first.type === "heading" && first.props.level === 1) {
        const text = (first.content as Array<{ text?: string }>)
          .map((node) => node.text ?? "")
          .join("")
          .trim();
        if (text) {
          title = text;
          blocks = parsed.slice(1);
        }
      }

      const created = (await fetch("/api/pages", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title, parentId: null }),
      }).then((response) => response.json())) as { page?: { id?: string } };

      const id = created.page?.id;
      if (!id) throw new Error("创建页面失败");

      const saved = await fetch(`/api/pages/${id}/doc`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ doc: blocks }),
      });
      if (!saved.ok) throw new Error("写入内容失败");

      setMessage(`已导入「${title}」`);
      onDone?.();
      router.push(`/p/${id}`);
      router.refresh();
    } catch (error) {
      setMessage(`导入失败：${(error as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <input
        ref={inputRef}
        type="file"
        accept=".md,.markdown,.txt,text/markdown,text/plain"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void importFile(file);
        }}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
        className="flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-[13px] text-ink transition-colors hover:bg-hover disabled:opacity-50"
      >
        <Upload size={16} />
        {busy ? "导入中…" : "选择 .md 文件"}
      </button>
      {message && <span className="text-[12px] text-faint">{message}</span>}
    </div>
  );
}
