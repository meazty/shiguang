import fs from "node:fs";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { installConfigPath } from "@/lib/database-config";

export async function hasOwnerAccountAsync(): Promise<boolean> {
  try {
    const row = await getAsyncDbAdapter().get<{ ok?: number }>(
      "SELECT 1 AS ok FROM accounts WHERE role = 'owner' LIMIT 1",
    );
    return Boolean(row?.ok);
  } catch {
    return false;
  }
}

export function hasInstallConfig(): boolean {
  return fs.existsSync(installConfigPath());
}

export async function needsSetupAsync(): Promise<boolean> {
  // The owner account is the source of truth: a missing install.json must not
  // reopen the setup flow for an already initialized database.
  return !(await hasOwnerAccountAsync());
}
