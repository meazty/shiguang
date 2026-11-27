import { getDb, newId, nowIso } from "@/lib/db";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { getPage } from "@/lib/pages";

export type RepeatRule = "none" | "daily" | "weekly" | "monthly";

export type Notification = {
  id: string;
  pageId: string | null;
  title: string;
  body: string;
  url: string | null;
  repeat: RepeatRule;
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
    repeat: (row.repeat ? String(row.repeat) : "none") as RepeatRule,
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
  repeat?: RepeatRule;
}): Notification {
  const id = newId();
  const due = new Date(input.dueAt);
  const dueAt = Number.isNaN(due.getTime())
    ? nowIso()
    : due.toISOString();
  getDb()
    .prepare(
      "INSERT INTO notifications (id, page_id, title, body, url, repeat, due_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .run(
      id,
      input.pageId,
      input.title,
      input.body ?? "",
      input.url ?? null,
      input.repeat ?? "none",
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
  repeat: RepeatRule = "none",
): Notification | null {
  const page = getPage(pageId);
  if (!page) return null;
  return createReminder({
    pageId,
    title: page.title.trim() || "未命名",
    body,
    dueAt,
    repeat,
  });
}

export function nextRepeatDate(
  dueAt: string,
  repeat: RepeatRule,
  after = Date.now(),
): Date | null {
  if (repeat === "none") return null;
  const base = new Date(dueAt);
  if (Number.isNaN(base.getTime())) return null;
  const next = new Date(base);
  let guard = 0;
  while (next.getTime() <= after && guard < 1000) {
    guard += 1;
    if (repeat === "daily") {
      next.setDate(next.getDate() + 1);
    } else if (repeat === "weekly") {
      next.setDate(next.getDate() + 7);
    } else {
      const day = next.getDate();
      next.setDate(1);
      next.setMonth(next.getMonth() + 1);
      const lastDay = new Date(
        next.getFullYear(),
        next.getMonth() + 1,
        0,
      ).getDate();
      next.setDate(Math.min(day, lastDay));
    }
  }
  return next;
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
  for (const row of rows) {
    const notification = asNotification(row);
    mark.run(now, notification.id);
    if (notification.repeat === "none") continue;
    if (notification.pageId && !getPage(notification.pageId)) continue;
    const next = nextRepeatDate(notification.dueAt, notification.repeat);
    if (!next) continue;
    createReminder({
      pageId: notification.pageId,
      title: notification.title,
      body: notification.body,
      url: notification.url,
      repeat: notification.repeat,
      dueAt: next.toISOString(),
    });
  }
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

export function setNotificationAccount(
  id: string,
  accountId: string,
): void {
  getDb()
    .prepare("UPDATE notifications SET account_id = ? WHERE id = ?")
    .run(accountId, id);
}

export function notificationOwned(
  id: string,
  accountId: string | undefined,
): boolean {
  if (!accountId) return true;
  const row = getDb()
    .prepare("SELECT account_id FROM notifications WHERE id = ?")
    .get(id) as { account_id?: string | null } | undefined;
  return Boolean(row && (!row.account_id || row.account_id === accountId));
}