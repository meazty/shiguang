import crypto from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { licenseKeyConfigured } from "@/lib/entitlement";

const original = process.env.SHIGUANG_LICENSE_PUBLIC_KEY;

afterEach(() => {
  if (original === undefined) delete process.env.SHIGUANG_LICENSE_PUBLIC_KEY;
  else process.env.SHIGUANG_LICENSE_PUBLIC_KEY = original;
});

describe("license public key", () => {
  it("uses the built-in public key when the env var is missing", () => {
    delete process.env.SHIGUANG_LICENSE_PUBLIC_KEY;
    expect(licenseKeyConfigured()).toBe(true);
  });

  it("allows overriding with a base64url SPKI public key", () => {
    const pair = crypto.generateKeyPairSync("ed25519");
    process.env.SHIGUANG_LICENSE_PUBLIC_KEY = pair.publicKey
      .export({ type: "spki", format: "der" })
      .toString("base64url");
    expect(licenseKeyConfigured()).toBe(true);
  });

  it("treats an invalid override as unconfigured", () => {
    process.env.SHIGUANG_LICENSE_PUBLIC_KEY = "not-a-public-key";
    expect(licenseKeyConfigured()).toBe(false);
  });
});
