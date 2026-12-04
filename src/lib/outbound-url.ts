const METADATA_HOSTS = new Set([
  "metadata.google.internal",
  "metadata",
  "100.100.100.200",
  "fd00:ec2::254",
]);

function bareHost(hostname: string): string {
  return hostname.toLowerCase().replace(/^\[|\]$/g, "");
}

function strictMode(): boolean {
  const value = process.env.SHIGUANG_OUTBOUND_STRICT?.trim().toLowerCase();
  return value === "1" || value === "true" || value === "yes" || value === "on";
}

/** Loopback, LAN, CGNAT and IPv6 local ranges (literal addresses only). */
function privateHost(host: string): boolean {
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) {
    return true;
  }
  if (host.startsWith("::ffff:")) {
    const mapped = host.slice(7);
    if (mapped.includes(".")) return privateHost(mapped);
    const hex = mapped.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
    if (!hex) return false;
    const high = parseInt(hex[1], 16);
    const low = parseInt(hex[2], 16);
    return privateHost(
      `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`,
    );
  }
  if (host === "::" || host === "::1") return true;
  if (/^f[cd][0-9a-f]{0,2}:/i.test(host)) return true;
  if (/^fe[89ab][0-9a-f]?:/i.test(host)) return true;
  const parts = host.split(".");
  if (parts.length !== 4) return false;
  const octets = parts.map((part) => (/^\d{1,3}$/.test(part) ? Number(part) : NaN));
  if (octets.some((octet) => Number.isNaN(octet) || octet > 255)) return false;
  const [a, b] = octets;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  );
}

/** Reject URL shapes that must never reach user-configured outbound fetch. */
export function safeOutboundUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("出站地址无效");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("出站地址只支持 HTTP/HTTPS");
  }
  if (url.username || url.password) {
    throw new Error("出站地址不能包含账号密码");
  }
  const host = bareHost(url.hostname);
  if (
    METADATA_HOSTS.has(host) ||
    host.startsWith("169.254.") ||
    host === "0.0.0.0" ||
    host === "::"
  ) {
    throw new Error("不允许访问该出站地址");
  }
  if (strictMode() && privateHost(host)) {
    throw new Error("严格模式下不允许访问内网出站地址");
  }
  return url;
}
