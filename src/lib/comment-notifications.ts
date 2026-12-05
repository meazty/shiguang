import { newId, nowIso } from "@/lib/db";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { asyncDeliverCommentEmails } from "@/lib/comment-email";
import { extractMentions } from "@/lib/mention";
import { roleForPageAsync } from "@/lib/permissions";
import type { Account } from "@/lib/accounts";

export type CommentNotificationKind = "mention" | "reply";

export type CommentNotification = {
  id: string;
  pageId: string;
  pageTitle: string;
  commentId: string;
  kind: CommentNotificationKind;
  actorId: string | null;
  actorName: string | null;
  actorUsername: string | null;
  preview: string;
  readAt: string | null;
  createdAt: string;
};

const previewOf = (body: string): string => {
  const text = body.replace(/\s+/g, " ").trim();
  return text.length > 160 ? `${text.slice(0, 160)}…` : text;
};

async function canReadPage(
  accountId: string,
  role: string,
  pageId: string,
): Promise<boolean> {
  const account = { id: accountId, role: role === "owner" ? "owner" : "member" } as Account;
  return Boolean(await roleForPageAsync(account, pageId));
}

/** 与 roleForPageAsync 一致：页面未挂 workspace 时沿祖先找，再退回当前空间。 */
async function workspaceOwnerForPageAsync(
  pageId: string,
): Promise<string | null> {
  const db = getAsyncDbAdapter();
  let cursor: string | null = pageId;
  let workspaceId: string | null = null;
  const seen = new Set<string>();
  while (cursor && !seen.has(cursor)) {
    seen.add(cursor);
    const row: {
      workspace_id?: string | null;
      parent_id?: string | null;
    } | null = await db.get<{
      workspace_id?: string | null;
      parent_id?: string | null;
    }>("SELECT workspace_id, parent_id FROM pages WHERE id = ?", [cursor]);
    if (!row) break;
    if (row.workspace_id) {
      workspaceId = row.workspace_id;
      break;
    }
    cursor = row.parent_id ?? null;
  }
  if (!workspaceId) {
    const meta = await db.get<{ value?: string }>(
      "SELECT value FROM meta WHERE key = 'active_workspace'",
    );
    workspaceId = meta?.value ?? null;
  }
  if (workspaceId) {
    const workspace = await db.get<{ owner_account_id?: string | null }>(
      "SELECT owner_account_id FROM workspaces WHERE id = ?",
      [workspaceId],
    );
    if (workspace?.owner_account_id) return workspace.owner_account_id;
  }
  // SQLite 安装与旧数据里 workspaces.owner_account_id 可能为空，回退到唯一 owner 账号。
  const owner = await db.get<{ id?: string }>(
    "SELECT id FROM accounts WHERE role = 'owner' LIMIT 1",
  );
  return owner?.id ?? null;
}

/**
 * 新评论产生通知：正文里 @ 到的账号（需有页面读权限）收到 mention，
 * 页面协作者（成员分享、历史评论者、空间所有者）收到 reply。
 * 同一评论对同一账号只保留一条，mention 优先。
 */
