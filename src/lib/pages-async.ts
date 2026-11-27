import { getAsyncDbAdapter } from "@/lib/db/client";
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
