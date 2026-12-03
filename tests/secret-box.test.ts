import { afterEach, describe, expect, it, vi } from "vitest";

async function load(key?: string) {
  vi.resetModules();
  if (key === undefined) delete process.env.SHIGUANG_SECRET_KEY;
  else process.env.SHIGUANG_SECRET_KEY = key;
  return import("@/lib/secret-box");
}

describe("secret-box", () => {
  afterEach(() => {
    delete process.env.SHIGUANG_SECRET_KEY;
    vi.resetModules();
  });

  it("round-trips a secret through AES-256-GCM", async () => {
    const { encryptSecret, decryptSecret } = await load("unit-test-key");
    const cipher = encryptSecret("s3-access-secret");
    expect(cipher.startsWith("enc:v1:")).toBe(true);
    expect(cipher).not.toContain("s3-access-secret");
    expect(decryptSecret(cipher)).toBe("s3-access-secret");
  });

  it("uses a fresh IV so the same plaintext encrypts differently", async () => {
    const { encryptSecret } = await load("unit-test-key");
    expect(encryptSecret("same")).not.toBe(encryptSecret("same"));
  });

  it("leaves already-encrypted values untouched", async () => {
    const { encryptSecret } = await load("unit-test-key");
    const once = encryptSecret("value");
    expect(encryptSecret(once)).toBe(once);
  });

  it("passes through empty strings and legacy plaintext", async () => {
    const { encryptSecret, decryptSecret } = await load("unit-test-key");
    expect(encryptSecret("")).toBe("");
    expect(decryptSecret("")).toBe("");
    expect(decryptSecret("legacy-plain-text")).toBe("legacy-plain-text");
  });

  it("fails closed when the ciphertext comes from another key", async () => {
    const first = await load("key-one");
    const cipher = first.encryptSecret("top-secret");
    const second = await load("key-two");
    expect(second.decryptSecret(cipher)).toBe("");
  });

  it("detects tampering via the auth tag", async () => {
    const { encryptSecret, decryptSecret } = await load("unit-test-key");
    const cipher = encryptSecret("top-secret");
    const tampered = cipher.slice(0, -2) + (cipher.endsWith("A") ? "BB" : "AA");
    expect(decryptSecret(tampered)).toBe("");
  });
});
