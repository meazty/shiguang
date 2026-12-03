/** Plain text extraction and snippet helpers shared by every search backend. */

export function docText(value: unknown): string {
  const parts: string[] = [];
  const walk = (node: unknown) => {
    if (!node) return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (typeof node !== "object") return;
    const record = node as {
      text?: unknown;
      content?: unknown;
      children?: unknown;
      cells?: unknown;
    };
    if (typeof record.text === "string") parts.push(record.text);
    if (Array.isArray(record.content)) record.content.forEach(walk);
    else if (record.content && typeof record.content === "object") {
      const rows = (record.content as { rows?: unknown }).rows;
      if (Array.isArray(rows)) rows.forEach(walk);
    }
    if (Array.isArray(record.cells)) record.cells.forEach(walk);
    if (Array.isArray(record.children)) record.children.forEach(walk);
  };
  walk(value);
  return parts.join(" ");
}

export function buildSnippet(
  text: string,
  query: string,
  radius = 40,
): string | null {
  const index = text.toLowerCase().indexOf(query.toLowerCase());
  if (index < 0) return null;
  const start = Math.max(0, index - radius);
  const end = Math.min(text.length, index + query.length + radius);
  const body = text.slice(start, end).replace(/\s+/g, " ").trim();
  return `${start > 0 ? "…" : ""}${body}${end < text.length ? "…" : ""}`;
}

export function findMatchBlockId(blocks: unknown, query: string): string | null {
  if (!Array.isArray(blocks)) return null;
  for (const raw of blocks) {
    if (!raw || typeof raw !== "object") continue;
    const block = raw as { id?: string; content?: unknown; children?: unknown };
    const text = docText(block.content);
    if (block.id && text.toLowerCase().includes(query.toLowerCase())) {
      return block.id;
    }
    const child = findMatchBlockId(block.children, query);
    if (child) return child;
  }
  return null;
}

export function collectText(node: unknown, out: string[]) {
  if (!node) return;
  if (Array.isArray(node)) {
    node.forEach((child) => collectText(child, out));
    return;
  }
  if (typeof node !== "object") return;
  const n = node as {
    text?: unknown;
    content?: unknown;
    children?: unknown;
  };
  if (typeof n.text === "string") out.push(n.text);
  if (Array.isArray(n.content)) n.content.forEach((c) => collectText(c, out));
  if (Array.isArray(n.children)) n.children.forEach((c) => collectText(c, out));
}

export function collectPageLinkIds(node: unknown, out: Set<string>) {
  if (!node) return;
  if (Array.isArray(node)) {
    node.forEach((child) => collectPageLinkIds(child, out));
    return;
  }
  if (typeof node !== "object") return;
  const n = node as {
    type?: unknown;
    props?: Record<string, unknown>;
    content?: unknown;
    children?: unknown;
  };
  if (n.type === "pageLink" && typeof n.props?.pageId === "string") {
    out.add(n.props.pageId);
  }
  if (Array.isArray(n.content)) {
    n.content.forEach((c) => collectPageLinkIds(c, out));
  }
  if (Array.isArray(n.children)) {
    n.children.forEach((c) => collectPageLinkIds(c, out));
  }
}

export function docTextOfJson(raw: unknown): string {
  if (typeof raw !== "string" || !raw) return "";
  try {
    return docText(JSON.parse(raw));
  } catch {
    return "";
  }
}
