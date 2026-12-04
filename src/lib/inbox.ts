import { newId, nowIso } from "@/lib/db";
import { getAsyncDbAdapter } from "@/lib/db/client";

export type InboxItem = {
  id: string;
  content: string;
  createdAt: string;
};

export async function listInboxAsync(accountId: string): Promise<InboxItem[]> {
  const rows = await getAsyncDbAdapter().all<{
    id: string;
    content: string;
    created_at: string;
  }>(
    "SELECT id, content, created_at FROM inbox_items WHERE account_id = ? ORDER BY created_at DESC",
    [accountId],
  );
  return rows.map((row) => ({
    id: row.id,
    content: row.content,
    createdAt: new Date(String(row.created_at)).toISOString(),
  }));
}

export async function addInboxItemAsync(
  content: string,
  accountId: string,
): Promise<InboxItem> {
  const text = content.trim().slice(0, 20000);
  if (!text) throw new Error("内容为空");
  const id = newId();
  const createdAt = nowIso();
  await getAsyncDbAdapter().run(
    "INSERT INTO inbox_items (id, account_id, content, created_at) VALUES (?, ?, ?, ?)",
    [id, accountId, text, createdAt],
  );
  return { id, content: text, createdAt };
}

export async function removeInboxItemAsync(
  id: string,
  accountId: string,
): Promise<void> {
  await getAsyncDbAdapter().run(
    "DELETE FROM inbox_items WHERE id = ? AND account_id = ?",
    [id, accountId],
  );
}
