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

/**
 * BlockNote's Markdown converter occasionally leaves list markers, headings or
 * code fences as literal paragraph text (long Chinese documents are a known
 * trigger). Convert those leftovers into real blocks after parsing.
 */
export function repairMarkdownBlocks(blocks: any[]): any[] {
  const out: any[] = [];
  let fence: { language: string; lines: string[] } | null = null;

  const closeFence = () => {
    if (!fence) return;
    out.push(makeCodeBlock(fence.language, fence.lines));
    fence = null;
  };

  for (const raw of blocks) {
    const block = raw as BlockLike;
    // only plain paragraphs can still carry literal Markdown markers
    if (block.type && block.type !== "paragraph") {
      out.push(raw);
      continue;
    }
    const text = blockText(block);
    const trimmed = text.trimStart();
    const indent = text.length - trimmed.length;

    if (fence) {
      if (trimmed.startsWith("```")) closeFence();
      else fence.lines.push(text);
      continue;
    }

    if (trimmed.startsWith("```")) {
      fence = { language: trimmed.slice(3).trim(), lines: [] };
      continue;
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (heading) {
      out.push({
        ...block,
        type: "heading",
        props: { ...(block.props ?? {}), level: heading[1].length },
        content: stripPrefix(block.content, indent + heading[1].length + 1),
      });
      continue;
    }

    const task = /^[-*+]\s+\[([ xX])\]\s+/.exec(trimmed);
    if (task) {
      out.push({
        ...block,
        type: "checkListItem",
        props: { ...(block.props ?? {}), checked: task[1].toLowerCase() === "x" },
        content: stripPrefix(block.content, indent + task[0].length),
      });
      continue;
    }

    const bullet = /^[-*+]\s+/.exec(trimmed);
    if (bullet) {
      out.push({
        ...block,
        type: "bulletListItem",
        content: stripPrefix(block.content, indent + bullet[0].length),
      });
      continue;
    }

    const numbered = /^\d+[.)]\s+/.exec(trimmed);
    if (numbered) {
      out.push({
        ...block,
        type: "numberedListItem",
        content: stripPrefix(block.content, indent + numbered[0].length),
      });
      continue;
    }

    const quote = /^>\s?/.exec(trimmed);
    if (quote) {
      out.push({
        ...block,
        type: "quote",
        content: stripPrefix(block.content, indent + quote[0].length),
      });
      continue;
    }

    out.push(raw);
  }

  closeFence();
  return out;
}
