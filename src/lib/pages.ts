import crypto from "node:crypto";
import { getDb, newId, nextPosition, nowIso } from "./db";
import { logAudit } from "./audit";
import type { Backlink, Comment, Page, PageVersion } from "./types";

type DbRow = Record<string, unknown>;

function asPage(row: DbRow): Page {
  return {
    id: String(row.id),
    workspaceId: row.workspace_id ? String(row.workspace_id) : null,
    parentId: row.parent_id ? String(row.parent_id) : null,
    title: String(row.title ?? ""),
    icon: row.icon ? String(row.icon) : null,
    cover: row.cover ? String(row.cover) : null,
    coverY: Number(row.cover_y ?? 50),
    position: String(row.position),
    pinned: Number(row.pinned) === 1,
    tags: (() => {
      try {
        const parsed = JSON.parse(String(row.tags ?? "[]"));
        return Array.isArray(parsed)
          ? parsed.filter((tag): tag is string => typeof tag === "string")
          : [];
      } catch {
        return [];
      }
    })(),
    locked: Number(row.locked) === 1,
    lockHint: row.lock_hint ? String(row.lock_hint) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    archivedAt: row.archived_at ? String(row.archived_at) : null,
  };
}

/* ------------------------------- pages ---------------------------------- */

export function listPages(workspaceId?: string): Page[] {
  const rows = (
    workspaceId
      ? getDb()
          .prepare(
            "SELECT * FROM pages WHERE archived_at IS NULL AND workspace_id = ? ORDER BY position ASC, created_at ASC",
          )
          .all(workspaceId)
      : getDb()
          .prepare(
            "SELECT * FROM pages WHERE archived_at IS NULL ORDER BY position ASC, created_at ASC",
          )
          .all()
  ) as DbRow[];
  return rows.map(asPage);
}

export function listRecentPages(limit = 12): Page[] {
  const rows = getDb()
    .prepare(
      "SELECT * FROM pages WHERE archived_at IS NULL ORDER BY updated_at DESC LIMIT ?",
    )
    .all(limit) as DbRow[];
  return rows.map(asPage);
}

export function getPage(id: string): Page | null {
  const row = getDb().prepare("SELECT * FROM pages WHERE id = ?").get(id) as
    | DbRow
    | undefined;
  return row ? asPage(row) : null;
}

export function getAncestors(id: string): Page[] {
  const chain: Page[] = [];
  let current = getPage(id);
  const seen = new Set<string>();
  while (current?.parentId && !seen.has(current.parentId)) {
    seen.add(current.parentId);
    const parent = getPage(current.parentId);
    if (!parent) break;
    chain.unshift(parent);
    current = parent;
  }
  return chain;
}

export function createPage(input: {
  title?: string;
  parentId?: string | null;
  icon?: string | null;
  workspaceId?: string | null;
}): Page {
  const db = getDb();
  const id = newId();
  const now = nowIso();
  db.prepare(
    `INSERT INTO pages (id, parent_id, title, icon, cover, position, pinned, created_at, updated_at, workspace_id)
     VALUES (?, ?, ?, ?, NULL, ?, 0, ?, ?, ?)`,
  ).run(
    id,
    input.parentId ?? null,
    input.title ?? "",
    input.icon ?? null,
    nextPosition(input.parentId ?? null),
    now,
    now,
    input.workspaceId ?? null,
  );
  return getPage(id)!;
}

export function updatePage(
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
): Page | null {
  const db = getDb();
  const sets: string[] = [];
  const values: (string | number | null)[] = [];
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
    sets.push("parent_id = ?", "position = ?");
    values.push(patch.parentId, nextPosition(patch.parentId));
  }
  if (patch.pinned !== undefined) {
    sets.push("pinned = ?");
    values.push(patch.pinned ? 1 : 0);
  }
  if (patch.tags !== undefined) {
    sets.push("tags = ?");
    values.push(JSON.stringify(patch.tags));
  }
  sets.push("updated_at = ?");
  values.push(nowIso());
  values.push(id);
  db.prepare(`UPDATE pages SET ${sets.join(", ")} WHERE id = ?`).run(...values);
  return getPage(id);
}

