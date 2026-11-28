export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const globalState = globalThis as typeof globalThis & {
    __shiguangCleanupStarted?: boolean;
  };
  if (globalState.__shiguangCleanupStarted) return;
  globalState.__shiguangCleanupStarted = true;

  const run = async () => {
    try {
      const { purgeDueAccountsAsync } = await import("@/lib/account-deletion");
      const purged = await purgeDueAccountsAsync();
      if (purged > 0) {
        console.info(`[cleanup] purged ${purged} expired account(s)`);
      }
      const { purgeExpiredTrash } = await import("@/lib/pages");
      const pages = purgeExpiredTrash(30);
      if (pages > 0) {
        console.info(`[cleanup] purged ${pages} expired trash page(s)`);
      }
    } catch (error) {
      console.error("[cleanup] failed", error);
    }
  };

  setTimeout(() => void run(), 60_000).unref?.();
  setInterval(() => void run(), 60 * 60_000).unref?.();
  console.info("[cleanup] scheduler started");
}