export async function asyncNotifyCommentAsync(input: {
  pageId: string;
  commentId: string;
  body: string;
  author: Account | null;
}): Promise<void> {
  const db = getAsyncDbAdapter();
  const recipients = new Map<string, CommentNotificationKind>();
  const authorId = input.author?.id ?? null;

  const names = extractMentions(input.body);
  if (names.length > 0) {
    const rows = await db.all<{ id: string; role: string }>(
      `SELECT id, role FROM accounts
       WHERE lower(username) IN (${names.map(() => "?").join(",")})
         AND disabled_at IS NULL AND deletion_requested_at IS NULL`,
      names,
    );
    for (const row of rows) {
      if (row.id === authorId) continue;
      if (await canReadPage(row.id, row.role, input.pageId)) {
        recipients.set(row.id, "mention");
      }
    }
  }

  const collaboratorIds = new Set<string>();
  const collaborators = await db.all<{ id: string }>(
    `SELECT DISTINCT account_id AS id FROM page_permissions
      WHERE page_id = ? AND account_id IS NOT NULL
     UNION
     SELECT DISTINCT author_id AS id FROM comments
      WHERE page_id = ? AND author_id IS NOT NULL`,
    [input.pageId, input.pageId],
  );
  for (const row of collaborators) collaboratorIds.add(row.id);
  const ownerId = await workspaceOwnerForPageAsync(input.pageId);
  if (ownerId) collaboratorIds.add(ownerId);
  if (collaboratorIds.size > 0) {
    const ids = [...collaboratorIds];
    const rows = await db.all<{ id: string; role: string }>(
      `SELECT id, role FROM accounts
       WHERE id IN (${ids.map(() => "?").join(",")})
         AND disabled_at IS NULL AND deletion_requested_at IS NULL`,
      ids,
    );
    for (const row of rows) {
      if (row.id === authorId || recipients.has(row.id)) continue;
      if (await canReadPage(row.id, row.role, input.pageId)) {
        recipients.set(row.id, "reply");
      }
    }
  }

  if (recipients.size === 0) return;
  const createdAt = nowIso();
  const page = await db.get<{ title?: string }>(
    "SELECT title FROM pages WHERE id = ?",
    [input.pageId],
  );
  const emailRecipients = new Map<string, CommentNotificationKind>();
  for (const [accountId, kind] of recipients) {
    const result = await db.run(
      `INSERT INTO comment_notifications
         (id, account_id, page_id, comment_id, kind, actor_id, read_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL, ?)
       ON CONFLICT(comment_id, account_id) DO NOTHING`,
      [newId(), accountId, input.pageId, input.commentId, kind, authorId, createdAt],
    );
    if (result.changes > 0) emailRecipients.set(accountId, kind);
  }
  if (emailRecipients.size > 0) {
    void asyncDeliverCommentEmails({
      pageId: input.pageId,
      pageTitle: String(page?.title ?? ""),
      preview: previewOf(input.body),
      actorId: authorId,
      actorName: input.author
        ? input.author.displayName || input.author.username
        : "有人",
      recipients: emailRecipients,
    });
  }
}

export async function asyncListCommentNotifications(
  accountId: string,
  limit = 50,
): Promise<CommentNotification[]> {
  const rows = await getAsyncDbAdapter().all<Record<string, unknown>>(
    `SELECT n.id, n.page_id, COALESCE(p.title, '') AS page_title, n.comment_id,
            n.kind, n.actor_id, n.read_at, n.created_at,
            COALESCE(NULLIF(a.display_name, ''), a.username) AS actor_name,
            a.username AS actor_username,
            COALESCE(c.body, '') AS preview
       FROM comment_notifications n
       LEFT JOIN pages p ON p.id = n.page_id
       LEFT JOIN comments c ON c.id = n.comment_id
       LEFT JOIN accounts a ON a.id = n.actor_id
      WHERE n.account_id = ?
      ORDER BY n.created_at DESC
      LIMIT ?`,
    [accountId, limit],
  );
  return rows.map((row) => ({
    id: String(row.id),
    pageId: String(row.page_id),
    pageTitle: String(row.page_title ?? ""),
    commentId: String(row.comment_id),
    kind: row.kind === "reply" ? "reply" : "mention",
    actorId: row.actor_id ? String(row.actor_id) : null,
    actorName: row.actor_name ? String(row.actor_name) : null,
    actorUsername: row.actor_username ? String(row.actor_username) : null,
    preview: previewOf(String(row.preview ?? "")),
    readAt: row.read_at ? new Date(String(row.read_at)).toISOString() : null,
    createdAt: new Date(String(row.created_at)).toISOString(),
  }));
}

export async function asyncUnreadCommentNotifications(
  accountId: string,
): Promise<number> {
  const row = await getAsyncDbAdapter().get<{ n?: number | string }>(
    "SELECT COUNT(*) AS n FROM comment_notifications WHERE account_id = ? AND read_at IS NULL",
    [accountId],
  );
  return Number(row?.n ?? 0);
}

export async function asyncMarkCommentNotification(
  id: string,
  accountId: string,
  read: boolean,
): Promise<boolean> {
  const db = getAsyncDbAdapter();
  const row = await db.get<{ id: string }>(
    "SELECT id FROM comment_notifications WHERE id = ? AND account_id = ?",
    [id, accountId],
  );
  if (!row) return false;
  await db.run("UPDATE comment_notifications SET read_at = ? WHERE id = ?", [
    read ? nowIso() : null,
    id,
  ]);
  return true;
}

export async function asyncMarkAllCommentNotificationsRead(
  accountId: string,
): Promise<void> {
  await getAsyncDbAdapter().run(
    "UPDATE comment_notifications SET read_at = ? WHERE account_id = ? AND read_at IS NULL",
    [nowIso(), accountId],
  );
}
