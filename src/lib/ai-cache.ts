import { getDb, nowIso } from "./db";

const TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function getAICache(key: string): string | null {
  try {
    const row = getDb()
      .prepare("SELECT value, created_at FROM ai_cache WHERE key = ?")
      .get(key) as { value: string; created_at: string } | undefined;
    if (!row) return null;
    if (Date.now() - new Date(row.created_at).getTime() > TTL_MS) {
      getDb().prepare("DELETE FROM ai_cache WHERE key = ?").run(key);
      return null;
    }
    return row.value;
  } catch {
    return null;
  }
}

export function setAICache(key: string, value: string): void {
  try {
    getDb()
      .prepare(
        "INSERT INTO ai_cache (key, value, created_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, created_at = excluded.created_at",
      )
      .run(key, value, nowIso());
  } catch {
    /* cache is optional */
  }
}
