import { getAsyncDbAdapter } from "@/lib/db/client";
import type { Comment } from "@/lib/types";

function asComment(row: Record<string, unknown>): Comment {
  return {
    id: String(row.id),
    pageId: String(row.page_id),
    blockId: row.block_id ? String(row.block_id) : null,
    anchorText: row.anchor_text ? String(row.anchor_text) : null,
    body: String(row.body ?? ""),
    resolvedAt: row.resolved_at
      ? new Date(String(row.resolved_at)).toISOString()
      : null,
    createdAt: new Date(String(row.created_at)).toISOString(),
  };
}

export async function asyncListComments(pageId: string): Promise<Comment[]> {
  const rows = await getAsyncDbAdapter().all<Record<string, unknown>>(
    "SELECT * FROM comments WHERE page_id = ? ORDER BY created_at ASC",
    [pageId],
  );
  return rows.map(asComment);
}
