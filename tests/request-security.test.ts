import { afterEach, describe, expect, it } from "vitest";
import {
  clientIp,
  isSecureRequest,
  proxyTrusted,
} from "@/lib/request-security";

function request(headers: Record<string, string>, url = "http://lan:3210/") {
  return new Request(url, { method: "POST", headers });
}

describe("request-security", () => {
  afterEach(() => {
    delete process.env.SHIGUANG_TRUST_PROXY;
  });

  it("ignores forwarded headers unless the proxy is trusted", () => {
    expect(proxyTrusted()).toBe(false);
    expect(
      clientIp(request({ "x-forwarded-for": "1.2.3.4", "x-real-ip": "5.6.7.8" })),
    ).toBe("direct");
  });

  it("uses the last forwarded hop behind a trusted proxy", () => {
    process.env.SHIGUANG_TRUST_PROXY = "1";
    expect(proxyTrusted()).toBe(true);
    expect(
      clientIp(request({ "x-forwarded-for": "spoofed, 203.0.113.9, 10.0.0.2" })),
    ).toBe("10.0.0.2");
  });

  it("prefers X-Real-IP and falls back to direct", () => {
    process.env.SHIGUANG_TRUST_PROXY = "true";
    expect(
      clientIp(request({ "x-real-ip": "203.0.113.7", "x-forwarded-for": "1.1.1.1" })),
    ).toBe("203.0.113.7");
    expect(clientIp(request({}))).toBe("direct");
  });

  it("detects HTTPS behind a TLS-terminating proxy", () => {
    expect(isSecureRequest(request({ "x-forwarded-proto": "https, http" }))).toBe(
      true,
    );
    expect(isSecureRequest(request({}))).toBe(false);
    expect(isSecureRequest(request({}, "https://lan:3210/"))).toBe(true);
  });
});
