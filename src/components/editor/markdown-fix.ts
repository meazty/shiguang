type InlineNode = {
  type?: string;
  text?: string;
  styles?: Record<string, unknown>;
  [key: string]: unknown;
};

type BlockLike = {
  type?: string;
  props?: Record<string, unknown>;
  content?: unknown;
  children?: BlockLike[];
  [key: string]: unknown;
};

function blockText(block: BlockLike): string {
  if (!Array.isArray(block.content)) return "";
  return block.content
    .map((node) => (typeof node?.text === "string" ? node.text : ""))
    .join("");
}

/** Drop the first `count` characters from the block's inline content. */
function stripPrefix(content: unknown, count: number): InlineNode[] {
  if (!Array.isArray(content)) return [];
  let remaining = count;
  const out: InlineNode[] = [];
  for (const raw of content) {
    const node = raw as InlineNode;
    if (remaining <= 0) {
      out.push(node);
      continue;
    }
    const text = typeof node.text === "string" ? node.text : "";
    if (text.length <= remaining) {
      remaining -= text.length;
      continue;
    }
    out.push({ ...node, text: text.slice(remaining) });
    remaining = 0;
  }
  return out;
}

function makeCodeBlock(language: string, lines: string[]): BlockLike {
  return {
    type: "codeBlock",
    props: { language: language || "text" },
    content: [{ type: "text", text: lines.join("\n"), styles: {} }],
    children: [],
  };
}

const MARKER =
  /^\s{0,3}(#{1,6}\s|[-*+]\s|\d+[.)]\s|>\s|```)/;

/**
 * BlockNote's Markdown converter occasionally leaves list markers, headings or
 * code fences as literal paragraph text (long Chinese documents are a known
 * trigger). Convert those leftovers into real blocks after parsing, including
 * paragraphs that contain a whole fenced block on separate lines.
 */
export function repairMarkdownBlocks(blocks: any[]): any[] {
  const out: any[] = [];
  let fence: { language: string; lines: string[] } | null = null;

  const closeFence = () => {
    if (!fence) return;
    out.push(makeCodeBlock(fence.language, fence.lines));
    fence = null;
  };

  const consume = (raw: any, block: BlockLike) => {
    const text = blockText(block);
    const trimmed = text.trimStart();
    const indent = text.length - trimmed.length;

    if (fence) {
      if (trimmed.startsWith("```")) closeFence();
      else fence.lines.push(text);
      return;
    }

    if (trimmed.startsWith("```")) {
      fence = { language: trimmed.slice(3).trim().split(/\s+/)[0] ?? "", lines: [] };
      return;
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (heading) {
      out.push({
        ...block,
        type: "heading",
        props: { ...(block.props ?? {}), level: heading[1].length },
        content: stripPrefix(block.content, indent + heading[1].length + 1),
      });
      return;
    }

    const task = /^[-*+]\s+\[([ xX])\]\s+/.exec(trimmed);
    if (task) {
      out.push({
        ...block,
        type: "checkListItem",
        props: { ...(block.props ?? {}), checked: task[1].toLowerCase() === "x" },
        content: stripPrefix(block.content, indent + task[0].length),
      });
      return;
    }

    const bullet = /^[-*+]\s+/.exec(trimmed);
    if (bullet) {
      out.push({
        ...block,
        type: "bulletListItem",
        content: stripPrefix(block.content, indent + bullet[0].length),
      });
      return;
    }

    const numbered = /^\d+[.)]\s+/.exec(trimmed);
    if (numbered) {
      out.push({
        ...block,
        type: "numberedListItem",
        content: stripPrefix(block.content, indent + numbered[0].length),
      });
      return;
    }

    const quote = /^>\s?/.exec(trimmed);
    if (quote) {
      out.push({
        ...block,
        type: "quote",
        content: stripPrefix(block.content, indent + quote[0].length),
      });
      return;
    }

    out.push(raw);
  };

  for (const raw of blocks) {
    const block = raw as BlockLike;

    if (block.type === "codeBlock") {
      // older repairs could swallow a whole fence into the language name
      const language = String(block.props?.language ?? "");
      if (language.includes("\n")) {
        const [firstLine, ...rest] = language.split(/\r?\n/);
        const body = rest.join("\n").replace(/```\s*$/, "").trimEnd();
        out.push({
          ...block,
          props: {
            ...(block.props ?? {}),
            language: firstLine.trim().split(/\s+/)[0] || "text",
          },
          content: body ? [{ type: "text", text: body, styles: {} }] : block.content,
        });
        continue;
      }
      const existing = blockText(block);
      const firstLine = existing.split(/\r?\n/)[0]?.trim();
      if (language && firstLine === language && existing.includes("\n")) {
        out.push({
          ...block,
          content: [
            {
              type: "text",
              text: existing.split(/\r?\n/).slice(1).join("\n"),
              styles: {},
            },
          ],
        });
        continue;
      }
      out.push(raw);
      continue;
    }

    if (block.type && block.type !== "paragraph") {
      out.push(raw);
      continue;
    }

    const text = blockText(block);
    if (text.includes("\n")) {
      const lines = text.split(/\r?\n/);
      if (lines.some((line) => MARKER.test(line) || line.startsWith("```"))) {
        for (const line of lines) {
          const synthetic: BlockLike = {
            ...block,
            content: [{ type: "text", text: line, styles: {} }],
          };
          consume(synthetic, synthetic);
        }
        continue;
      }
    }

    consume(raw, block);
  }

  closeFence();
  return out;
}
