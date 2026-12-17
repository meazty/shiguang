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

  try {
    const { migrateLegacyStorage } = await import("@/lib/storage-migration");
    const report = await migrateLegacyStorage();
    if (
      report.uploads.pending > 0 ||
      report.backups.pending > 0 ||
      report.changed
    ) {
      console.info(
        `[migrate] legacy storage uploads=${report.uploads.migrated}/${report.uploads.pending} backups=${report.backups.migrated}/${report.backups.pending} conflicts=${report.conflicts.length} failed=${report.errors.length}`,
      );
    }
    if (report.ownerMissing && report.uploads.pending > 0) {
      console.warn(
        `[migrate] ${report.uploads.pending} legacy upload(s) kept: no owner account`,
      );
    }
  } catch (error) {
    console.error("[migrate] legacy storage failed", error);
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

  const runSchedules = async () => {
    try {
      const { runScheduledTasksAsync } = await import("@/lib/schedules");
      await runScheduledTasksAsync();
    } catch (error) {
      console.error("[schedule] failed", error);
    }
  };
  setTimeout(() => void runSchedules(), 30_000).unref?.();
  setInterval(() => void runSchedules(), 60_000).unref?.();
  console.info("[schedule] scheduler started");
}
