import { databaseProvider } from "@/lib/database-config";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { asyncListRecentPages } from "@/lib/pages-async";
import {
  buildSnippet,
  docText,
  findMatchBlockId,
} from "@/lib/search-text";
import type { Page } from "@/lib/types";

export type SearchHit = Page & {
  snippet: string | null;
  blockId?: string | null;
};

function asPage(row: Record<string, unknown>): Page {
  let tags: string[] = [];
  if (Array.isArray(row.tags)) tags = row.tags as string[];
  else if (typeof row.tags === "string") {
    try {
      const parsed = JSON.parse(row.tags);
      if (Array.isArray(parsed)) {
        tags = parsed.filter((item): item is string => typeof item === "string");
      }
    } catch {
      tags = [];
    }
  }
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
    tags,
    locked: Boolean(row.locked),
    lockHint: row.lock_hint ? String(row.lock_hint) : null,
    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
    archivedAt: row.archived_at
      ? new Date(String(row.archived_at)).toISOString()
      : null,
  };
}

function toHit(row: Record<string, unknown>, query: string): SearchHit {
  const page = asPage(row);
  const raw = row.doc_json;
  let snippet: string | null = null;
  let blockId: string | null = null;
  if (typeof raw === "string" && raw) {
    try {
      const parsed = JSON.parse(raw);
      snippet = buildSnippet(docText(parsed), query);
      blockId = findMatchBlockId(parsed, query);
    } catch {
      snippet = null;
    }
  }
  return { ...page, snippet, blockId };
}

export async function asyncSearchPages(
  query: string,
  limit = 30,
): Promise<SearchHit[]> {
  const q = query.trim();
  if (!q) {
    return (await asyncListRecentPages(limit)).map((page) => ({
      ...page,
      snippet: null,
    }));
  }

  const db = getAsyncDbAdapter();
  const postgres = databaseProvider() === "postgres";
  let rows: Record<string, unknown>[] = [];

  if (postgres) {
    if (q.length >= 2) {
      try {
        rows = await db.all<Record<string, unknown>>(
          `SELECT p.*, d.doc AS doc_json, ts_rank(s.search_vector, websearch_to_tsquery('simple', ?)) AS rank
           FROM page_search s
           JOIN pages p ON p.id = s.page_id
           LEFT JOIN page_docs d ON d.page_id = p.id
           WHERE s.search_vector @@ websearch_to_tsquery('simple', ?)
             AND p.archived_at IS NULL AND NOT p.locked
           ORDER BY rank DESC, p.updated_at DESC LIMIT ?`,
          [q, q, limit],
        );
      } catch {
        rows = [];
      }
    }
  } else if (q.length >= 3) {
    try {
      const phrase = `"${q.replace(/"/g, '""')}"`;
      rows = await db.all<Record<string, unknown>>(
        `SELECT p.*, d.doc AS doc_json, bm25(page_fts) AS rank
         FROM page_fts
         JOIN pages p ON p.id = page_fts.page_id
         LEFT JOIN page_docs d ON d.page_id = p.id
         WHERE page_fts MATCH ? AND p.archived_at IS NULL AND NOT p.locked
         ORDER BY rank ASC, p.updated_at DESC LIMIT ?`,
        [phrase, limit],
      );
    } catch {
      rows = [];
    }
  }

  if (rows.length === 0) {
    const like = `%${q}%`;
    const op = postgres ? "ILIKE" : "LIKE";
    const tagsMatch = postgres ? `p.tags::text ${op} ?` : `p.tags ${op} ?`;
    rows = await db.all<Record<string, unknown>>(
      `SELECT p.*, d.doc AS doc_json FROM pages p
       LEFT JOIN page_docs d ON d.page_id = p.id
       WHERE p.archived_at IS NULL
         AND NOT p.locked
         AND (p.title ${op} ? OR d.doc ${op} ? OR ${tagsMatch})
       ORDER BY p.updated_at DESC LIMIT ?`,
      [like, like, like, limit],
    );
  }

  return rows.map((row) => toHit(row, q));
}
