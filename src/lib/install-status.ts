import fs from "node:fs";
import { getDb } from "@/lib/db";
import { installConfigPath } from "@/lib/database-config";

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
  return !hasInstallConfig() || !hasOwnerAccount();
}
