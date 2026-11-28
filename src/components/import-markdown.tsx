"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BlockNoteEditor } from "@blocknote/core";
import { schema } from "@/components/editor/schema";
import { repairMarkdownBlocks } from "@/components/editor/markdown-fix";
import { Upload } from "@/components/ui/icons";

type Inline = {
  type: "text" | "link";
  text?: string;
  href?: string;
  content?: Inline[];
  styles: Record<string, boolean>;
};

type ImportedBlock = {
  id: string;
  type: string;
  props?: Record<string, unknown>;
  content?: Inline[] | string;
  children?: ImportedBlock[];
};

function inlineContent(node: globalThis.Node, styles: Record<string, boolean> = {}): Inline[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent?.replace(/\s+/g, " ") ?? "";
    return text ? [{ type: "text", text, styles }] : [];
  }
  if (!(node instanceof HTMLElement)) return [];
  if (node.tagName === "BR") {
    return [{ type: "text", text: "\n", styles }];
  }
  const nextStyles = { ...styles };
  if (node.tagName === "STRONG" || node.tagName === "B") nextStyles.bold = true;
  if (node.tagName === "EM" || node.tagName === "I") nextStyles.italic = true;
  if (node.tagName === "U") nextStyles.underline = true;
  if (node.tagName === "S" || node.tagName === "DEL") nextStyles.strike = true;
  if (node.tagName === "CODE") nextStyles.code = true;
  const children = [...node.childNodes].flatMap((child) =>
    inlineContent(child, nextStyles),
  );
  if (node.tagName === "A") {
    const href = node.getAttribute("href") ?? "";
    if (href) {
      return [
        {
          type: "link",
          href,
          content: children.length
            ? children
            : [{ type: "text", text: href, styles }],
          styles,
        },
      ];
    }
  }
  return children;
}

function textOf(node: Element): string {
  return (node.textContent ?? "").replace(/\s+/g, " ").trim();
}

function block(
  type: string,
  props: Record<string, unknown>,
  content: Inline[],
  children: ImportedBlock[] = [],
): ImportedBlock {
  return { id: crypto.randomUUID(), type, props, content, children };
}

const DEFAULT_PROPS = {
  textColor: "default",
  backgroundColor: "default",
  textAlignment: "left",
};

function parseList(
  list: HTMLElement,
  type: "bulletListItem" | "numberedListItem",
): ImportedBlock[] {
  return [...list.children]
    .filter((child): child is HTMLElement => child.tagName === "LI")
    .map((li) => {
      const nested: ImportedBlock[] = [];
      for (const child of [...li.children]) {
        if (child.tagName === "UL") {
          nested.push(...parseList(child as HTMLElement, "bulletListItem"));
        } else if (child.tagName === "OL") {
          nested.push(...parseList(child as HTMLElement, "numberedListItem"));
        }
      }
      return block(type, { ...DEFAULT_PROPS }, inlineContent(li), nested);
    });
}

