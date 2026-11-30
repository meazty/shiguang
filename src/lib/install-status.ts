import fs from "node:fs";
import { getDb } from "@/lib/db";
import { databaseProvider, installConfigPath } from "@/lib/database-config";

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

export function hasInstallConfig(): boolean {
  return fs.existsSync(installConfigPath());
}

export function needsSetup(): boolean {
  if (!hasInstallConfig()) return true;
  // PostgreSQL keeps accounts in PG, so the SQLite owner check does not apply.
  return databaseProvider() === "sqlite" && !hasOwnerAccount();
}
