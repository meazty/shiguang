import { getDb } from "@/lib/db";

export function hasOwnerAccount(): boolean {
  try {
    const row = getDb()
      .prepare("SELECT 1 AS ok FROM accounts WHERE role = 'owner' LIMIT 1")
      .get() as { ok?: number } | undefined;
    return Boolean(row?.ok);
  } catch {
    return false;
  }
}

export function needsSetup(): boolean {
  return !hasOwnerAccount();
}
