type InlineNode = {
  type?: string;
  text?: string;
  href?: string;
  styles?: Record<string, boolean | string>;
  props?: Record<string, unknown>;
  content?: InlineNode[];
};

type BlockNode = {
  type?: string;
  props?: Record<string, unknown>;
  content?: InlineNode[] | string;
  children?: BlockNode[];
};

function inlineToMarkdown(content: InlineNode[] | string | undefined): string {
  if (!content) return "";
  if (typeof content === "string") return content;
  return content
    .map((node) => {
      if (node.type === "pageLink") {
        return `[[${String(node.props?.title ?? "未命名")}]]`;
      }
      if (node.type === "link") {
        const text = inlineToMarkdown(node.content) || node.href || "";
        return `[${text}](${node.href ?? ""})`;
      }
      if (typeof node.text !== "string") {
        return inlineToMarkdown(node.content);
      }
      let text = node.text;
      const styles = node.styles ?? {};
      if (styles.code) text = `\`${text}\``;
      if (styles.bold) text = `**${text}**`;
      if (styles.italic) text = `*${text}*`;
      if (styles.strike) text = `~~${text}~~`;
      return text;
    })
    .join("");
}

function blockToMarkdown(block: BlockNode, indent = ""): string {
  const text = inlineToMarkdown(block.content);
  const props = block.props ?? {};
  const lines: string[] = [];

  switch (block.type) {
    case "heading": {
      const level = Number(props.level ?? 1);
      lines.push(`${indent}${"#".repeat(level)} ${text}`);
      break;
    }
    case "bulletListItem":
      lines.push(`${indent}- ${text}`);
      break;
    case "numberedListItem":
      lines.push(`${indent}1. ${text}`);
      break;
    case "checkListItem":
      lines.push(`${indent}- [${props.checked ? "x" : " "}] ${text}`);
      break;
    case "quote":
      lines.push(`${indent}> ${text}`);
      break;
    case "codeBlock": {
      const language = String(props.language ?? "");
      lines.push(`${indent}\`\`\`${language}\n${text}\n${indent}\`\`\``);
      break;
    }
    case "mermaid": {
      const code = String(props.code ?? "");
      if (code.trim()) lines.push(`${indent}\`\`\`mermaid\n${code}\n${indent}\`\`\``);
      break;
    }
    case "divider":
      lines.push(`${indent}---`);
      break;
    case "table": {
      const rows = (props as { rows?: unknown }).rows;
      void rows;
      lines.push(`${indent}${text}`);
      break;
    }
    case "image": {
      const url = String(props.url ?? "");
      const caption = String(props.caption ?? "");
      if (url) lines.push(`${indent}![${caption}](${url})`);
      break;
    }
    default:
      lines.push(`${indent}${text}`);
  }

  if (block.children?.length) {
    for (const child of block.children) {
      lines.push(blockToMarkdown(child, `${indent}  `));
    }
  }

  return lines.filter((line) => line.trim() !== "" || line === "").join("\n");
}

export function blocksToMarkdown(blocks: unknown): string {
  if (!Array.isArray(blocks)) return "";
  return (blocks as BlockNode[])
    .map((block) => blockToMarkdown(block))
    .join("\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function downloadMarkdown(title: string, markdown: string): void {
  const safeTitle = (title.trim() || "未命名").replace(/[\\/:*?"<>|]/g, "-");
  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${safeTitle}.md`;
  link.click();
  URL.revokeObjectURL(url);
}
