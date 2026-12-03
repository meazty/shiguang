import nodeCrypto from "node:crypto";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { newId, normalizeTimestamp, nowIso } from "@/lib/db";
import { cloneDatabase } from "@/lib/databases";
import { collectPageLinkIds, collectText } from "@/lib/search-text";
import type { Backlink, Page } from "@/lib/types";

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

export async function asyncListPagesForWorkspaces(
  workspaceIds: string[],
  includeArchived = false,
): Promise<Page[]> {
  if (workspaceIds.length === 0) return [];
  const archived = includeArchived ? "" : "archived_at IS NULL AND ";
  const placeholders = workspaceIds.map(() => "?").join(", ");
  const rows = await getAsyncDbAdapter().all<Record<string, unknown>>(
    `SELECT * FROM pages WHERE ${archived}workspace_id IN (${placeholders}) ORDER BY position ASC`,
    workspaceIds,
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

/** Ancestor pages of `pageId` from `rootId` down to its parent (root included). */
export async function asyncPageAncestorChain(
  rootId: string,
  pageId: string,
): Promise<Page[]> {
  if (pageId === rootId) return [];
  const chain: Page[] = [];
  let cursor: string | null = (await asyncGetPage(pageId))?.parentId ?? null;
  const seen = new Set<string>();
  while (cursor && !seen.has(cursor)) {
    seen.add(cursor);
    const page = await asyncGetPage(cursor);
    if (!page) return [];
    chain.push(page);
    if (page.id === rootId) {
      chain.reverse();
      return chain;
    }
    cursor = page.parentId ?? null;
  }
  return [];
}

/** Direct, non-archived children of a page in display order. */
export async function asyncListChildPages(parentId: string): Promise<Page[]> {
  const rows = await getAsyncDbAdapter().all<Record<string, unknown>>(
    "SELECT * FROM pages WHERE parent_id = ? AND archived_at IS NULL ORDER BY position ASC, created_at ASC",
    [parentId],
  );
  return rows.map(asPage);
}

/** True when `pageId` is `ancestorId` itself or one of its descendants. */
export async function asyncPageIsWithin(
  ancestorId: string,
  pageId: string,
): Promise<boolean> {
  let cursor: string | null = pageId;
  const seen = new Set<string>();
  while (cursor && !seen.has(cursor)) {
    if (cursor === ancestorId) return true;
    seen.add(cursor);
    const page = await asyncGetPage(cursor);
    cursor = page?.parentId ?? null;
  }
  return false;
}

export async function asyncGetDoc(pageId: string): Promise<string | null> {
  const row = await getAsyncDbAdapter().get<{ doc?: string }>(
    "SELECT doc FROM page_docs WHERE page_id = ?",
    [pageId],
  );
  return row?.doc ?? null;
}

export async function asyncGetDocUpdatedAt(
  pageId: string,
): Promise<string | null> {
  const row = await getAsyncDbAdapter().get<{ updated_at?: unknown }>(
    "SELECT updated_at FROM page_docs WHERE page_id = ?",
    [pageId],
  );
  return normalizeTimestamp(row?.updated_at);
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
  let workspaceId = input.workspaceId ?? null;
  if (!workspaceId && input.parentId) {
    const parent = await db.get<{ workspace_id?: string | null }>(
      "SELECT workspace_id FROM pages WHERE id = ?",
      [input.parentId],
    );
    workspaceId = parent?.workspace_id ?? null;
  }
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
      workspaceId,
    ],
  );
  return (await asyncGetPage(id))!;
}

export async function asyncGetOrCreateDaily(
  dateKey: string,
  workspaceId: string | null = null,
): Promise<Page> {
  const db = getAsyncDbAdapter();
  const parent = await db.get<Record<string, unknown>>(
    workspaceId
      ? "SELECT * FROM pages WHERE lower(title) = '日记' AND archived_at IS NULL AND workspace_id = ? LIMIT 1"
      : "SELECT * FROM pages WHERE lower(title) = '日记' AND archived_at IS NULL AND workspace_id IS NULL LIMIT 1",
    workspaceId ? [workspaceId] : [],
  );
  const parentPage = parent
    ? asPage(parent)
    : await asyncCreatePage({ title: "日记", icon: "📅", workspaceId });
  const existing = await db.get<Record<string, unknown>>(
    "SELECT * FROM pages WHERE parent_id = ? AND title = ? AND archived_at IS NULL LIMIT 1",
    [parentPage.id, dateKey],
  );
  if (existing) return asPage(existing);
  return asyncCreatePage({
    title: dateKey,
    parentId: parentPage.id,
    icon: "📅",
    workspaceId,
  });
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
  const now = nowIso();
  for (const row of rows) {
    const synced = await db.get<{ found: number }>(
      "SELECT 1 AS found FROM sync_state WHERE page_id = ?",
      [row.id],
    );
    if (synced) {
      await db.run(
        `INSERT INTO sync_tombstones (page_id, deleted_at, pushed_at) VALUES (?, ?, NULL)
         ON CONFLICT (page_id) DO UPDATE SET deleted_at = excluded.deleted_at, pushed_at = NULL`,
        [row.id, now],
      );
      await db.run("DELETE FROM sync_state WHERE page_id = ?", [row.id]);
    }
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
    createdAt: new Date(String(row.created_at)).toISOString(),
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
    expiresAt: row.expires_at
      ? new Date(String(row.expires_at)).toISOString()
      : null,
    hasKey: Boolean(row.key_hash),
    createdAt: new Date(String(row.created_at)).toISOString(),
  };
}

