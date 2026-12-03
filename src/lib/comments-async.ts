import { getAsyncDbAdapter } from "@/lib/db/client";
import { newId, nowIso } from "@/lib/db";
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
    authorName: row.author_name ? String(row.author_name) : null,
    authorUsername: row.author_username ? String(row.author_username) : null,
  };
}

const COMMENT_SELECT = `
  SELECT c.*, a.username AS author_username,
         COALESCE(NULLIF(a.display_name, ''), a.username) AS author_name
  FROM comments c
  LEFT JOIN accounts a ON a.id = c.author_id
`;

export async function asyncListComments(pageId: string): Promise<Comment[]> {
  const rows = await getAsyncDbAdapter().all<Record<string, unknown>>(
    `${COMMENT_SELECT} WHERE c.page_id = ? ORDER BY c.created_at ASC`,
    [pageId],
  );
  return rows.map(asComment);
}

export async function asyncAddComment(input: {
  pageId: string;
  body: string;
  blockId?: string | null;
  anchorText?: string | null;
  author?: { id: string; username: string; displayName: string } | null;
}): Promise<Comment> {
  const id = newId();
  const createdAt = nowIso();
  await getAsyncDbAdapter().run(
    `INSERT INTO comments (id, page_id, block_id, anchor_text, body, resolved_at, created_at, author_id)
     VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`,
    [
      id,
      input.pageId,
      input.blockId ?? null,
      input.anchorText ?? null,
      input.body,
      createdAt,
      input.author?.id ?? null,
    ],
  );
  return {
    id,
    pageId: input.pageId,
    blockId: input.blockId ?? null,
    anchorText: input.anchorText ?? null,
    body: input.body,
    resolvedAt: null,
    createdAt,
    authorName: input.author
      ? input.author.displayName.trim() || input.author.username
      : null,
    authorUsername: input.author?.username ?? null,
  };
}

export async function asyncCommentPageId(
  commentId: string,
): Promise<string | null> {
  const row = await getAsyncDbAdapter().get<{ page_id?: string }>(
    "SELECT page_id FROM comments WHERE id = ?",
    [commentId],
  );
  return row?.page_id ? String(row.page_id) : null;
}

export async function asyncSetCommentResolved(
  commentId: string,
  resolved: boolean,
): Promise<void> {
  await getAsyncDbAdapter().run(
    "UPDATE comments SET resolved_at = ? WHERE id = ?",
    [resolved ? nowIso() : null, commentId],
  );
}

export async function asyncDeleteComment(commentId: string): Promise<void> {
  await getAsyncDbAdapter().run("DELETE FROM comments WHERE id = ?", [
    commentId,
  ]);
}
