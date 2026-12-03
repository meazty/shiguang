import { nowIso } from "./db";
import { getAsyncDbAdapter } from "@/lib/db/client";

const TTL_MS = 7 * 24 * 60 * 60 * 1000;

export async function getAICacheAsync(key: string): Promise<string | null> {
  try {
    const db = getAsyncDbAdapter();
    const row = await db.get<{ value: string; created_at: string }>(
      "SELECT value, created_at FROM ai_cache WHERE key = ?",
      [key],
    );
    if (!row) return null;
    if (Date.now() - new Date(String(row.created_at)).getTime() > TTL_MS) {
      await db.run("DELETE FROM ai_cache WHERE key = ?", [key]);
      return null;
    }
    return row.value;
  } catch {
    return null;
  }
}

export async function setAICacheAsync(
  key: string,
  value: string,
): Promise<void> {
  try {
    await getAsyncDbAdapter().run(
      "INSERT INTO ai_cache (key, value, created_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, created_at = excluded.created_at",
      [key, value, nowIso()],
    );
  } catch {
    /* cache is optional */
  }
}
