type InlineNode = {
  type?: string;
  text?: string;
  content?: InlineNode[];
  props?: { title?: string };
};

type DocBlock = {
  type?: string;
  props?: Record<string, unknown>;
  content?: InlineNode[];
  children?: DocBlock[];
};

export type DiffLine = {
  kind: "same" | "add" | "remove";
  text: string;
};

function inlineText(nodes: InlineNode[] | undefined): string {
  if (!nodes) return "";
  return nodes
    .map((node) => {
      if (node.type === "pageLink") return `[[${node.props?.title ?? "页面"}]]`;
      if (node.type === "link") return inlineText(node.content);
      return node.text ?? inlineText(node.content);
    })
    .join("");
}

function blockLabel(block: DocBlock): string {
  const props = block.props ?? {};
  const text = inlineText(block.content).trim();
  switch (block.type) {
    case "heading":
      return `${"#".repeat(Number(props.level ?? 1))} ${text || "标题"}`;
    case "bulletListItem":
      return `• ${text}`;
    case "numberedListItem":
      return `1. ${text}`;
    case "checkListItem":
      return `${props.checked ? "☑" : "☐"} ${text}`;
    case "quote":
      return `> ${text}`;
    case "codeBlock":
      return text || "[代码块]";
    case "image":
      return `[图片] ${text}`.trim();
    case "video":
      return `[视频] ${text}`.trim();
    case "audio":
      return `[音频] ${text}`.trim();
    case "file":
      return `[文件] ${text}`.trim();
    case "table":
      return "[表格]";
    case "divider":
      return "———";
    case "callout":
      return `▣ ${text}`;
    case "toggleListItem":
      return `▸ ${text}`;
    default:
      return text || `[${block.type ?? "块"}]`;
  }
}

function flatten(blocks: DocBlock[], depth = 0): string[] {
  const lines: string[] = [];
  for (const block of blocks) {
    lines.push(`${"  ".repeat(depth)}${blockLabel(block)}`);
    if (block.children?.length) {
      lines.push(...flatten(block.children, depth + 1));
    }
  }
  return lines;
}

function parseLines(doc: string): string[] {
  try {
    const parsed = JSON.parse(doc);
    return Array.isArray(parsed) ? flatten(parsed as DocBlock[]) : [];
  } catch {
    return [];
  }
}

export function diffDocs(previousDoc: string, currentDoc: string): DiffLine[] {
  const previous = parseLines(previousDoc);
  const current = parseLines(currentDoc);

  // Keep the table bounded for very large pages; equal-length index diffs
  // still give a useful result without risking a huge allocation.
  if (previous.length > 600 || current.length > 600) {
    const length = Math.max(previous.length, current.length);
    return Array.from({ length }, (_, index) => {
      const before = previous[index];
      const after = current[index];
      if (before === after) {
        return { kind: "same" as const, text: after ?? "" };
      }
      if (before === undefined) {
        return { kind: "add" as const, text: after ?? "" };
      }
      if (after === undefined) {
        return { kind: "remove" as const, text: before };
      }
      return { kind: "same" as const, text: after };
    });
  }

  const rows = previous.length + 1;
  const cols = current.length + 1;
  const dp: number[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => 0),
  );
  for (let i = previous.length - 1; i >= 0; i -= 1) {
    for (let j = current.length - 1; j >= 0; j -= 1) {
      dp[i][j] =
        previous[i] === current[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < previous.length && j < current.length) {
    if (previous[i] === current[j]) {
      lines.push({ kind: "same", text: current[j] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ kind: "remove", text: previous[i] });
      i += 1;
    } else {
      lines.push({ kind: "add", text: current[j] });
      j += 1;
    }
  }
  while (i < previous.length) {
    lines.push({ kind: "remove", text: previous[i] });
    i += 1;
  }
  while (j < current.length) {
    lines.push({ kind: "add", text: current[j] });
    j += 1;
  }
  return lines;
}

export function diffStats(lines: DiffLine[]): {
  added: number;
  removed: number;
} {
  return {
    added: lines.filter((line) => line.kind === "add").length,
    removed: lines.filter((line) => line.kind === "remove").length,
  };
}
