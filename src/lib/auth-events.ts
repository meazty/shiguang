import { newId, nowIso } from "@/lib/db";
import { getAsyncDbAdapter } from "@/lib/db/client";

export type AuthEvent = {
  id: string;
  accountId: string | null;
  username: string;
  method: "password" | "key";
  success: boolean;
  ip: string;
  userAgent: string;
  createdAt: string;
};

export async function recordAuthEventAsync(input: {
  accountId?: string | null;
  username?: string;
  method: "password" | "key";
  success: boolean;
  ip: string;
  userAgent: string;
}) {
  const db = getAsyncDbAdapter();
  await db.run(
    `INSERT INTO auth_events
     (id, account_id, username, method, success, ip, user_agent, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      newId(),
      input.accountId ?? null,
      input.username ?? "",
      input.method,
      input.success,
      input.ip,
      input.userAgent,
      nowIso(),
    ],
  );
  await db.run(
    `DELETE FROM auth_events WHERE id NOT IN (
       SELECT id FROM auth_events ORDER BY created_at DESC LIMIT 500
     )`,
  );
}

export async function listAuthEventsAsync(limit = 40): Promise<AuthEvent[]> {
  const rows = await getAsyncDbAdapter().all<{
    id: string;
    account_id?: string | null;
    username?: string;
    method?: string;
    success?: number | boolean;
    ip?: string;
    user_agent?: string;
    created_at: string;
  }>(
    "SELECT * FROM auth_events ORDER BY created_at DESC LIMIT ?",
    [Math.min(200, Math.max(1, limit))],
  );
  return rows.map((row) => ({
    id: row.id,
    accountId: row.account_id ?? null,
    username: row.username ?? "",
    method: row.method === "key" ? "key" : "password",
    success: Boolean(row.success),
    ip: row.ip ?? "",
    userAgent: row.user_agent ?? "",
    createdAt: new Date(String(row.created_at)).toISOString(),
  }));
}