export async function asyncListSharesForPage(
  pageId: string,
): Promise<AsyncShareSettings[]> {
  const rows = await getAsyncDbAdapter().all<Record<string, unknown>>(
    "SELECT * FROM page_shares WHERE page_id = ? ORDER BY created_at ASC",
    [pageId],
  );
  return rows.map(asShare);
}

export async function asyncGetShareByToken(token: string) {
  const row = await getAsyncDbAdapter().get<Record<string, unknown>>(
    "SELECT * FROM page_shares WHERE token = ?",
    [token],
  );
  return row ? asShare(row) : null;
}

export function shareCookieName(token: string): string {
  return `sg_share_${token}`;
}

export async function asyncShareCookieValue(token: string): Promise<string> {
  const row = await getAsyncDbAdapter().get<{ key_hash?: string | null }>(
    "SELECT key_hash FROM page_shares WHERE token = ?",
    [token],
  );
  return nodeCrypto
    .createHash("sha256")
    .update(`${token}:${row?.key_hash ?? ""}`)
    .digest("hex");
}

export async function asyncVerifyShareKey(
  token: string,
  key: string,
): Promise<boolean> {
  const row = await getAsyncDbAdapter().get<{
    key_salt?: string | null;
    key_hash?: string | null;
  }>("SELECT key_salt, key_hash FROM page_shares WHERE token = ?", [token]);
  if (!row?.key_salt || !row.key_hash) return false;
  const actual = nodeCrypto.scryptSync(key, row.key_salt, 32).toString("hex");
  const expected = Buffer.from(row.key_hash, "hex");
  const candidate = Buffer.from(actual, "hex");
  return (
    expected.length === candidate.length &&
    nodeCrypto.timingSafeEqual(expected, candidate)
  );
}

type ShareInput = {
  permission?: "viewer" | "commenter";
  expiresAt?: string | null;
  accessKey?: string | null;
};

function shareKeyFields(accessKey?: string | null) {
  if (!accessKey) return { salt: null as string | null, hash: null as string | null };
  const salt = nodeCrypto.randomBytes(16).toString("hex");
  const hash = nodeCrypto.scryptSync(accessKey, salt, 32).toString("hex");
  return { salt, hash };
}

export async function asyncCreateShare(
  pageId: string,
  input: ShareInput,
): Promise<AsyncShareSettings | null> {
  const db = getAsyncDbAdapter();
  const token = nodeCrypto.randomUUID().replace(/-/g, "").slice(0, 16);
  const { salt, hash } = shareKeyFields(input.accessKey);
  await db.run(
    "INSERT INTO page_shares (token, page_id, role, permission, expires_at, key_salt, key_hash, created_at) VALUES (?, ?, 'viewer', ?, ?, ?, ?, ?)",
    [
      token,
      pageId,
      input.permission === "commenter" ? "commenter" : "viewer",
      input.expiresAt ?? null,
      salt,
      hash,
      nowIso(),
    ],
  );
  const row = await db.get<Record<string, unknown>>(
    "SELECT * FROM page_shares WHERE token = ?",
    [token],
  );
  return row ? asShare(row) : null;
}

export async function asyncUpdateShare(
  token: string,
  pageId: string,
  input: ShareInput,
): Promise<AsyncShareSettings | null> {
  const db = getAsyncDbAdapter();
  const row = await db.get<Record<string, unknown>>(
    "SELECT * FROM page_shares WHERE token = ? AND page_id = ?",
    [token, pageId],
  );
  if (!row) return null;
  const existing = asShare(row);
  const permission = input.permission ?? existing.permission;
  const expiresAt =
    input.expiresAt !== undefined ? input.expiresAt : existing.expiresAt;
  const { salt, hash } = shareKeyFields(input.accessKey);
  await db.run(
    `UPDATE page_shares SET permission = ?, expires_at = ?,
     key_salt = COALESCE(?, key_salt), key_hash = COALESCE(?, key_hash)
     WHERE token = ? AND page_id = ?`,
    [permission, expiresAt, salt, hash, token, pageId],
  );
  const updated = await db.get<Record<string, unknown>>(
    "SELECT * FROM page_shares WHERE token = ?",
    [token],
  );
  return updated ? asShare(updated) : null;
}

