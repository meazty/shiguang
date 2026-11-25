import { getDb, newId, nowIso } from "@/lib/db";
import { getPage } from "@/lib/pages";

export type Notification = {
  id: string;
  pageId: string | null;
  title: string;
  body: string;
  url: string | null;
  dueAt: string;
  deliveredAt: string | null;
  readAt: string | null;
  createdAt: string;
};

type Row = Record<string, unknown>;

function asNotification(row: Row): Notification {
  return {
    id: String(row.id),
    pageId: row.page_id ? String(row.page_id) : null,
    title: String(row.title ?? ""),
    body: String(row.body ?? ""),
    url: row.url ? String(row.url) : null,
    dueAt: String(row.due_at),
    deliveredAt: row.delivered_at ? String(row.delivered_at) : null,
    readAt: row.read_at ? String(row.read_at) : null,
    createdAt: String(row.created_at),
  };
}

export function listNotifications(limit = 100): Notification[] {
  return (
    getDb()
      .prepare("SELECT * FROM notifications ORDER BY due_at ASC LIMIT ?")
      .all(limit) as Row[]
  ).map(asNotification);
}

export function unreadNotificationCount(): number {
  const row = getDb()
    .prepare(
      "SELECT COUNT(*) AS n FROM notifications WHERE read_at IS NULL AND due_at <= ?",
    )
    .get(nowIso()) as { n?: number } | undefined;
  return Number(row?.n ?? 0);
}

export function createReminder(input: {
  pageId: string | null;
  title: string;
  body?: string;
  url?: string | null;
  dueAt: string;
}): Notification {
  const id = newId();
  const due = new Date(input.dueAt);
  const dueAt = Number.isNaN(due.getTime())
    ? nowIso()
    : due.toISOString();
  getDb()
    .prepare(
      "INSERT INTO notifications (id, page_id, title, body, url, due_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .run(
      id,
      input.pageId,
      input.title,
      input.body ?? "",
      input.url ?? null,
      dueAt,
      nowIso(),
    );
  const row = getDb()
    .prepare("SELECT * FROM notifications WHERE id = ?")
    .get(id) as Row;
  return asNotification(row);
}

export function createPageReminder(
  pageId: string,
  dueAt: string,
  body = "",
): Notification | null {
  const page = getPage(pageId);
  if (!page) return null;
  return createReminder({
    pageId,
    title: page.title.trim() || "未命名",
    body,
    dueAt,
  });
}

export function dueNotifications(): Notification[] {
  const db = getDb();
  const now = nowIso();
  const rows = db
    .prepare(
      "SELECT * FROM notifications WHERE delivered_at IS NULL AND due_at <= ? ORDER BY due_at ASC",
    )
    .all(now) as Row[];
  if (rows.length === 0) return [];
  const mark = db.prepare(
    "UPDATE notifications SET delivered_at = ? WHERE id = ?",
  );
  for (const row of rows) mark.run(now, String(row.id));
  return rows.map(asNotification);
}

export function markNotification(
  id: string,
  action: "read" | "unread" | "snooze" | "delete",
  minutes = 10,
): Notification | null {
  const db = getDb();
  if (action === "delete") {
    db.prepare("DELETE FROM notifications WHERE id = ?").run(id);
    return null;
  }
  if (action === "read") {
    db.prepare("UPDATE notifications SET read_at = ? WHERE id = ?").run(
      nowIso(),
      id,
    );
  } else if (action === "unread") {
    db.prepare("UPDATE notifications SET read_at = NULL WHERE id = ?").run(id);
  } else {
    const next = new Date(Date.now() + Math.max(1, minutes) * 60_000);
    db.prepare(
      "UPDATE notifications SET due_at = ?, delivered_at = NULL, read_at = NULL WHERE id = ?",
    ).run(next.toISOString(), id);
  }
  const row = db
    .prepare("SELECT * FROM notifications WHERE id = ?")
    .get(id) as Row | undefined;
  return row ? asNotification(row) : null;
}
