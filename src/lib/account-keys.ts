import crypto from "node:crypto";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { getAccountAsync, type Account } from "@/lib/accounts";

function hash(key: string, salt: string): string {
  return crypto.scryptSync(key, salt, 32).toString("hex");
}

export type AccountKeyStatus = {
  hint: string;
  createdAt: string;
  lastUsedAt: string | null;
} | null;

export async function accountKeyStatusAsync(
  accountId: string,
): Promise<AccountKeyStatus> {
  const row = await getAsyncDbAdapter().get<{
    access_key_hint?: string | null;
    access_key_created_at?: string | null;
    access_key_last_used_at?: string | null;
    access_key_hash?: string | null;
  }>(
    "SELECT access_key_hint, access_key_created_at, access_key_last_used_at, access_key_hash FROM accounts WHERE id = ?",
    [accountId],
  );
  if (!row?.access_key_hash) return null;
  return {
    hint: row.access_key_hint ?? "",
    createdAt: row.access_key_created_at ?? "",
    lastUsedAt: row.access_key_last_used_at ?? null,
  };
}

export async function createAccountKeyAsync(
  accountId: string,
): Promise<{ key: string; hint: string; createdAt: string }> {
  const key = `sg_${crypto.randomBytes(18).toString("hex")}`;
  const salt = crypto.randomBytes(16).toString("hex");
  const createdAt = new Date().toISOString();
  const hint = key.slice(-4);
  await getAsyncDbAdapter().run(
    `UPDATE accounts
     SET access_key_hash = ?, access_key_salt = ?, access_key_hint = ?, access_key_created_at = ?, access_key_last_used_at = NULL
     WHERE id = ?`,
    [hash(key, salt), salt, hint, createdAt, accountId],
  );
  return { key, hint, createdAt };
}

export async function revokeAccountKeyAsync(accountId: string) {
  await getAsyncDbAdapter().run(
    `UPDATE accounts
     SET access_key_hash = NULL, access_key_salt = NULL, access_key_hint = NULL, access_key_created_at = NULL, access_key_last_used_at = NULL
     WHERE id = ?`,
    [accountId],
  );
}

/** Resolve a personal key to its account. Global access keys are handled elsewhere. */
export async function accountForKeyAsync(key: string): Promise<Account | null> {
  if (!key.startsWith("sg_") || key.length < 24) return null;
  const rows = await getAsyncDbAdapter().all<{
    id: string;
    access_key_hash: string;
    access_key_salt: string;
  }>(
    "SELECT id, access_key_hash, access_key_salt FROM accounts WHERE access_key_hash IS NOT NULL AND disabled_at IS NULL AND deletion_requested_at IS NULL",
  );
  for (const row of rows) {
    const expected = Buffer.from(row.access_key_hash, "hex");
    const actual = Buffer.from(hash(key, row.access_key_salt), "hex");
    if (
      expected.length === actual.length &&
      crypto.timingSafeEqual(expected, actual)
    ) {
      await getAsyncDbAdapter().run(
        "UPDATE accounts SET access_key_last_used_at = ? WHERE id = ?",
        [new Date().toISOString(), row.id],
      );
      return getAccountAsync(row.id);
    }
  }
  return null;
}
