import { afterEach, describe, expect, it, vi } from "vitest";
import { hitRateLimit, resetRateLimit } from "@/lib/rate-limit";

afterEach(() => {
  resetRateLimit();
  vi.useRealTimers();
});

describe("rate-limit", () => {
  it("allows requests up to the limit and blocks the next one", () => {
    for (let index = 0; index < 3; index += 1) {
      expect(hitRateLimit("k", 3, 60_000).limited).toBe(false);
    }
    const blocked = hitRateLimit("k", 3, 60_000);
    expect(blocked.limited).toBe(true);
    expect(blocked.retryAfter).toBeGreaterThan(0);
  });

  it("separates keys and resets after the window", () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    expect(hitRateLimit("a", 1, 1_000).limited).toBe(false);
    expect(hitRateLimit("b", 1, 1_000).limited).toBe(false);
    expect(hitRateLimit("a", 1, 1_000).limited).toBe(true);
    vi.setSystemTime(1_001);
    expect(hitRateLimit("a", 1, 1_000).limited).toBe(false);
  });
});