export function movePage(
  id: string,
  input: {
    parentId: string | null;
    beforeId?: string | null;
    afterId?: string | null;
  },
): Page | null {
  const page = getPage(id);
  if (!page) return null;
  if (input.parentId === id) return null;
  if (input.parentId && isDescendantOf(id, input.parentId)) return null;
  const db = getDb();
  const siblings = (
    input.parentId
      ? db
          .prepare(
            "SELECT id FROM pages WHERE parent_id = ? AND id != ? ORDER BY position ASC, created_at ASC",
          )
          .all(input.parentId, id)
      : db
          .prepare(
            "SELECT id FROM pages WHERE parent_id IS NULL AND id != ? ORDER BY position ASC, created_at ASC",
          )
          .all(id)
  ) as { id: string }[];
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
  db.exec("BEGIN");
  try {
    db.prepare("UPDATE pages SET parent_id = ? WHERE id = ?").run(
      input.parentId,
      id,
    );
    const update = db.prepare("UPDATE pages SET position = ? WHERE id = ?");
    ordered.forEach((pageId, position) => update.run(String(position + 1), pageId));
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return getPage(id);
}

export function deletePage(id: string): void {
  getDb().prepare("DELETE FROM pages WHERE id = ?").run(id);
}

/** Permanently remove a page and every descendant page. */
export function purgePage(id: string): void {
  const db = getDb();
  const rows = db
    .prepare(
      `WITH RECURSIVE subtree(id) AS (
         SELECT id FROM pages WHERE id = ?
         UNION ALL
         SELECT p.id FROM pages p JOIN subtree s ON p.parent_id = s.id
       )
       SELECT id FROM subtree`,
    )
    .all(id) as Array<{ id: string }>;
  const remove = db.prepare("DELETE FROM pages WHERE id = ?");
  const hasSync = db.prepare(
    "SELECT 1 AS found FROM sync_state WHERE page_id = ?",
  );
  const tombstone = db.prepare(
    "INSERT OR REPLACE INTO sync_tombstones (page_id, deleted_at, pushed_at) VALUES (?, ?, NULL)",
  );
  const clearSync = db.prepare("DELETE FROM sync_state WHERE page_id = ?");
  for (const row of rows) {
    if (hasSync.get(row.id)) {
      tombstone.run(row.id, nowIso());
      clearSync.run(row.id);
    }
    remove.run(row.id);
  }
}

export function archivePage(id: string): void {
  getDb()
    .prepare("UPDATE pages SET archived_at = ?, updated_at = ? WHERE id = ?")
    .run(nowIso(), nowIso(), id);
}

/** Archive a page and every descendant, so no orphan rows stay in the tree. */
export function archivePageTree(id: string): number {
  const db = getDb();
  const rows = db
    .prepare(
      `WITH RECURSIVE subtree(id) AS (
         SELECT id FROM pages WHERE id = ?
         UNION ALL
         SELECT p.id FROM pages p JOIN subtree s ON p.parent_id = s.id
       )
       SELECT id FROM subtree`,
    )
    .all(id) as Array<{ id: string }>;
  const archive = db.prepare(
    "UPDATE pages SET archived_at = ?, updated_at = ? WHERE id = ?",
  );
  const now = nowIso();
  for (const row of rows) archive.run(now, now, row.id);
  return rows.length;
}

export function unarchivePage(id: string): void {
  getDb()
    .prepare("UPDATE pages SET archived_at = NULL, updated_at = ? WHERE id = ?")
    .run(nowIso(), id);
}

function hasActiveDescendant(id: string): boolean {
  const row = getDb()
    .prepare(
      `WITH RECURSIVE subtree(id) AS (
         SELECT id FROM pages WHERE parent_id = ?
         UNION ALL
         SELECT pages.id FROM pages JOIN subtree ON pages.parent_id = subtree.id
       )
       SELECT 1 AS found FROM pages
       JOIN subtree ON pages.id = subtree.id
       WHERE pages.archived_at IS NULL LIMIT 1`,
    )
    .get(id);
  return Boolean(row);
}

export function purgeAllArchived(): number {
  const db = getDb();
  let total = 0;
  while (true) {
    const rows = db
      .prepare(
        "SELECT id FROM pages WHERE archived_at IS NOT NULL",
      )
      .all() as Array<{ id: string }>;
    const deletable = rows.filter((row) => !hasActiveDescendant(row.id));
    if (deletable.length === 0) break;
    for (const row of deletable) {
      deletePage(row.id);
      total += 1;
    }
  }
  return total;
}

export function purgeExpiredTrash(days = 30): number {
  const cutoff = new Date(
    Date.now() - days * 24 * 60 * 60 * 1000,
  ).toISOString();
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id FROM pages
       WHERE archived_at IS NOT NULL AND archived_at < ?`,
    )
    .all(cutoff) as Array<{ id: string }>;
  const deletable = rows.filter((row) => !hasActiveDescendant(row.id));
  for (const row of deletable) deletePage(row.id);
  return deletable.length;
}

export function listArchivedPages(): Page[] {
  const rows = getDb()
    .prepare(
      "SELECT * FROM pages WHERE archived_at IS NOT NULL ORDER BY archived_at DESC",
    )
    .all() as DbRow[];
  return rows.map(asPage);
}

/* -------------------------------- docs ---------------------------------- */

export function getDoc(pageId: string): string | null {
  const row = getDb()
    .prepare("SELECT doc FROM page_docs WHERE page_id = ?")
    .get(pageId) as { doc: string } | undefined;
  return row?.doc ?? null;
}

export function saveDoc(pageId: string, docJson: string): void {
  logAudit({ action: "page.save", target: pageId });
  const db = getDb();
  const now = nowIso();
  db.prepare(
    `INSERT INTO page_docs (page_id, doc, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(page_id) DO UPDATE SET doc = excluded.doc, updated_at = excluded.updated_at`,
  ).run(pageId, docJson, now);
  db.prepare("UPDATE pages SET updated_at = ? WHERE id = ?").run(now, pageId);
  rebuildLinks(pageId, docJson);
  syncSearchIndex(pageId);
  maybeSnapshot(pageId, docJson);
}

/* ------------------------------ versions -------------------------------- */

export function createVersion(pageId: string, docJson: string): PageVersion {
  const db = getDb();
  const id = newId();
  const createdAt = nowIso();
  db.prepare(
    "INSERT INTO page_versions (id, page_id, doc, created_at) VALUES (?, ?, ?, ?)",
  ).run(id, pageId, docJson, createdAt);
  db.prepare(
    `DELETE FROM page_versions
     WHERE page_id = ?
       AND id NOT IN (
         SELECT id FROM page_versions WHERE page_id = ? ORDER BY created_at DESC LIMIT 50
       )`,
  ).run(pageId, pageId);
  return { id, pageId, createdAt };
}

export function versionStats(): { count: number; bytes: number } {
  const row = getDb()
    .prepare(
      "SELECT COUNT(*) AS count, COALESCE(SUM(LENGTH(doc)), 0) AS bytes FROM page_versions",
    )
    .get() as { count: number; bytes: number } | undefined;
  return { count: Number(row?.count ?? 0), bytes: Number(row?.bytes ?? 0) };
}

export function pruneVersions(options?: {
  keepPerPage?: number;
  olderThanDays?: number;
}): number {
  const db = getDb();
  const keep = Math.max(1, options?.keepPerPage ?? 20);
  const days = Math.max(1, options?.olderThanDays ?? 90);
  const cutoff = new Date(
    Date.now() - days * 24 * 60 * 60 * 1000,
  ).toISOString();
  const before = versionStats().count;

  db.prepare("DELETE FROM page_versions WHERE created_at < ?").run(cutoff);
  db.prepare(
    `DELETE FROM page_versions
     WHERE id IN (
       SELECT id FROM (
         SELECT id, ROW_NUMBER() OVER (
           PARTITION BY page_id ORDER BY created_at DESC
         ) AS row_number
         FROM page_versions
       )
       WHERE row_number > ?
     )`,
  ).run(keep);

  return before - versionStats().count;
}

function maybeSnapshot(pageId: string, docJson: string): void {
  const last = getDb()
    .prepare(
      "SELECT created_at FROM page_versions WHERE page_id = ? ORDER BY created_at DESC LIMIT 1",
    )
    .get(pageId) as { created_at: string } | undefined;
  const fifteenMinutes = 15 * 60 * 1000;
  if (
    !last ||
    Date.now() - new Date(last.created_at).getTime() > fifteenMinutes
  ) {
    createVersion(pageId, docJson);
  }
}

export function listVersions(pageId: string): PageVersion[] {
  const rows = getDb()
    .prepare(
      "SELECT id, page_id, created_at FROM page_versions WHERE page_id = ? ORDER BY created_at DESC",
    )
    .all(pageId) as DbRow[];
  return rows.map((row) => ({
    id: String(row.id),
    pageId: String(row.page_id),
    createdAt: String(row.created_at),
  }));
}

export function getVersionDoc(versionId: string): {
  pageId: string;
  doc: string;
} | null {
  const row = getDb()
    .prepare("SELECT page_id, doc FROM page_versions WHERE id = ?")
    .get(versionId) as { page_id: string; doc: string } | undefined;
  return row ? { pageId: row.page_id, doc: row.doc } : null;
}

export function restoreVersion(pageId: string, versionId: string): string | null {
  const version = getVersionDoc(versionId);
  if (!version || version.pageId !== pageId) return null;
  const current = getDoc(pageId);
  if (current) createVersion(pageId, current);
  saveDoc(pageId, version.doc);
  return version.doc;
}

/* ------------------------------- comments ------------------------------- */

export function listComments(pageId: string): Comment[] {
  const rows = getDb()
    .prepare(
      "SELECT * FROM comments WHERE page_id = ? ORDER BY created_at ASC",
    )
    .all(pageId) as DbRow[];
  return rows.map((row) => ({
    id: String(row.id),
    pageId: String(row.page_id),
    blockId: row.block_id ? String(row.block_id) : null,
    anchorText: row.anchor_text ? String(row.anchor_text) : null,
    body: String(row.body),
    resolvedAt: row.resolved_at ? String(row.resolved_at) : null,
    createdAt: String(row.created_at),
  }));
}

export function addComment(input: {
  pageId: string;
  body: string;
  blockId?: string | null;
  anchorText?: string | null;
}): Comment {
  const id = newId();
  const createdAt = nowIso();
  getDb()
    .prepare(
      `INSERT INTO comments (id, page_id, block_id, anchor_text, body, resolved_at, created_at)
       VALUES (?, ?, ?, ?, ?, NULL, ?)`,
    )
    .run(
      id,
      input.pageId,
      input.blockId ?? null,
      input.anchorText ?? null,
      input.body,
      createdAt,
    );
  return {
    id,
    pageId: input.pageId,
    blockId: input.blockId ?? null,
    anchorText: input.anchorText ?? null,
    body: input.body,
    resolvedAt: null,
    createdAt,
  };
}

export function setCommentResolved(id: string, resolved: boolean): void {
  getDb()
    .prepare("UPDATE comments SET resolved_at = ? WHERE id = ?")
    .run(resolved ? nowIso() : null, id);
}

export function deleteComment(id: string): void {
  getDb().prepare("DELETE FROM comments WHERE id = ?").run(id);
}

/* -------------------------------- shares -------------------------------- */

export type ShareSettings = {
  token: string;
  pageId: string;
  permission: "viewer" | "commenter";
  expiresAt: string | null;
  hasKey: boolean;
  createdAt: string;
};

type ShareRow = Record<string, unknown>;

function asShare(row: ShareRow): ShareSettings {
  return {
    token: String(row.token),
    pageId: String(row.page_id),
    permission: row.permission === "commenter" ? "commenter" : "viewer",
    expiresAt: row.expires_at ? String(row.expires_at) : null,
    hasKey: Boolean(row.key_hash),
    createdAt: String(row.created_at),
  };
}

export function getShareForPage(pageId: string): ShareSettings | null {
  const row = getDb()
    .prepare("SELECT * FROM page_shares WHERE page_id = ? LIMIT 1")
    .get(pageId) as ShareRow | undefined;
  return row ? asShare(row) : null;
}

export function getShareByToken(token: string): ShareSettings | null {
  const row = getDb()
    .prepare("SELECT * FROM page_shares WHERE token = ?")
    .get(token) as ShareRow | undefined;
  return row ? asShare(row) : null;
}

export function upsertShare(
  pageId: string,
  input: {
    permission?: "viewer" | "commenter";
    expiresAt?: string | null;
    accessKey?: string | null;
  },
): ShareSettings {
  const existing = getShareForPage(pageId);
  const permission = input.permission ?? existing?.permission ?? "viewer";
  const expiresAt =
    input.expiresAt !== undefined ? input.expiresAt : (existing?.expiresAt ?? null);

  if (!existing) {
    const token = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    const salt = input.accessKey ? crypto.randomBytes(16).toString("hex") : null;
    const hash = input.accessKey
      ? crypto.scryptSync(input.accessKey, salt!, 32).toString("hex")
      : null;
    getDb()
      .prepare(
        "INSERT INTO page_shares (token, page_id, role, permission, expires_at, key_salt, key_hash, created_at) VALUES (?, ?, 'viewer', ?, ?, ?, ?, ?)",
      )
      .run(token, pageId, permission, expiresAt, salt, hash, nowIso());
    return getShareForPage(pageId)!;
  }

  const sets = ["permission = ?", "expires_at = ?"];
  const values: (string | null)[] = [permission, expiresAt];
  if (input.accessKey !== undefined) {
    if (input.accessKey) {
      const salt = crypto.randomBytes(16).toString("hex");
      sets.push("key_salt = ?", "key_hash = ?");
      values.push(salt, crypto.scryptSync(input.accessKey, salt, 32).toString("hex"));
    } else {
      sets.push("key_salt = NULL", "key_hash = NULL");
    }
  }
  getDb()
    .prepare(`UPDATE page_shares SET ${sets.join(", ")} WHERE page_id = ?`)
    .run(...values, pageId);
  return getShareForPage(pageId)!;
}

export function revokeShare(pageId: string): void {
  getDb().prepare("DELETE FROM page_shares WHERE page_id = ?").run(pageId);
}

export function getSharedPage(
  token: string,
): { page: Page; doc: string | null; share: ShareSettings } | null {
  const share = getShareByToken(token);
  if (!share) return null;
  if (share.expiresAt && new Date(share.expiresAt).getTime() < Date.now()) {
    return null;
  }
  const page = getPage(share.pageId);
  if (!page) return null;
  return { page, doc: getDoc(page.id), share };
}

export function shareCookieName(token: string): string {
  return `sg_share_${token}`;
}

export function shareCookieValue(token: string): string {
  const row = getDb()
    .prepare("SELECT key_hash FROM page_shares WHERE token = ?")
    .get(token) as { key_hash?: string | null } | undefined;
  return crypto
    .createHash("sha256")
    .update(`${token}:${row?.key_hash ?? ""}`)
    .digest("hex");
}

export function verifyShareKey(token: string, key: string): boolean {
  const row = getDb()
    .prepare("SELECT key_salt, key_hash FROM page_shares WHERE token = ?")
    .get(token) as { key_salt?: string | null; key_hash?: string | null } | undefined;
  if (!row?.key_salt || !row.key_hash) return false;
  const actual = crypto.scryptSync(key, row.key_salt, 32).toString("hex");
  const expected = Buffer.from(row.key_hash, "hex");
  const candidate = Buffer.from(actual, "hex");
  return (
    expected.length === candidate.length &&
    crypto.timingSafeEqual(expected, candidate)
  );
}
/* -------------------------------- links --------------------------------- */

type InlineNode = {
  type?: string;
  text?: string;
  props?: Record<string, unknown>;
  content?: InlineNode[];
};

type BlockNode = {
  type?: string;
  content?: InlineNode[];
  children?: BlockNode[];
};

function collectText(node: unknown, out: string[]) {
  if (!node) return;
  if (Array.isArray(node)) {
    node.forEach((child) => collectText(child, out));
    return;
  }
  if (typeof node !== "object") return;
  const n = node as InlineNode & { children?: BlockNode[] };
  if (typeof n.text === "string") out.push(n.text);
  if (Array.isArray(n.content)) n.content.forEach((c) => collectText(c, out));
  if (Array.isArray(n.children)) n.children.forEach((c) => collectText(c, out));
}

function collectPageLinkIds(node: unknown, out: Set<string>) {
  if (!node) return;
  if (Array.isArray(node)) {
    node.forEach((child) => collectPageLinkIds(child, out));
    return;
  }
  if (typeof node !== "object") return;
  const n = node as InlineNode & { children?: BlockNode[] };
  if (n.type === "pageLink" && typeof n.props?.pageId === "string") {
    out.add(n.props.pageId);
  }
  if (Array.isArray(n.content)) n.content.forEach((c) => collectPageLinkIds(c, out));
  if (Array.isArray(n.children)) n.children.forEach((c) => collectPageLinkIds(c, out));
}

export function rebuildLinks(pageId: string, docJson: string): void {
  const db = getDb();
  db.prepare("DELETE FROM page_links WHERE source_id = ?").run(pageId);

  let blocks: BlockNode[] = [];
  try {
    blocks = JSON.parse(docJson) as BlockNode[];
  } catch {
    return;
  }

  const targets = new Set<string>();
  collectPageLinkIds(blocks, targets);

  const texts: string[] = [];
  collectText(blocks, texts);
  const joined = texts.join(" ");
  for (const match of joined.matchAll(/\[\[([^[\]\n]{1,80})\]\]/g)) {
    const found = findPageByTitle(match[1].trim());
    if (found) targets.add(found.id);
  }

  targets.delete(pageId);
  const insert = db.prepare(
    "INSERT OR IGNORE INTO page_links (source_id, target_id) VALUES (?, ?)",
  );
  for (const target of targets) {
    if (getPage(target)) insert.run(pageId, target);
  }
}

export function findPageByTitle(title: string): Page | null {
  const row = getDb()
    .prepare(
      "SELECT * FROM pages WHERE lower(title) = lower(?) AND archived_at IS NULL LIMIT 1",
    )
    .get(title) as DbRow | undefined;
  return row ? asPage(row) : null;
}

function backlinkSnippet(
  docJson: string | null | undefined,
  targetId: string,
  targetTitle: string,
): string | null {
  if (!docJson) return null;
  let blocks: BlockNode[] = [];
  try {
    blocks = JSON.parse(docJson) as BlockNode[];
  } catch {
    return null;
  }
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

export function listBacklinks(pageId: string): Backlink[] {
  const target = getPage(pageId);
  const rows = getDb()
    .prepare(
      `SELECT p.id, p.title, p.icon, p.updated_at, d.doc AS doc_json
       FROM page_links l
       JOIN pages p ON p.id = l.source_id
       LEFT JOIN page_docs d ON d.page_id = p.id
       WHERE l.target_id = ? AND p.archived_at IS NULL
       ORDER BY p.updated_at DESC`,
    )
    .all(pageId) as DbRow[];
  return rows.map((row) => ({
    id: String(row.id),
    title: String(row.title ?? ""),
    icon: row.icon ? String(row.icon) : null,
    updatedAt: String(row.updated_at),
    snippet: backlinkSnippet(
      row.doc_json ? String(row.doc_json) : null,
      pageId,
      target?.title ?? "",
    ),
  }));
}

/* -------------------------------- search -------------------------------- */

export type SearchHit = Page & {
  snippet: string | null;
  blockId?: string | null;
};

function findMatchBlockId(blocks: unknown, query: string): string | null {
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

/** Plain text of a document, used to build search snippets. */
function docText(value: unknown): string {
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

function buildSnippet(text: string, query: string, radius = 40): string | null {
  const index = text.toLowerCase().indexOf(query.toLowerCase());
  if (index < 0) return null;
  const start = Math.max(0, index - radius);
  const end = Math.min(text.length, index + query.length + radius);
  const body = text.slice(start, end).replace(/\s+/g, " ").trim();
  return `${start > 0 ? "…" : ""}${body}${end < text.length ? "…" : ""}`;
}

function searchableText(raw: unknown): string {
  if (typeof raw !== "string" || !raw) return "";
  try {
    return docText(JSON.parse(raw));
  } catch {
    return "";
  }
}

export function syncSearchIndex(pageId: string): void {
  const db = getDb();
  try {
    db.prepare("DELETE FROM page_fts WHERE page_id = ?").run(pageId);
    const row = db
      .prepare(
        `SELECT p.title, d.doc AS doc_json FROM pages p
         LEFT JOIN page_docs d ON d.page_id = p.id
         WHERE p.id = ?`,
      )
      .get(pageId) as { title?: string; doc_json?: string } | undefined;
    if (!row) return;
    db.prepare(
      "INSERT INTO page_fts (page_id, title, body) VALUES (?, ?, ?)",
    ).run(pageId, row.title ?? "", searchableText(row.doc_json));
  } catch {
    /* FTS is an optimization; search still falls back to LIKE. */
  }
}

export function rebuildSearchIndex(): void {
  const db = getDb();
  try {
    db.exec("DELETE FROM page_fts");
    const rows = db
      .prepare(
        `SELECT p.id, p.title, d.doc AS doc_json FROM pages p
         LEFT JOIN page_docs d ON d.page_id = p.id`,
      )
      .all() as Array<{ id: string; title?: string; doc_json?: string }>;
    const insert = db.prepare(
      "INSERT INTO page_fts (page_id, title, body) VALUES (?, ?, ?)",
    );
    for (const row of rows) {
      insert.run(row.id, row.title ?? "", searchableText(row.doc_json));
    }
  } catch {
    /* ignore unavailable FTS builds */
  }
}

function ensureSearchIndex(): void {
  try {
    const db = getDb();
    const version = db
      .prepare("SELECT value FROM meta WHERE key = 'fts_index_version'")
      .get() as { value?: string } | undefined;
    if (version?.value !== "2") {
      rebuildSearchIndex();
      db.prepare(
        "INSERT INTO meta (key, value) VALUES ('fts_index_version', '2') ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      ).run();
      return;
    }
    const pages = Number(
      (db.prepare("SELECT COUNT(*) AS count FROM pages").get() as { count?: number })
        .count ?? 0,
    );
    const indexed = Number(
      (
        db.prepare("SELECT COUNT(*) AS count FROM page_fts").get() as {
          count?: number;
        }
      ).count ?? 0,
    );
    if (pages !== indexed) rebuildSearchIndex();
  } catch {
    /* ignore */
  }
}

export function searchPages(query: string, limit = 30): SearchHit[] {
  const q = query.trim();
  if (!q) {
    return listRecentPages(limit).map((page) => ({ ...page, snippet: null }));
  }

  ensureSearchIndex();

  let rows: DbRow[] = [];
  if (q.length >= 3) {
    try {
      const phrase = `"${q.replace(/"/g, '""')}"`;
      rows = getDb()
        .prepare(
          `SELECT p.*, d.doc AS doc_json, bm25(page_fts) AS rank
           FROM page_fts
           JOIN pages p ON p.id = page_fts.page_id
           LEFT JOIN page_docs d ON d.page_id = p.id
           WHERE page_fts MATCH ? AND p.archived_at IS NULL AND p.locked = 0
           ORDER BY rank ASC, p.updated_at DESC LIMIT ?`,
        )
        .all(phrase, limit) as DbRow[];
    } catch {
      rows = [];
    }
  }

  if (rows.length === 0) {
    const like = `%${q}%`;
    rows = getDb()
      .prepare(
        `SELECT p.*, d.doc AS doc_json FROM pages p
         LEFT JOIN page_docs d ON d.page_id = p.id
         WHERE p.archived_at IS NULL
           AND p.locked = 0
           AND (p.title LIKE ? OR d.doc LIKE ? OR p.tags LIKE ?)
         ORDER BY p.updated_at DESC LIMIT ?`,
      )
      .all(like, like, like, limit) as DbRow[];
  }

  return rows.map((row) => {
    const page = asPage(row);
    const raw = row.doc_json;
    let snippet: string | null = null;
    let blockId: string | null = null;
    if (typeof raw === "string" && raw) {
      try {
        const parsed = JSON.parse(raw);
        snippet = buildSnippet(docText(parsed), q);
        blockId = findMatchBlockId(parsed, q);
      } catch {
        snippet = null;
      }
    }
    return { ...page, snippet, blockId };
  });
}

