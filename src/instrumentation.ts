export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const globalState = globalThis as typeof globalThis & {
    __shiguangCleanupStarted?: boolean;
  };
  if (globalState.__shiguangCleanupStarted) return;
  globalState.__shiguangCleanupStarted = true;

  try {
    const { databaseProvider } = await import("@/lib/database-config");
    if (databaseProvider() === "postgres") {
      const { getPostgresPool } = await import("@/lib/db/postgres-pool");
      const { ensurePostgresMigrationsAsync } = await import(
        "@/lib/db/postgres-migrate"
      );
      const result = await ensurePostgresMigrationsAsync(getPostgresPool());
      console.info(
        `[migrate] postgres applied=${result.applied.length} skipped=${result.skipped.length}${result.failed ? ` failed=${result.failed}` : ""}`,
      );
    }
  } catch (error) {
    console.error("[migrate] postgres failed", error);
  }

  const run = async () => {
    try {
      const { purgeDueAccountsAsync } = await import("@/lib/account-deletion");
      const purged = await purgeDueAccountsAsync();
      if (purged > 0) {
        console.info(`[cleanup] purged ${purged} expired account(s)`);
      }
      const { asyncPurgeExpiredTrash } = await import("@/lib/pages-async");
      const pages = await asyncPurgeExpiredTrash(30);
      if (pages > 0) {
        console.info(`[cleanup] purged ${pages} expired trash page(s)`);
      }
      const { purgeDeletedDatabases } = await import("@/lib/database-transfer");
      const databases = await purgeDeletedDatabases(30);
      if (databases > 0) {
        console.info(`[cleanup] purged ${databases} soft-deleted database(s)`);
      }
    } catch (error) {
      console.error("[cleanup] failed", error);
    }
  };

  setTimeout(() => void run(), 60_000).unref?.();
  setInterval(() => void run(), 60 * 60_000).unref?.();
  console.info("[cleanup] scheduler started");
}
