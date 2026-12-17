import { getAsyncDbAdapter } from "@/lib/db/client";
import { newId, nowIso } from "@/lib/db";
import type { Notification } from "@/lib/notifications";
import { asyncReadEntitlement } from "@/lib/entitlement";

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

function nextRepeatDate(
  dueAt: string,
  repeat: string,
  after = Date.now(),
): Date | null {
  if (repeat === "none") return null;
  const base = new Date(dueAt);
  if (Number.isNaN(base.getTime())) return null;
  const next = new Date(base);
  let guard = 0;
  while (next.getTime() <= after && guard < 1000) {
    guard += 1;
    if (repeat === "daily") next.setDate(next.getDate() + 1);
    else if (repeat === "weekly") next.setDate(next.getDate() + 7);
    else {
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

export async function asyncCreateReminder(input: {
  accountId?: string;
  pageId: string | null;
  title: string;
  body?: string;
  url?: string | null;
  dueAt: string;
  repeat?: string;
}): Promise<Notification> {
  const id = newId();
  const due = new Date(input.dueAt);
  const dueAt = Number.isNaN(due.getTime()) ? nowIso() : due.toISOString();
  const createdAt = nowIso();
  await getAsyncDbAdapter().run(
    "INSERT INTO notifications (id, page_id, title, body, url, repeat, due_at, created_at, account_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [
      id,
      input.pageId,
      input.title,
      input.body ?? "",
      input.url ?? null,
      input.repeat ?? "none",
      dueAt,
      createdAt,
      input.accountId ?? null,
    ],
  );
  return {
    id,
    pageId: input.pageId,
    title: input.title,
    body: input.body ?? "",
    url: input.url ?? null,
    repeat: (input.repeat ?? "none") as Notification["repeat"],
    dueAt,
    deliveredAt: null,
    readAt: null,
    createdAt,
  };
}

export async function asyncDueNotifications(
  accountId?: string,
): Promise<Notification[]> {
  const db = getAsyncDbAdapter();
  const now = nowIso();
  const rows = await db.all<Record<string, unknown>>(
    accountId
      ? "SELECT * FROM notifications WHERE delivered_at IS NULL AND due_at <= ? AND account_id = ? ORDER BY due_at ASC"
      : "SELECT * FROM notifications WHERE delivered_at IS NULL AND due_at <= ? ORDER BY due_at ASC",
    accountId ? [now, accountId] : [now],
  );
  const items = rows.map(asNotification);
  for (const item of items) {
    await db.run("UPDATE notifications SET delivered_at = ? WHERE id = ?", [
      now,
      item.id,
    ]);
    if (item.repeat === "none") continue;
    const next = nextRepeatDate(item.dueAt, item.repeat);
    if (!next) continue;
    await asyncCreateReminder({
      accountId,
      pageId: item.pageId,
      title: item.title,
      body: item.body,
      url: item.url,
      repeat: item.repeat,
      dueAt: next.toISOString(),
    });
  }
  return items;
}

export async function asyncMarkNotification(
  id: string,
  action: "read" | "unread" | "snooze" | "delete",
  minutes = 10,
  accountId?: string,
): Promise<Notification | null> {
  const db = getAsyncDbAdapter();
  const owned = await db.get<{ account_id?: string | null }>(
    "SELECT account_id FROM notifications WHERE id = ?",
    [id],
  );
  if (!owned) return null;
  if (accountId && owned.account_id && owned.account_id !== accountId) {
    return null;
  }
  if (action === "delete") {
    await db.run("DELETE FROM notifications WHERE id = ?", [id]);
    return null;
  }
  if (action === "read") {
    await db.run("UPDATE notifications SET read_at = ? WHERE id = ?", [
      nowIso(),
      id,
    ]);
  } else if (action === "unread") {
    await db.run("UPDATE notifications SET read_at = NULL WHERE id = ?", [id]);
  } else {
    const next = new Date(Date.now() + Math.max(1, minutes) * 60_000);
    await db.run(
      "UPDATE notifications SET due_at = ?, delivered_at = NULL, read_at = NULL WHERE id = ?",
      [next.toISOString(), id],
    );
  }
  const row = await db.get<Record<string, unknown>>(
    "SELECT * FROM notifications WHERE id = ?",
    [id],
  );
  return row ? asNotification(row) : null;
}

export async function asyncEnsureTrialExpiredNotice(
  ownerId: string | undefined,
): Promise<void> {
  if (!ownerId) return;
  const status = await asyncReadEntitlement();
  if (status.state !== "expired") return;
  const db = getAsyncDbAdapter();
  const marker = `${status.instanceId}:${ownerId}`;
  const sent = await db.get<{ value?: unknown }>(
    "SELECT value FROM meta WHERE key = ?",
    ["trial_expired_notice_sent"],
  );
  if (String(sent?.value ?? "") === marker) return;
  await asyncCreateReminder({
    accountId: ownerId,
    pageId: null,
    title: "拾光 Pro 试用已结束",
    body: "Pro 功能已停用，核心笔记功能不受影响。需要时可在 设置 → 许可证 激活。",
    url: "settings:license",
    dueAt: nowIso(),
  });
  await db.run(
    "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    ["trial_expired_notice_sent", marker],
  );
}
