import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  generateTotpSecret,
  totpUri,
  verifyTotp,
  verifyTotpStep,
} from "@/lib/totp";

// RFC 6238 test key "12345678901234567890" in base32.
const RFC_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

describe("totp", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("generates a base32 secret that decodes to 20 bytes", () => {
    const secret = generateTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]+$/);
    // 20 bytes -> 32 base32 characters.
    expect(secret).toHaveLength(32);
  });

  it("builds a standard otpauth URI", () => {
    const uri = totpUri("拾光", "me@example.com", RFC_SECRET);
    expect(uri.startsWith("otpauth://totp/")).toBe(true);
    const params = new URL(uri.replace("otpauth://", "https://")).searchParams;
    expect(params.get("secret")).toBe(RFC_SECRET);
    expect(params.get("issuer")).toBe("拾光");
    expect(params.get("algorithm")).toBe("SHA1");
    expect(params.get("digits")).toBe("6");
    expect(params.get("period")).toBe("30");
  });

  it("verifies the RFC 6238 vector at T=59s", () => {
    vi.setSystemTime(59_000);
    expect(verifyTotp(RFC_SECRET, "287082", 0)).toBe(true);
  });

  it("accepts the previous step within the window", () => {
    // Counter 2 at T=89s; the counter-1 code is only valid with a window.
    vi.setSystemTime(89_000);
    expect(verifyTotp(RFC_SECRET, "287082", 0)).toBe(false);
    expect(verifyTotp(RFC_SECRET, "287082", 1)).toBe(true);
  });

  it("returns the matched time step so replays can be rejected", () => {
    vi.setSystemTime(59_000);
    expect(verifyTotpStep(RFC_SECRET, "287082", 0)).toBe(1);
    vi.setSystemTime(89_000);
    expect(verifyTotpStep(RFC_SECRET, "287082", 1)).toBe(1);
    expect(verifyTotpStep(RFC_SECRET, "000000", 1)).toBeNull();
  });

  it("rejects malformed codes", () => {
    vi.setSystemTime(59_000);
    expect(verifyTotp(RFC_SECRET, "12345", 1)).toBe(false);
    expect(verifyTotp(RFC_SECRET, "abcdef", 1)).toBe(false);
  });
});
