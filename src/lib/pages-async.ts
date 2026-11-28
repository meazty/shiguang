import nodeCrypto from "node:crypto";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { newId, nowIso } from "@/lib/db";
import { cloneDatabase } from "@/lib/databases";
import type { Page } from "@/lib/types";

function parseTags(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string");
  if (typeof value !== "string") return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function asPage(row: Record<string, unknown>): Page {
  return {
    workspaceId: row.workspace_id ? String(row.workspace_id) : null,
    id: String(row.id),
    parentId: row.parent_id ? String(row.parent_id) : null,
    title: String(row.title ?? ""),
    icon: row.icon ? String(row.icon) : null,
    cover: row.cover ? String(row.cover) : null,
    coverY: Number(row.cover_y ?? 50),
    position: String(row.position ?? ""),
    pinned: Boolean(row.pinned),
    tags: parseTags(row.tags),
    locked: Boolean(row.locked),
    lockHint: row.lock_hint ? String(row.lock_hint) : null,
    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
    archivedAt: row.archived_at
      ? new Date(String(row.archived_at)).toISOString()
      : null,
  };
}

export async function asyncListPages(
  workspaceId?: string,
  includeArchived = false,
): Promise<Page[]> {
  const archived = includeArchived ? "" : "archived_at IS NULL AND ";
  const rows = await getAsyncDbAdapter().all<Record<string, unknown>>(
    workspaceId
      ? `SELECT * FROM pages WHERE ${archived}workspace_id = ? ORDER BY position ASC`
      : `SELECT * FROM pages WHERE ${archived}1 = 1 ORDER BY position ASC`,
    workspaceId ? [workspaceId] : [],
  );
  return rows.map(asPage);
}

export async function asyncGetPage(id: string): Promise<Page | null> {
  const row = await getAsyncDbAdapter().get<Record<string, unknown>>(
    "SELECT * FROM pages WHERE id = ?",
    [id],
  );
  return row ? asPage(row) : null;
}

export async function asyncGetDoc(pageId: string): Promise<string | null> {
  const row = await getAsyncDbAdapter().get<{ doc?: string }>(
    "SELECT doc FROM page_docs WHERE page_id = ?",
    [pageId],
  );
  return row?.doc ?? null;
}

export async function asyncCreatePage(input: {
  title?: string;
  parentId?: string | null;
  icon?: string | null;
  workspaceId?: string | null;
}): Promise<Page> {
  const db = getAsyncDbAdapter();
  const last = await db.get<{ position?: string }>(
    input.parentId
      ? "SELECT position FROM pages WHERE parent_id = ? ORDER BY position DESC LIMIT 1"
      : "SELECT position FROM pages WHERE parent_id IS NULL ORDER BY position DESC LIMIT 1",
    input.parentId ? [input.parentId] : [],
  );
  const position = String(
    Number.parseInt(last?.position ?? "0", 10) + 1000,
  ).padStart(8, "0");
  const id = newId();
  const now = nowIso();
  await db.run(
    `INSERT INTO pages (id, parent_id, title, icon, cover, position, pinned, created_at, updated_at, workspace_id)
     VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)`,
    [
      id,
      input.parentId ?? null,
      input.title ?? "",
      input.icon ?? null,
      position,
      0,
      now,
      now,
      input.workspaceId ?? null,
    ],
  );
  return (await asyncGetPage(id))!;
}
export async function asyncIsDescendantOf(
  pageId: string,
  candidateParentId: string,
): Promise<boolean> {
  const db = getAsyncDbAdapter();
  let cursor: string | null = candidateParentId;
  const seen = new Set<string>();
  while (cursor) {
    if (cursor === pageId) return true;
    if (seen.has(cursor)) return false;
    seen.add(cursor);
    const row: { parent_id?: string | null } | null = await db.get<{
      parent_id?: string | null;
    }>("SELECT parent_id FROM pages WHERE id = ?", [cursor]);
    cursor = row?.parent_id ?? null;
  }
  return false;
}

export async function asyncArchivePage(
  id: string,
  archived: boolean,
): Promise<void> {
  const db = getAsyncDbAdapter();
  const now = nowIso();
  if (archived) {
    await db.run(
      "UPDATE pages SET archived_at = ?, updated_at = ? WHERE id = ?",
      [now, now, id],
    );
  } else {
    await db.run(
      "UPDATE pages SET archived_at = NULL, updated_at = ? WHERE id = ?",
      [now, id],
    );
  }
}

export async function asyncPurgePage(id: string): Promise<void> {
  const db = getAsyncDbAdapter();
  const rows = await db.all<{ id: string }>(
    `WITH RECURSIVE subtree(id) AS (
       SELECT id FROM pages WHERE id = ?
       UNION ALL
       SELECT p.id FROM pages p JOIN subtree s ON p.parent_id = s.id
     )
     SELECT id FROM subtree`,
    [id],
  );
  for (const row of rows) {
    await db.run("DELETE FROM pages WHERE id = ?", [row.id]);
  }
}

export async function asyncUpdatePage(
  id: string,
  patch: {
    title?: string;
    icon?: string | null;
    cover?: string | null;
    coverY?: number;
    parentId?: string | null;
    pinned?: boolean;
    tags?: string[];
  },
): Promise<Page | null> {
  const db = getAsyncDbAdapter();
  const sets: string[] = [];
  const values: Array<string | number | boolean | null> = [];
  if (patch.title !== undefined) {
    sets.push("title = ?");
    values.push(patch.title);
  }
  if (patch.icon !== undefined) {
    sets.push("icon = ?");
    values.push(patch.icon);
  }
  if (patch.cover !== undefined) {
    sets.push("cover = ?");
    values.push(patch.cover);
  }
  if (patch.coverY !== undefined) {
    sets.push("cover_y = ?");
    values.push(Math.max(0, Math.min(100, Math.round(patch.coverY))));
  }
  if (patch.parentId !== undefined) {
    sets.push("parent_id = ?");
    values.push(patch.parentId);
  }
  if (patch.pinned !== undefined) {
    sets.push("pinned = ?");
    values.push(patch.pinned);
  }
  if (patch.tags !== undefined) {
    sets.push("tags = ?");
    values.push(JSON.stringify(patch.tags));
  }
  sets.push("updated_at = ?");
  values.push(nowIso());
  values.push(id);
  await db.run(`UPDATE pages SET ${sets.join(", ")} WHERE id = ?`, values);
  return asyncGetPage(id);
}
export async function asyncArchivePageTree(id: string): Promise<number> {
  const db = getAsyncDbAdapter();
  const rows = await db.all<{ id: string }>(
    `WITH RECURSIVE subtree(id) AS (
       SELECT id FROM pages WHERE id = ?
       UNION ALL
       SELECT p.id FROM pages p JOIN subtree s ON p.parent_id = s.id
     )
     SELECT id FROM subtree`,
    [id],
  );
  const now = nowIso();
  for (const row of rows) {
    await db.run(
      "UPDATE pages SET archived_at = ?, updated_at = ? WHERE id = ?",
      [now, now, row.id],
    );
  }
  return rows.length;
}
export async function asyncListVersions(pageId: string) {
  const rows = await getAsyncDbAdapter().all<Record<string, unknown>>(
    "SELECT id, page_id, created_at FROM page_versions WHERE page_id = ? ORDER BY created_at DESC",
    [pageId],
  );
  return rows.map((row) => ({
    id: String(row.id),
    pageId: String(row.page_id),
    createdAt: String(row.created_at),
  }));
}

export async function asyncGetVersionDoc(versionId: string) {
  const row = await getAsyncDbAdapter().get<{ page_id: string; doc: string }>(
    "SELECT page_id, doc FROM page_versions WHERE id = ?",
    [versionId],
  );
  return row ? { pageId: row.page_id, doc: row.doc } : null;
}

export async function asyncCreateVersion(
  pageId: string,
  docJson: string,
) {
  const db = getAsyncDbAdapter();
  const id = newId();
  const createdAt = nowIso();
  await db.run(
    "INSERT INTO page_versions (id, page_id, doc, created_at) VALUES (?, ?, ?, ?)",
    [id, pageId, docJson, createdAt],
  );
  await db.run(
    `DELETE FROM page_versions WHERE page_id = ? AND id NOT IN (
       SELECT id FROM page_versions WHERE page_id = ? ORDER BY created_at DESC LIMIT 50
     )`,
    [pageId, pageId],
  );
  return { id, pageId, createdAt };
}

export async function asyncRestoreVersion(
  pageId: string,
  versionId: string,
): Promise<string | null> {
  const version = await asyncGetVersionDoc(versionId);
  if (!version || version.pageId !== pageId) return null;
  const current = await asyncGetDoc(pageId);
  if (current) await asyncCreateVersion(pageId, current);
  await asyncSaveDocImport(pageId, version.doc);
  return version.doc;
}

async function asyncSaveDocImport(pageId: string, doc: string) {
  const { asyncSaveDoc } = await import("./pages-async-save");
  await asyncSaveDoc(pageId, doc);
}

export type AsyncShareSettings = {
  token: string;
  pageId: string;
  permission: "viewer" | "commenter";
  expiresAt: string | null;
  hasKey: boolean;
  createdAt: string;
};

function asShare(row: Record<string, unknown>): AsyncShareSettings {
  return {
    token: String(row.token),
    pageId: String(row.page_id),
    permission: row.permission === "commenter" ? "commenter" : "viewer",
    expiresAt: row.expires_at ? String(row.expires_at) : null,
    hasKey: Boolean(row.key_hash),
    createdAt: String(row.created_at),
  };
}

export async function asyncGetShareForPage(pageId: string) {
  const row = await getAsyncDbAdapter().get<Record<string, unknown>>(
    "SELECT * FROM page_shares WHERE page_id = ? LIMIT 1",
    [pageId],
  );
  return row ? asShare(row) : null;
}

export async function asyncUpsertShare(
  pageId: string,
  input: {
    permission?: "viewer" | "commenter";
    expiresAt?: string | null;
    accessKey?: string | null;
  },
) {
  const db = getAsyncDbAdapter();
  const existing = await asyncGetShareForPage(pageId);
  const permission = input.permission ?? existing?.permission ?? "viewer";
  const expiresAt =
    input.expiresAt !== undefined
      ? input.expiresAt
      : (existing?.expiresAt ?? null);
  if (!existing) {
    const token = nodeCrypto.randomUUID().replace(/-/g, "").slice(0, 16);
    const salt = input.accessKey
      ? nodeCrypto.randomBytes(16).toString("hex")
      : null;
    const hash = input.accessKey
      ? nodeCrypto.scryptSync(input.accessKey, salt!, 32).toString("hex")
      : null;
    await db.run(
      "INSERT INTO page_shares (token, page_id, role, permission, expires_at, key_salt, key_hash, created_at) VALUES (?, ?, 'viewer', ?, ?, ?, ?, ?)",
      [token, pageId, permission, expiresAt, salt, hash, nowIso()],
    );
  } else {
    const salt = input.accessKey
      ? nodeCrypto.randomBytes(16).toString("hex")
      : null;
    const hash = input.accessKey
      ? nodeCrypto.scryptSync(input.accessKey, salt!, 32).toString("hex")
      : null;
    await db.run(
      `UPDATE page_shares SET permission = ?, expires_at = ?,
       key_salt = COALESCE(?, key_salt), key_hash = COALESCE(?, key_hash) WHERE page_id = ?`,
      [permission, expiresAt, salt, hash, pageId],
    );
  }
  return asyncGetShareForPage(pageId);
}

export async function asyncRevokeShare(pageId: string): Promise<void> {
  await getAsyncDbAdapter().run("DELETE FROM page_shares WHERE page_id = ?", [
    pageId,
  ]);
}

export async function asyncDuplicatePage(id: string): Promise<Page | null> {
  const source = await asyncGetPage(id);
  if (!source) return null;
  const db = getAsyncDbAdapter();
  const copyId = newId();
  const now = nowIso();
  const last = await db.get<{ position?: string }>(
    source.parentId
      ? "SELECT position FROM pages WHERE parent_id = ? ORDER BY position DESC LIMIT 1"
      : "SELECT position FROM pages WHERE parent_id IS NULL ORDER BY position DESC LIMIT 1",
    source.parentId ? [source.parentId] : [],
  );
  const position = String(
    Number.parseInt(last?.position ?? "0", 10) + 1000,
  ).padStart(8, "0");
  await db.run(
    `INSERT INTO pages (id, parent_id, title, icon, cover, cover_y, position, pinned, tags, created_at, updated_at, workspace_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
    [
      copyId,
      source.parentId,
      source.title.trim() ? `${source.title.trim()} 副本` : "未命名 副本",
      source.icon,
      source.cover,
      source.coverY,
      position,
      JSON.stringify(source.tags),
      now,
      now,
      source.workspaceId,
    ],
  );
  const doc = await asyncGetDoc(id);
  if (doc) {
    let nextDoc = doc;
    try {
      const parsed = JSON.parse(doc) as unknown;
      const clones = new Map<string, string>();
      const walk = async (items: unknown): Promise<void> => {
        if (!Array.isArray(items)) return;
        for (const raw of items) {
          if (!raw || typeof raw !== "object") continue;
          const record = raw as Record<string, unknown>;
          const props = (record.props ?? {}) as Record<string, unknown>;
          if (record.type === "database" && typeof props.databaseId === "string") {
            let nextId = clones.get(props.databaseId);
            if (!nextId) {
              nextId =
                (await cloneDatabase(props.databaseId, copyId)) ??
                props.databaseId;
              clones.set(props.databaseId, nextId);
            }
            record.props = { ...props, databaseId: nextId };
          }
          await walk(record.children);
        }
      };
      await walk(parsed);
      nextDoc = JSON.stringify(parsed);
    } catch {
      /* keep the original document */
    }
    await db.run(
      "INSERT INTO page_docs (page_id, doc, updated_at) VALUES (?, ?, ?)",
      [copyId, nextDoc, now],
    );
  }
  return asyncGetPage(copyId);
}