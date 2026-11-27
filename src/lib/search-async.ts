import { databaseProvider, databaseUrl } from "@/lib/database-config";
import { searchPages, type SearchHit } from "@/lib/pages";
import type { Page } from "@/lib/types";
import { getPostgresPool } from "./db/postgres-pool";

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
    tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
    locked: Boolean(row.locked),
    lockHint: row.lock_hint ? String(row.lock_hint) : null,
    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
    archivedAt: row.archived_at
      ? new Date(String(row.archived_at)).toISOString()
      : null,
  };
}

export async function asyncSearchPages(
  query: string,
  limit = 30,
): Promise<SearchHit[]> {
  if (databaseProvider() !== "postgres" || !databaseUrl()) {
    return searchPages(query, limit);
  }

  const q = query.trim();
  const pool = getPostgresPool();
  if (!q) {
    const result = await pool.query(
      `SELECT p.* FROM pages p
       WHERE p.archived_at IS NULL
       ORDER BY p.updated_at DESC LIMIT $1`,
      [limit],
    );
    return result.rows.map((row) => ({ ...asPage(row), snippet: null }));
  }

  const result = await pool.query(
    `SELECT p.*, left(d.doc, 400) AS body
     FROM pages p
     LEFT JOIN page_docs d ON d.page_id = p.id
     WHERE p.archived_at IS NULL
       AND (p.title ILIKE $1 OR d.doc ILIKE $1)
     ORDER BY p.updated_at DESC
     LIMIT $2`,
    [`%${q}%`, limit],
  );

  return result.rows.map((row) => {
    const page = asPage(row);
    const body = String(row.body ?? "");
    const index = body.toLowerCase().indexOf(q.toLowerCase());
    return {
      ...page,
      snippet:
        index >= 0
          ? body
              .slice(Math.max(0, index - 40), index + 120)
              .replace(/<[^>]+>/g, " ")
              .trim()
          : null,
      blockId: null,
    };
  });
}
