import { getDb, newId, nowIso } from "@/lib/db";

export type InboxItem = {
  id: string;
  content: string;
  createdAt: string;
};

export function listInbox(): InboxItem[] {
  const rows = getDb()
    .prepare("SELECT id, content, created_at FROM inbox_items ORDER BY created_at DESC")
    .all() as Array<{ id: string; content: string; created_at: string }>;
  return rows.map((row) => ({
    id: row.id,
    content: row.content,
    createdAt: row.created_at,
  }));
}

export function addInboxItem(content: string): InboxItem {
  const text = content.trim().slice(0, 20000);
  if (!text) throw new Error("内容为空");
  const id = newId();
  const createdAt = nowIso();
  getDb()
    .prepare("INSERT INTO inbox_items (id, content, created_at) VALUES (?, ?, ?)")
    .run(id, text, createdAt);
  return { id, content: text, createdAt };
}

export function removeInboxItem(id: string): void {
  getDb().prepare("DELETE FROM inbox_items WHERE id = ?").run(id);
}
