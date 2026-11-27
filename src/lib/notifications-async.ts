import { getAsyncDbAdapter } from "@/lib/db/client";
import type { Notification } from "@/lib/notifications";

function asNotification(row: Record<string, unknown>): Notification {
  return {
    id: String(row.id),
    pageId: row.page_id ? String(row.page_id) : null,
    title: String(row.title ?? ""),
    body: String(row.body ?? ""),
    url: row.url ? String(row.url) : null,
    repeat: (row.repeat ? String(row.repeat) : "none") as Notification["repeat"],
    dueAt: new Date(String(row.due_at)).toISOString(),
    deliveredAt: row.delivered_at
      ? new Date(String(row.delivered_at)).toISOString()
      : null,
    readAt: row.read_at ? new Date(String(row.read_at)).toISOString() : null,
    createdAt: new Date(String(row.created_at)).toISOString(),
  };
}

export async function asyncListNotifications(
  limit = 100,
  accountId?: string,
): Promise<Notification[]> {
  const rows = await getAsyncDbAdapter().all<Record<string, unknown>>(
    accountId
      ? "SELECT * FROM notifications WHERE account_id = ? ORDER BY due_at ASC LIMIT ?"
      : "SELECT * FROM notifications ORDER BY due_at ASC LIMIT ?",
    accountId ? [accountId, limit] : [limit],
  );
  return rows.map(asNotification);
}
