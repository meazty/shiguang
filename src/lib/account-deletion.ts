import fs from "node:fs/promises";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { getUploadsDir } from "@/lib/db";
import { databaseProvider } from "@/lib/database-config";
import { deleteAccountObjects, readStorageConfigAsync } from "@/lib/s3";

const GRACE_MS = 7 * 24 * 60 * 60 * 1000;

export async function deletionStatusAsync(accountId: string) {
  const row = await getAsyncDbAdapter().get<{
    deletion_requested_at?: string | null;
    role?: string;
  }>("SELECT deletion_requested_at, role FROM accounts WHERE id = ?", [
    accountId,
  ]);
  if (!row?.deletion_requested_at) return null;
  const requested = new Date(row.deletion_requested_at).getTime();
  return {
    requestedAt: row.deletion_requested_at,
    deleteAt: new Date(requested + GRACE_MS).toISOString(),
  };
}

export async function requestAccountDeletionAsync(accountId: string) {
  const row = await getAsyncDbAdapter().get<{ role?: string }>(
    "SELECT role FROM accounts WHERE id = ?",
    [accountId],
  );
  if (!row) throw new Error("账号不存在");
  if (row.role === "owner") throw new Error("管理员账号不能注销");
  const now = new Date().toISOString();
  await getAsyncDbAdapter().run(
    "UPDATE accounts SET deletion_requested_at = ? WHERE id = ?",
    [now, accountId],
  );
  return deletionStatusAsync(accountId);
}

export async function cancelAccountDeletionAsync(accountId: string) {
  await getAsyncDbAdapter().run(
    "UPDATE accounts SET deletion_requested_at = NULL WHERE id = ?",
    [accountId],
  );
}

async function purgeAccountAsync(accountId: string) {
  const db = getAsyncDbAdapter();
  const storage = await readStorageConfigAsync(accountId);
  // Only workspaces this account owns are theirs to delete. Shared workspaces
  // owned by others must survive with the membership row removed.
  const owned = await db.all<{ id: string }>(
    "SELECT id FROM workspaces WHERE owner_account_id = ?",
    [accountId],
  );
  for (const workspace of owned) {
    if (databaseProvider() === "sqlite") {
      await db.run(
        "DELETE FROM page_fts WHERE page_id IN (SELECT id FROM pages WHERE workspace_id = ?)",
        [workspace.id],
      );
    }
    await db.run("DELETE FROM pages WHERE workspace_id = ?", [workspace.id]);
    await db.run("DELETE FROM workspace_members WHERE workspace_id = ?", [
      workspace.id,
    ]);
    await db.run("DELETE FROM workspaces WHERE id = ?", [workspace.id]);
  }
  await db.run("DELETE FROM workspace_members WHERE account_id = ?", [accountId]);
  await db.run("DELETE FROM page_permissions WHERE account_id = ?", [accountId]);
  await db.run("DELETE FROM account_settings WHERE account_id = ?", [accountId]);
  await db.run("DELETE FROM notifications WHERE account_id = ?", [accountId]);
  await db.run("DELETE FROM comment_notifications WHERE account_id = ?", [
    accountId,
  ]);
  await db.run("DELETE FROM comments WHERE author_id = ?", [accountId]);
  await db.run("DELETE FROM inbox_items WHERE account_id = ?", [accountId]);
  await db.run("DELETE FROM file_permissions WHERE account_id = ?", [accountId]);
  await db.run("DELETE FROM account_recovery_codes WHERE account_id = ?", [
    accountId,
  ]);
  await db.run("DELETE FROM auth_sessions WHERE account_id = ?", [accountId]);
  await db.run("DELETE FROM accounts WHERE id = ?", [accountId]);

  await fs.rm(getUploadsDir(accountId), { recursive: true, force: true });
  try {
    await deleteAccountObjects(accountId, storage);
  } catch {
    /* S3 cleanup is best-effort */
  }
}

/** Delete accounts whose 7-day grace period has expired. */
export async function purgeDueAccountsAsync(): Promise<number> {
  const cutoff = new Date(Date.now() - GRACE_MS).toISOString();
  const rows = await getAsyncDbAdapter().all<{ id: string }>(
    "SELECT id FROM accounts WHERE deletion_requested_at IS NOT NULL AND deletion_requested_at <= ? AND role != 'owner'",
    [cutoff],
  );
  for (const row of rows) {
    await purgeAccountAsync(row.id);
  }
  return rows.length;
}
