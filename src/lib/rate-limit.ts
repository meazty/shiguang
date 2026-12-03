const MAX_KEYS = 5000;

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

/**
 * In-memory fixed-window counter. Self-hosted deployments run one process,
 * so this is enough to blunt comment spam and runaway AI calls.
 */
export function hitRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { limited: boolean; retryAfter: number } {
  const now = Date.now();
  if (buckets.size >= MAX_KEYS) {
    for (const [entry, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(entry);
    }
    if (buckets.size >= MAX_KEYS) buckets.clear();
  }
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { limited: false, retryAfter: 0 };
  }
  current.count += 1;
  if (current.count <= limit) return { limited: false, retryAfter: 0 };
  return {
    limited: true,
    retryAfter: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
  };
}

export function resetRateLimit(key?: string): void {
  if (key) buckets.delete(key);
  else buckets.clear();
}