/* -------------------------------- daily --------------------------------- */

export function getOrCreateDaily(dateKey: string): Page {
  const parent = findPageByTitle("日记") ?? createPage({ title: "日记", icon: "📅" });
  const db = getDb();
  const existing = db
    .prepare(
      "SELECT * FROM pages WHERE parent_id = ? AND title = ? AND archived_at IS NULL LIMIT 1",
    )
    .get(parent.id, dateKey) as DbRow | undefined;
  if (existing) return asPage(existing);
  return createPage({ title: dateKey, parentId: parent.id, icon: "📅" });
}
/* ------------------------------ duplicates ------------------------------- */

export function duplicatePage(id: string): Page | null {
  const source = getPage(id);
  if (!source) return null;
  const db = getDb();
  const copyId = newId();
  const title = source.title.trim() ? `${source.title.trim()} 副本` : "未命名 副本";
  db.prepare(
    `INSERT INTO pages (id, parent_id, title, icon, cover, cover_y, position, pinned, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
  ).run(
    copyId,
    source.parentId,
    title,
    source.icon,
    source.cover,
    source.coverY,
    nextPosition(source.parentId),
    nowIso(),
    nowIso(),
  );
  const doc = getDoc(id);
  if (doc) db.prepare("INSERT INTO page_docs (page_id, doc) VALUES (?, ?)").run(copyId, doc);
  return getPage(copyId);
}

export function isDescendantOf(pageId: string, candidateParentId: string): boolean {
  let cursor: string | null = candidateParentId;
  const seen = new Set<string>();
  while (cursor) {
    if (cursor === pageId) return true;
    if (seen.has(cursor)) return false;
    seen.add(cursor);
    const row = getDb()
      .prepare("SELECT parent_id FROM pages WHERE id = ?")
      .get(cursor) as { parent_id?: string | null } | undefined;
    cursor = row?.parent_id ?? null;
  }
  return false;
}
