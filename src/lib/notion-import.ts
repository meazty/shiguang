import crypto from "node:crypto";

type Inline = { type: "text"; text: string; styles: Record<string, unknown> };
type Block = {
  id: string;
  type: string;
  props: Record<string, unknown>;
  content: Inline[];
  children: Block[];
};

const baseProps = {
  textColor: "default",
  backgroundColor: "default",
  textAlignment: "left",
};

function block(type: string, text: string, extra: Record<string, unknown> = {}): Block {
  return {
    id: crypto.randomUUID(),
    type,
    props: { ...baseProps, ...extra },
    content: text ? [{ type: "text", text, styles: {} }] : [],
    children: [],
  };
}

/** Minimal Markdown -> BlockNote converter for Notion exports. */
export function notionMarkdownToBlocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let code: string[] | null = null;

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (line.startsWith("```")) {
      if (code) {
        blocks.push(block("codeBlock", code.join("\n"), { language: "" }));
        code = null;
      } else {
        code = [];
      }
      continue;
    }
    if (code) {
      code.push(raw);
      continue;
    }
    if (!line.trim()) continue;
    const image = line.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (image) {
      blocks.push({
        id: crypto.randomUUID(),
        type: "image",
        props: {
          textAlignment: "left",
          backgroundColor: "default",
          name: "",
          url: image[2],
          caption: image[1],
          showPreview: true,
          previewWidth: 512,
        },
        content: [],
        children: [],
      });
      continue;
    }
    if (/^#{1,6}\s/.test(line)) {
      const level = Math.min(6, line.match(/^#+/)![0].length);
      blocks.push(
        block("heading", line.replace(/^#{1,6}\s+/, ""), { level: Math.min(level, 3) }),
      );
      continue;
    }
    if (/^>\s?/.test(line)) {
      blocks.push(block("quote", line.replace(/^>\s?/, "")));
      continue;
    }
    if (/^[-*+]\s+/.test(line)) {
      blocks.push(block("bulletListItem", line.replace(/^[-*+]\s+/, "")));
      continue;
    }
    if (/^\d+\.\s+/.test(line)) {
      blocks.push(block("numberedListItem", line.replace(/^\d+\.\s+/, "")));
      continue;
    }
    if (/^---+$/.test(line)) {
      blocks.push(block("paragraph", ""));
      continue;
    }
    // Notion property tables / HTML fragments: keep the readable text only.
    if (/^\|/.test(line)) {
      blocks.push(block("paragraph", line.replace(/^\||\|$/g, "").replace(/\s*\|\s*/g, " · ")));
      continue;
    }
    blocks.push(
      block(
        "paragraph",
        line
          .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
          .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1"),
      ),
    );
  }
  if (code) blocks.push(block("codeBlock", code.join("\n"), { language: "" }));
  if (blocks.length === 0) blocks.push(block("paragraph", ""));
  return blocks;
}

export function titleFromMarkdown(markdown: string, fallback: string): string {
  const match = markdown.match(/^#\s+(.+)$/m);
  return match ? match[1].trim() : fallback;
}
