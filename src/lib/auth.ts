import crypto from "node:crypto";
import { getDb } from "@/lib/db";

export type AuthConfig = {
  enabled: boolean;
  salt: string;
  hash: string;
  secret: string;
};

const META_KEY = "auth";
export const AUTH_COOKIE = "sg_session";
const SESSION_DAYS = 30;

function defaults(): AuthConfig {
  return { enabled: false, salt: "", hash: "", secret: "" };
}

export function readAuth(): AuthConfig {
  try {
    const row = getDb()
      .prepare("SELECT value FROM meta WHERE key = ?")
      .get(META_KEY) as { value?: string } | undefined;
    if (!row?.value) return defaults();
    return { ...defaults(), ...(JSON.parse(row.value) as Partial<AuthConfig>) };
  } catch {
    return defaults();
  }
}

export function saveAuth(config: AuthConfig): void {
  getDb()
    .prepare(
      "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    )
    .run(META_KEY, JSON.stringify(config));
}

export function hashKey(key: string, salt: string): string {
  return crypto.scryptSync(key, salt, 32).toString("hex");
}

export function setAccessKey(key: string): void {
  const current = readAuth();
  const salt = current.salt || crypto.randomBytes(16).toString("hex");
  const secret = current.secret || crypto.randomBytes(32).toString("hex");
  saveAuth({
    enabled: true,
    salt,
    secret,
    hash: hashKey(key, salt),
  });
}

export function verifyKey(key: string): boolean {
  const config = readAuth();
  if (!config.enabled || !config.hash || !config.salt) return false;
  const expected = Buffer.from(config.hash, "hex");
  const actual = Buffer.from(hashKey(key, config.salt), "hex");
  return (
    expected.length === actual.length &&
    crypto.timingSafeEqual(expected, actual)
  );
}

export function disableAuth(): void {
  const config = readAuth();
  saveAuth({ ...config, enabled: false });
}

export function issueSession(): string {
  const config = readAuth();
  const expires = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
  const payload = `v1:${expires}`;
  const signature = crypto
    .createHmac("sha256", config.secret)
    .update(payload)
    .digest("hex");
  return `${expires}.${signature}`;
}

export function verifySession(value: string | undefined): boolean {
  if (!value) return false;
  const config = readAuth();
  if (!config.secret) return false;
  const [expiresRaw, signature] = value.split(".");
  const expires = Number(expiresRaw);
  if (!Number.isFinite(expires) || expires < Date.now()) return false;
  const expected = crypto
    .createHmac("sha256", config.secret)
    .update(`v1:${expires}`)
    .digest("hex");
  if (signature.length !== expected.length) return false;
  return crypto.timingSafeEqual(
    Buffer.from(signature),
    Buffer.from(expected),
  );
}
