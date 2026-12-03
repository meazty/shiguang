/** Backoff schedule for retrying a failed page save while the client is online. */
const SAVE_RETRY_DELAYS_MS = [2_000, 4_000, 8_000, 16_000, 30_000];

export function saveRetryDelay(attempt: number): number {
  const index = Math.min(
    Math.max(attempt, 0),
    SAVE_RETRY_DELAYS_MS.length - 1,
  );
  return SAVE_RETRY_DELAYS_MS[index];
}
