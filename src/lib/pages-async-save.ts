import { nowIso } from "./db";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { databaseProvider } from "./database-config";
import { logAudit } from "./audit";

function textOf(content: unknown): string {
  if (!Array.isArray(content)) return "";
  return content
    .map((node) => {
      if (!node || typeof node !== "object") return "";
      const item = node as { text?: string; content?: unknown };
      return `${item.text ?? ""}${textOf(item.content)}`;
    })
    .join(" ");
}

function docText(docJson: string): string {
  try {
    const blocks = JSON.parse(docJson) as unknown;
    const parts: string[] = [];
    const walk = (items: unknown) => {
      if (!Array.isArray(items)) return;
      for (const raw of items) {
        if (!raw || typeof raw !== "object") continue;
        const block = raw as {
          content?: unknown;
          children?: unknown;
          props?: { rows?: unknown };
        };
        const text = textOf(block.content).trim();
        if (text) parts.push(text);
        if (block.props?.rows) parts.push(textOf(block.props.rows));
        walk(block.children);
      }
    };
    walk(blocks);
    return parts.join("\n");
  } catch {
    return "";
  }
}

async function indexSearch(pageId: string, title: string, body: string) {
  const db = getAsyncDbAdapter();
  if (databaseProvider() === "postgres") {
    await db.run(
      `INSERT INTO page_search (page_id, title, body) VALUES (?, ?, ?)
       ON CONFLICT (page_id) DO UPDATE SET title = excluded.title, body = excluded.body`,
      [pageId, title, body],
    );
    return;
  }
  await db.run("DELETE FROM page_fts WHERE page_id = ?", [pageId]);
  await db.run("INSERT INTO page_fts (page_id, title, body) VALUES (?, ?, ?)", [
    pageId,
    title,
    body,
  ]);
}

async function snapshot(pageId: string, docJson: string) {
  const db = getAsyncDbAdapter();
  const last = await db.get<{ created_at: string }>(
    "SELECT created_at FROM page_versions WHERE page_id = ? ORDER BY created_at DESC LIMIT 1",
    [pageId],
  );
  if (last && Date.now() - new Date(last.created_at).getTime() < 15 * 60_000) {
    return;
  }
  const id = crypto.randomUUID();
  await db.run(
    "INSERT INTO page_versions (id, page_id, doc, created_at) VALUES (?, ?, ?, ?)",
    [id, pageId, docJson, nowIso()],
  );
  await db.run(
    `DELETE FROM page_versions WHERE page_id = ? AND id NOT IN (
       SELECT id FROM page_versions WHERE page_id = ? ORDER BY created_at DESC LIMIT 50
     )`,
    [pageId, pageId],
  );
}

export async function asyncSaveDoc(
  pageId: string,
  docJson: string,
): Promise<void> {
  const db = getAsyncDbAdapter();
  const now = nowIso();
  await db.transaction(async (tx) => {
    await tx.run(
      "INSERT INTO page_docs (page_id, doc, updated_at) VALUES (?, ?, ?) ON CONFLICT(page_id) DO UPDATE SET doc = excluded.doc, updated_at = excluded.updated_at",
      [pageId, docJson, now],
    );
    await tx.run("UPDATE pages SET updated_at = ? WHERE id = ?", [now, pageId]);
  });
  const page = await db.get<{ title?: string }>(
    "SELECT title FROM pages WHERE id = ?",
    [pageId],
  );
  await indexSearch(pageId, page?.title ?? "", docText(docJson));
  logAudit({ action: "page.save", target: pageId });
  await snapshot(pageId, docJson);
}
