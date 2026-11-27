import { nowIso } from "./db";
import { getAsyncDbAdapter, getDbAdapter } from "@/lib/db/client";

export function getAccountSetting(
  accountId: string,
  key: string,
  fallback: string | null = null,
): string | null {
  try {
    const row = getDbAdapter().get<{ value?: string }>(
      "SELECT value FROM account_settings WHERE account_id = ? AND key = ?",
      [accountId, key],
    );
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
  getDbAdapter().run(
    "INSERT INTO account_settings (account_id, key, value, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(account_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
    [accountId, key, value, nowIso()],
  );
}

export async function getAccountSettingAsync(
  accountId: string,
  key: string,
  fallback: string | null = null,
): Promise<string | null> {
  const row = await getAsyncDbAdapter().get<{ value?: string }>(
    "SELECT value FROM account_settings WHERE account_id = ? AND key = ?",
    [accountId, key],
  );
  return row?.value ?? fallback;
}

export async function setAccountSettingAsync(
  accountId: string,
  key: string,
  value: string,
): Promise<void> {
  await getAsyncDbAdapter().run(
    "INSERT INTO account_settings (account_id, key, value, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(account_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
    [accountId, key, value, nowIso()],
  );
}