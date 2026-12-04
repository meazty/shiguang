import { afterEach, describe, expect, it } from "vitest";
import { safeOutboundUrl } from "@/lib/outbound-url";

describe("safeOutboundUrl", () => {
  afterEach(() => {
    delete process.env.SHIGUANG_OUTBOUND_STRICT;
  });

  it("allows normal http and https endpoints", () => {
    expect(safeOutboundUrl("https://api.openai.com/v1").hostname).toBe(
      "api.openai.com",
    );
    expect(safeOutboundUrl("http://localhost:11434/v1").hostname).toBe(
      "localhost",
    );
  });

  it("rejects non-http schemes and embedded credentials", () => {
    expect(() => safeOutboundUrl("file:///etc/passwd")).toThrow();
    expect(() => safeOutboundUrl("ftp://example.com")).toThrow();
    expect(() => safeOutboundUrl("https://user:pass@example.com")).toThrow();
  });

  it("allows LAN targets by default and blocks them in strict mode", () => {
    expect(safeOutboundUrl("http://192.168.1.10:8080/").hostname).toBe(
      "192.168.1.10",
    );
    expect(safeOutboundUrl("http://localhost:11434/v1").hostname).toBe(
      "localhost",
    );
    process.env.SHIGUANG_OUTBOUND_STRICT = "1";
    for (const target of [
      "http://localhost:11434/v1",
      "http://127.0.0.1:8080/",
      "http://10.0.0.8/",
      "http://172.16.4.2/",
      "http://192.168.1.10/",
      "http://100.64.0.1/",
      "http://nas.local/",
      "http://[::1]:3210/",
      "http://[fd12::1]/",
      "http://[fe80::1]/",
      "http://[::ffff:192.168.1.1]/",
    ]) {
      expect(() => safeOutboundUrl(target), target).toThrow();
    }
    expect(() => safeOutboundUrl("https://api.openai.com/v1")).not.toThrow();
    expect(() => safeOutboundUrl("http://8.8.8.8/")).not.toThrow();
  });

  it("rejects cloud metadata and link-local addresses", () => {
    expect(() => safeOutboundUrl("http://169.254.169.254/latest")).toThrow();
    expect(() => safeOutboundUrl("http://169.254.170.2/creds")).toThrow();
    expect(() => safeOutboundUrl("http://100.100.100.200/")).toThrow();
    expect(() =>
      safeOutboundUrl("http://metadata.google.internal/computeMetadata"),
    ).toThrow();
    expect(() => safeOutboundUrl("http://[fd00:ec2::254]/")).toThrow();
  });
});
