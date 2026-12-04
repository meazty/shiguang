/** TLS may terminate at a reverse proxy; trust its forwarded scheme. */
export function isSecureRequest(request: Request): boolean {
  const forwarded = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  if (forwarded === "https") return true;
  return new URL(request.url).protocol === "https:";
}

/**
 * Only trust forwarded addresses behind a proxy that overwrites or appends
 * them; otherwise a client can rotate X-Forwarded-For to dodge rate limits.
 */
export function proxyTrusted(): boolean {
  const value = process.env.SHIGUANG_TRUST_PROXY?.trim().toLowerCase();
  return value === "1" || value === "true" || value === "yes" || value === "on";
}

/** Proxy-aware client address used for rate limiting and audit rows. */
export function clientIp(request: Request): string {
  if (!proxyTrusted()) return "direct";
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real;
  const hops =
    request.headers
      .get("x-forwarded-for")
      ?.split(",")
      .map((hop) => hop.trim())
      .filter(Boolean) ?? [];
  // The nearest proxy appends the last hop, so earlier entries stay untrusted.
  return hops.length > 0 ? hops[hops.length - 1] : "direct";
}
