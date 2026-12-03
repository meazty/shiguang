import { describe, expect, it } from "vitest";
import { saveRetryDelay } from "@/lib/save-retry";

describe("saveRetryDelay", () => {
  it("backs off from 2s and doubles", () => {
    expect(saveRetryDelay(0)).toBe(2_000);
    expect(saveRetryDelay(1)).toBe(4_000);
    expect(saveRetryDelay(2)).toBe(8_000);
    expect(saveRetryDelay(3)).toBe(16_000);
  });

  it("caps the delay at 30s", () => {
    expect(saveRetryDelay(4)).toBe(30_000);
    expect(saveRetryDelay(12)).toBe(30_000);
  });

  it("treats negative attempts as the first retry", () => {
    expect(saveRetryDelay(-3)).toBe(2_000);
  });
});
