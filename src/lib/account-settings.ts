import { getDb, nowIso } from "./db";

export function getAccountSetting(
  accountId: string,
  key: string,
  fallback: string | null = null,
): string | null {
  try {
    const row = getDb()
      .prepare(
        "SELECT value FROM account_settings WHERE account_id = ? AND key = ?",
      )
      .get(accountId, key) as { value?: string } | undefined;
    return row?.value ?? fallback;
  } catch {
    return fallback;
  }
}

export function setAccountSetting(
  accountId: string,
  key: string,
  value: string,
): void {
  getDb()
    .prepare(
      "INSERT INTO account_settings (account_id, key, value, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(account_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
    )
    .run(accountId, key, value, nowIso());
}
