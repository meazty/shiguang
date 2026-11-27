import { getAsyncDbAdapter } from "@/lib/db/client";
import { newId, nowIso } from "@/lib/db";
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

export async function asyncListPages(workspaceId?: string): Promise<Page[]> {
  const rows = await getAsyncDbAdapter().all<Record<string, unknown>>(
    workspaceId
      ? "SELECT * FROM pages WHERE archived_at IS NULL AND workspace_id = ? ORDER BY position ASC"
      : "SELECT * FROM pages WHERE archived_at IS NULL ORDER BY position ASC",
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
  const values: Array<string | number | null> = [];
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
    values.push(patch.pinned ? 1 : 0);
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