import { normalizeTimestamp, nowIso } from "./db";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { databaseProvider } from "./database-config";
import { mergeDocs } from "./doc-merge";
import { logAudit } from "./audit";
import { asyncRebuildLinks } from "./pages-async";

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

export type SaveDocOptions = {
  /** Version the client based its edit on (the last doc `updatedAt` it saw). */
  baseUpdatedAt?: string | null;
  /** Skip the version check and overwrite the server copy. */
  force?: boolean;
  /** Username recorded in the audit trail. */
  actor?: string;
};

const SAVE_AUDIT_WINDOW_MS = 5 * 60_000;

export type SaveDocResult =
  | { ok: true; savedAt: string }
  | { ok: false; conflict: true; currentUpdatedAt: string | null };

export type MergeDocResult =
  | { ok: true; savedAt: string; doc: string; conflicts: string[] }
  | { ok: false; conflict: true; currentUpdatedAt: string | null };

/**
 * 保存冲突时以 baseDoc 为基线做三方合并；写回前把当前服务端文档存入版本历史，
 * 同块冲突保留本地版本也不丢远端内容。
 */
export async function asyncMergeDoc(
  pageId: string,
  input: { base: unknown; local: unknown; expectedUpdatedAt: string | null },
  actor?: string,
): Promise<MergeDocResult> {
  if (!Array.isArray(input.base) || !Array.isArray(input.local)) {
    return { ok: false, conflict: true, currentUpdatedAt: input.expectedUpdatedAt };
  }
  const db = getAsyncDbAdapter();
  const current = await db.get<{ doc?: string; updated_at?: unknown }>(
    "SELECT doc, updated_at FROM page_docs WHERE page_id = ?",
    [pageId],
  );
  const currentAt = normalizeTimestamp(current?.updated_at);
  if (
    input.expectedUpdatedAt === null ||
    currentAt !== input.expectedUpdatedAt
  ) {
    return { ok: false, conflict: true, currentUpdatedAt: currentAt };
  }
  let remote: unknown[] = [];
  try {
    const parsed = JSON.parse(current?.doc ?? "[]") as unknown;
    if (Array.isArray(parsed)) remote = parsed;
  } catch {
    return { ok: false, conflict: true, currentUpdatedAt: currentAt };
  }
  const merged = mergeDocs(input.base, input.local, remote);
  const mergedJson = JSON.stringify(merged.blocks);
  const now = nowIso();
  const outcome = await db.transaction(async (tx) => {
    const live = await tx.get<{ updated_at?: unknown }>(
      "SELECT updated_at FROM page_docs WHERE page_id = ?",
      [pageId],
    );
    if (normalizeTimestamp(live?.updated_at) !== currentAt) {
      return { conflict: true as const };
    }
    const versionId = crypto.randomUUID();
    await tx.run(
      "INSERT INTO page_versions (id, page_id, doc, created_at) VALUES (?, ?, ?, ?)",
      [versionId, pageId, current?.doc ?? "[]", now],
    );
    await tx.run(
      `DELETE FROM page_versions WHERE page_id = ? AND id NOT IN (
         SELECT id FROM page_versions WHERE page_id = ? ORDER BY created_at DESC LIMIT 50
       )`,
      [pageId, pageId],
    );
    await tx.run(
      "INSERT INTO page_docs (page_id, doc, updated_at) VALUES (?, ?, ?) ON CONFLICT(page_id) DO UPDATE SET doc = excluded.doc, updated_at = excluded.updated_at",
      [pageId, mergedJson, now],
    );
    await tx.run("UPDATE pages SET updated_at = ? WHERE id = ?", [now, pageId]);
    return { conflict: false as const };
  });
  if (outcome.conflict) {
    return { ok: false, conflict: true, currentUpdatedAt: currentAt };
  }
  const page = await db.get<{ title?: string }>(
    "SELECT title FROM pages WHERE id = ?",
    [pageId],
  );
  await indexSearch(pageId, page?.title ?? "", docText(mergedJson));
  await asyncRebuildLinks(pageId, mergedJson);
  await logAudit({
    action: "page.merge",
    target: pageId,
    detail: page?.title?.trim() || "未命名页面",
    actor,
    dedupeMs: SAVE_AUDIT_WINDOW_MS,
  });
  return { ok: true, savedAt: now, doc: mergedJson, conflicts: merged.conflicts };
}

export async function asyncSaveDoc(
  pageId: string,
  docJson: string,
  options: SaveDocOptions = {},
): Promise<SaveDocResult> {
  const db = getAsyncDbAdapter();
  const now = nowIso();
  const base = options.baseUpdatedAt ?? null;
  const check = base !== null && !options.force;
  const outcome = await db.transaction(async (tx) => {
    if (check) {
      const current = await tx.get<{ updated_at?: unknown }>(
        "SELECT updated_at FROM page_docs WHERE page_id = ?",
        [pageId],
      );
      const currentAt = normalizeTimestamp(current?.updated_at);
      if (currentAt !== base) {
        return { conflict: true as const, currentUpdatedAt: currentAt };
      }
    }
    await tx.run(
      "INSERT INTO page_docs (page_id, doc, updated_at) VALUES (?, ?, ?) ON CONFLICT(page_id) DO UPDATE SET doc = excluded.doc, updated_at = excluded.updated_at",
      [pageId, docJson, now],
    );
    await tx.run("UPDATE pages SET updated_at = ? WHERE id = ?", [now, pageId]);
    return { conflict: false as const };
  });
  if (outcome.conflict) {
    return {
      ok: false,
      conflict: true,
      currentUpdatedAt: outcome.currentUpdatedAt,
    };
  }
  const page = await db.get<{ title?: string }>(
    "SELECT title FROM pages WHERE id = ?",
    [pageId],
  );
  await indexSearch(pageId, page?.title ?? "", docText(docJson));
  await asyncRebuildLinks(pageId, docJson);
  await logAudit({
    action: "page.save",
    target: pageId,
    detail: page?.title?.trim() || "未命名页面",
    actor: options.actor,
    dedupeMs: SAVE_AUDIT_WINDOW_MS,
  });
  await snapshot(pageId, docJson);
  return { ok: true, savedAt: now };
}
