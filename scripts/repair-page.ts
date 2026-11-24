import { repairMarkdownBlocks } from "../src/components/editor/markdown-fix.ts";

const base = process.env.BASE_URL ?? "http://localhost:3210";
const pageId = "a0fc1b49-9c9c-47b3-b122-da66328a15a1";

type Block = {
  type?: string;
  props?: Record<string, unknown>;
  content?: unknown;
  children?: Block[];
  [key: string]: unknown;
};

const data = await (await fetch(`${base}/api/pages/${pageId}/doc`)).json();
const doc = JSON.parse(data.doc) as Block[];

function textOf(block: Block): string {
  if (!Array.isArray(block.content)) return "";
  return block.content
    .map((node: { text?: string }) => node.text ?? "")
    .join("");
}

function countLeftovers(blocks: Block[], depth = 0, out = { paragraphs: 0, fences: 0, total: 0 }) {
  for (const block of blocks) {
    out.total += 1;
    if (block.type === "paragraph") {
      const text = textOf(block).trimStart();
      if (/^[-*+]\s/.test(text) || /^\d+[.)]\s/.test(text) || /^#{1,6}\s/.test(text) || /^>\s?/.test(text)) {
        out.paragraphs += 1;
      }
      if (text.startsWith("```")) out.fences += 1;
    }
    if (block.children?.length) countLeftovers(block.children, depth + 1, out);
  }
  return out;
}

function repairTree(blocks: Block[]): Block[] {
  const withChildren = blocks.map((block) => ({
    ...block,
    children: block.children?.length ? repairTree(block.children) : block.children,
  }));
  return repairMarkdownBlocks(withChildren as never) as Block[];
}

const before = countLeftovers(doc);
const repaired = repairTree(doc);
const after = countLeftovers(repaired);

console.log("before:", JSON.stringify(before));
console.log("after:", JSON.stringify(after));

const response = await fetch(`${base}/api/pages/${pageId}/doc`, {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ doc: repaired }),
});
console.log("saved:", response.status);

const verify = await (await fetch(`${base}/api/pages/${pageId}/doc`)).json();
const saved = JSON.parse(verify.doc) as Block[];
const flat: Block[] = [];
(function walk(list: Block[]) {
  for (const block of list) {
    flat.push(block);
    if (block.children?.length) walk(block.children);
  }
})(saved);

const kinds: Record<string, number> = {};
for (const block of flat) kinds[block.type ?? "?"] = (kinds[block.type ?? "?"] ?? 0) + 1;
console.log("saved block types:", JSON.stringify(kinds));
console.log("literal leftovers:", JSON.stringify(countLeftovers(saved)));