export async function asyncRevokeShareByToken(
  pageId: string,
  token: string,
): Promise<void> {
  await getAsyncDbAdapter().run(
    "DELETE FROM page_shares WHERE token = ? AND page_id = ?",
    [token, pageId],
  );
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

export async function asyncGetAncestors(id: string): Promise<Page[]> {
  const chain: Page[] = [];
  let current = await asyncGetPage(id);
  const seen = new Set<string>();
  while (current?.parentId && !seen.has(current.parentId)) {
    seen.add(current.parentId);
    const parent = await asyncGetPage(current.parentId);
    if (!parent) break;
    chain.unshift(parent);
    current = parent;
  }
  return chain;
}

export async function asyncMovePage(
  id: string,
  input: {
    parentId: string | null;
    beforeId?: string | null;
    afterId?: string | null;
  },
): Promise<Page | null> {
  const page = await asyncGetPage(id);
  if (!page) return null;
  if (input.parentId === id) return null;
  if (
    input.parentId &&
    (await asyncIsDescendantOf(id, input.parentId))
  ) {
    return null;
  }
  const db = getAsyncDbAdapter();
  const siblings = await db.all<{ id: string }>(
    input.parentId
      ? "SELECT id FROM pages WHERE parent_id = ? AND id != ? ORDER BY position ASC, created_at ASC"
      : "SELECT id FROM pages WHERE parent_id IS NULL AND id != ? ORDER BY position ASC, created_at ASC",
    input.parentId ? [input.parentId, id] : [id],
  );
  const ordered = siblings.map((row) => row.id);
  let index = ordered.length;
  if (input.beforeId) {
    const found = ordered.indexOf(input.beforeId);
    if (found >= 0) index = found;
  } else if (input.afterId) {
    const found = ordered.indexOf(input.afterId);
    if (found >= 0) index = found + 1;
  }
  ordered.splice(index, 0, id);
  await db.transaction(async (tx) => {
    await tx.run("UPDATE pages SET parent_id = ? WHERE id = ?", [
      input.parentId,
      id,
    ]);
    for (let position = 0; position < ordered.length; position += 1) {
      await tx.run("UPDATE pages SET position = ? WHERE id = ?", [
        String(position + 1).padStart(8, "0"),
        ordered[position],
      ]);
    }
  });
  return asyncGetPage(id);
}

async function hasActiveDescendant(id: string): Promise<boolean> {
  const row = await getAsyncDbAdapter().get<{ found: number }>(
    `WITH RECURSIVE subtree(id) AS (
       SELECT id FROM pages WHERE parent_id = ?
       UNION ALL
       SELECT pages.id FROM pages JOIN subtree ON pages.parent_id = subtree.id
     )
     SELECT 1 AS found FROM pages
     JOIN subtree ON pages.id = subtree.id
     WHERE pages.archived_at IS NULL LIMIT 1`,
    [id],
  );
  return Boolean(row);
}

export async function asyncPurgeExpiredTrash(days = 30): Promise<number> {
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const db = getAsyncDbAdapter();
  const rows = await db.all<{ id: string }>(
    "SELECT id FROM pages WHERE archived_at IS NOT NULL AND archived_at < ?",
    [cutoff],
  );
  let purged = 0;
  for (const row of rows) {
    if (await hasActiveDescendant(row.id)) continue;
    await db.run("DELETE FROM pages WHERE id = ?", [row.id]);
    purged += 1;
  }
  return purged;
}

export async function asyncListArchivedPages(): Promise<Page[]> {
  const rows = await getAsyncDbAdapter().all<Record<string, unknown>>(
    "SELECT * FROM pages WHERE archived_at IS NOT NULL ORDER BY archived_at DESC",
  );
  return rows.map(asPage);
}

export async function asyncListRecentPages(limit = 12): Promise<Page[]> {
  const rows = await getAsyncDbAdapter().all<Record<string, unknown>>(
    "SELECT * FROM pages WHERE archived_at IS NULL ORDER BY updated_at DESC LIMIT ?",
    [limit],
  );
  return rows.map(asPage);
}

export async function asyncVersionStats(): Promise<{
  count: number;
  bytes: number;
}> {
  const row = await getAsyncDbAdapter().get<{ count?: number; bytes?: number }>(
    "SELECT COUNT(*) AS count, COALESCE(SUM(LENGTH(doc)), 0) AS bytes FROM page_versions",
  );
  return { count: Number(row?.count ?? 0), bytes: Number(row?.bytes ?? 0) };
}

export async function asyncPruneVersions(options?: {
  keepPerPage?: number;
  olderThanDays?: number;
}): Promise<number> {
  const db = getAsyncDbAdapter();
  const keep = Math.max(1, options?.keepPerPage ?? 20);
  const days = Math.max(1, options?.olderThanDays ?? 90);
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const before = (await asyncVersionStats()).count;
  await db.run("DELETE FROM page_versions WHERE created_at < ?", [cutoff]);
  await db.run(
    `DELETE FROM page_versions
     WHERE id IN (
       SELECT id FROM (
         SELECT id, ROW_NUMBER() OVER (
           PARTITION BY page_id ORDER BY created_at DESC
         ) AS row_number
         FROM page_versions
       ) AS ranked
       WHERE row_number > ?
     )`,
    [keep],
  );
  return before - (await asyncVersionStats()).count;
}

export async function asyncFindPageByTitle(title: string): Promise<Page | null> {
  const row = await getAsyncDbAdapter().get<Record<string, unknown>>(
    "SELECT * FROM pages WHERE lower(title) = lower(?) AND archived_at IS NULL LIMIT 1",
    [title],
  );
  return row ? asPage(row) : null;
}

function backlinkSnippet(
  docJson: string | null | undefined,
  targetId: string,
  targetTitle: string,
): string | null {
  if (!docJson) return null;
  let blocks: unknown;
  try {
    blocks = JSON.parse(docJson);
  } catch {
    return null;
  }
  if (!Array.isArray(blocks)) return null;
  for (const block of blocks) {
    const ids = new Set<string>();
    collectPageLinkIds(block, ids);
    const parts: string[] = [];
    collectText(block, parts);
    const text = parts.join(" ").replace(/\s+/g, " ").trim();
    const byTitle =
      targetTitle.trim().length > 0 &&
      text.includes(`[[${targetTitle.trim()}]]`);
    if (!ids.has(targetId) && !byTitle) continue;
    return (text || targetTitle || "引用了这个页面").slice(0, 160);
  }
  return null;
}

export async function asyncListBacklinks(pageId: string): Promise<Backlink[]> {
  const target = await asyncGetPage(pageId);
  const rows = await getAsyncDbAdapter().all<{
    id: string;
    title?: string | null;
    icon?: string | null;
    updated_at: unknown;
    doc_json?: string | null;
  }>(
    `SELECT p.id, p.title, p.icon, p.updated_at, d.doc AS doc_json
     FROM page_links l
     JOIN pages p ON p.id = l.source_id
     LEFT JOIN page_docs d ON d.page_id = p.id
     WHERE l.target_id = ? AND p.archived_at IS NULL
     ORDER BY p.updated_at DESC`,
    [pageId],
  );
  return rows.map((row) => ({
    id: String(row.id),
    title: String(row.title ?? ""),
    icon: row.icon ? String(row.icon) : null,
    updatedAt: new Date(String(row.updated_at)).toISOString(),
    snippet: backlinkSnippet(
      row.doc_json ? String(row.doc_json) : null,
      pageId,
      target?.title ?? "",
    ),
  }));
}

export async function asyncRebuildLinks(
  pageId: string,
  docJson: string,
): Promise<void> {
  const db = getAsyncDbAdapter();
  await db.run("DELETE FROM page_links WHERE source_id = ?", [pageId]);

  let blocks: unknown;
  try {
    blocks = JSON.parse(docJson);
  } catch {
    return;
  }

  const targets = new Set<string>();
  collectPageLinkIds(blocks, targets);

  const texts: string[] = [];
  collectText(blocks, texts);
  const joined = texts.join(" ");
  for (const match of joined.matchAll(/\[\[([^[\]\n]{1,80})\]\]/g)) {
    const found = await asyncFindPageByTitle(match[1].trim());
    if (found) targets.add(found.id);
  }

  targets.delete(pageId);
  for (const target of targets) {
    if (!(await asyncGetPage(target))) continue;
    await db.run(
      "INSERT INTO page_links (source_id, target_id) VALUES (?, ?) ON CONFLICT DO NOTHING",
      [pageId, target],
    );
  }
}

export async function asyncGetSharedPage(
  token: string,
): Promise<{ page: Page; doc: string | null; share: AsyncShareSettings } | null> {
  const share = await asyncGetShareByToken(token);
  if (!share) return null;
  if (share.expiresAt && new Date(share.expiresAt).getTime() < Date.now()) {
    return null;
  }
  const page = await asyncGetPage(share.pageId);
  if (!page) return null;
  return { page, doc: await asyncGetDoc(page.id), share };
}