function htmlToBlocks(html: string): {
  title: string;
  blocks: ImportedBlock[];
} {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const blocks: ImportedBlock[] = [];
  let title = doc.title.replace(/\s*[|·-]\s*Notion\s*$/i, "").trim();
  let firstHeading = true;

  function walk(parent: Element): void {
    for (const child of [...parent.children]) {
      const tag = child.tagName;
      try {
        if (tag === "H1") {
          const text = textOf(child);
          if (firstHeading) {
            firstHeading = false;
            if (text) {
              title = text;
              continue;
            }
          }
          if (text) {
            blocks.push(
              block(
                "heading",
                { ...DEFAULT_PROPS, level: 1 },
                inlineContent(child),
              ),
            );
          }
        } else if (tag === "H2") {
          blocks.push(block("heading", { ...DEFAULT_PROPS, level: 2 }, inlineContent(child)));
        } else if (tag === "H3" || tag === "H4") {
          blocks.push(block("heading", { ...DEFAULT_PROPS, level: 3 }, inlineContent(child)));
        } else if (tag === "P") {
          const content = inlineContent(child);
          if (content.length) blocks.push(block("paragraph", { ...DEFAULT_PROPS }, content));
        } else if (tag === "UL") {
          blocks.push(...parseList(child as HTMLElement, "bulletListItem"));
        } else if (tag === "OL") {
          blocks.push(...parseList(child as HTMLElement, "numberedListItem"));
        } else if (tag === "BLOCKQUOTE") {
          const content = inlineContent(child);
          if (content.length) blocks.push(block("quote", { ...DEFAULT_PROPS }, content));
        } else if (tag === "PRE") {
          const code = child.textContent ?? "";
          if (code.trim()) {
            blocks.push(
              block("codeBlock", { ...DEFAULT_PROPS, language: "text" }, [
                { type: "text", text: code, styles: {} },
              ]),
            );
          }
        } else if (tag === "IMG") {
          const src = (child as HTMLImageElement).src;
          if (src.startsWith("http") || src.startsWith("data:")) {
            blocks.push({
              id: crypto.randomUUID(),
              type: "image",
              props: {
                url: src,
                caption: (child as HTMLImageElement).alt ?? "",
                backgroundColor: "default",
                textAlignment: "left",
                previewWidth: 512,
              },
              children: [],
            });
          }
        } else if (tag === "TABLE") {
          for (const row of [...(child as HTMLTableElement).rows]) {
            const text = [...row.cells]
              .map((cell) => textOf(cell))
              .filter(Boolean)
              .join(" · ");
            if (text) {
              blocks.push(
                block("paragraph", { ...DEFAULT_PROPS }, [
                  { type: "text", text, styles: {} },
                ]),
              );
            }
          }
        } else if (
          tag === "DIV" ||
          tag === "SECTION" ||
          tag === "ARTICLE" ||
          tag === "MAIN" ||
          tag === "BODY" ||
          tag === "FIGURE"
        ) {
          walk(child);
        }
      } catch {
        /* skip one malformed node */
      }
    }
  }

  walk(doc.body);
  return {
    title: title || "导入的笔记",
    blocks: blocks.length
      ? blocks
      : [block("paragraph", { ...DEFAULT_PROPS }, [])],
  };
}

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
      const isHtml = /\.(html?|htm)$/i.test(file.name);
      const isJson = /\.json$/i.test(file.name);
      let blocks: unknown[];
      let title: string;
      let icon: string | null = null;
      let cover: string | null = null;
      let pageDatabases: Array<{ id: string; data: unknown }> = [];
      if (isJson) {
        const payload = JSON.parse(text) as {
          format?: string;
          title?: string;
          icon?: string | null;
          cover?: string | null;
          doc?: unknown;
          databases?: Array<{ id: string; data: unknown }>;
        };
        if (payload.format !== "shiguang-page" || !Array.isArray(payload.doc)) {
          throw new Error("不是拾光页面备份文件");
        }
        blocks = payload.doc;
        title =
          (payload.title ?? "").trim() ||
          file.name.replace(/\.json$/i, "").trim() ||
          "导入的笔记";
        icon = payload.icon ?? null;
        cover = payload.cover ?? null;
        pageDatabases = Array.isArray(payload.databases)
          ? payload.databases.filter(
              (item) =>
                item &&
                typeof item.id === "string" &&
                item.data &&
                typeof item.data === "object",
            )
          : [];
      } else if (isHtml) {
        const parsed = htmlToBlocks(text);
        blocks = parsed.blocks;
        title = parsed.title;
      } else {
        const editor = BlockNoteEditor.create({ schema });
        const parsed = repairMarkdownBlocks(
          editor.tryParseMarkdownToBlocks(text),
        );
        blocks = parsed;
        title =
          file.name.replace(/\.(md|markdown|txt)$/i, "").trim() ||
          "导入的笔记";
        const first = parsed[0];
        if (first && first.type === "heading" && first.props.level === 1) {
          const heading = (first.content as Array<{ text?: string }>)
            .map((node) => node.text ?? "")
            .join("")
            .trim();
          if (heading) {
            title = heading;
            blocks = parsed.slice(1);
          }
        }
      }

      const created = (await fetch("/api/pages", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title, parentId: null }),
      }).then((response) => response.json())) as { page?: { id?: string } };

      const id = created.page?.id;
      if (!id) throw new Error("创建页面失败");

      if (icon || cover) {
        await fetch(`/api/pages/${id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ icon, cover }),
        }).catch(() => undefined);
      }

      let savedBlocks = blocks;
      if (pageDatabases.length > 0) {
        const databaseMap = new Map<string, string>();
        for (const item of pageDatabases) {
          const response = await fetch("/api/databases/restore", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              pageId: id,
              payload: {
                format: "shiguang-database",
                version: 1,
                database: item.data,
              },
            }),
          });
          if (!response.ok) continue;
          const result = (await response.json()) as { databaseId?: string };
          if (result.databaseId) databaseMap.set(item.id, result.databaseId);
        }
        if (databaseMap.size > 0) {
          const cloned = JSON.parse(JSON.stringify(blocks)) as unknown;
          const walk = (items: unknown) => {
            if (!Array.isArray(items)) return;
            for (const raw of items) {
              if (!raw || typeof raw !== "object") continue;
              const record = raw as Record<string, unknown>;
              const props = (record.props ?? {}) as Record<string, unknown>;
              if (
                record.type === "database" &&
                typeof props.databaseId === "string"
              ) {
                const next = databaseMap.get(props.databaseId);
                if (next) record.props = { ...props, databaseId: next };
              }
              walk(record.children);
            }
          };
          walk(cloned);
          savedBlocks = cloned as unknown[];
        }
      }

      const saved = await fetch(`/api/pages/${id}/doc`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ doc: savedBlocks }),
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
        accept=".md,.markdown,.txt,.html,.htm,.json,text/markdown,text/plain,text/html,application/json"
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
        {busy ? "导入中…" : "选择 .md / .html / .json 文件"}
      </button>
      {message && <span className="text-[12px] text-faint">{message}</span>}
    </div>
  );
}
