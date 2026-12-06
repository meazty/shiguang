import crypto from "node:crypto";
import { getDb } from "@/lib/db";
import { getAsyncDbAdapter } from "@/lib/db/client";

export type AuthConfig = {
  enabled: boolean;
  salt: string;
  hash: string;
  secret: string;
};

const META_KEY = "auth";
export const AUTH_COOKIE = "sg_session";
const SESSION_DAYS = 30;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

export type AuthSession = {
  id: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  userAgent: string;
  ip: string;
  current: boolean;
};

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

/**
 * A config with auth enabled but no secret (older/restored databases) would
 * sign sessions that can never verify, silently bouncing every login.
 */
function ensureSessionSecret(config: AuthConfig): string {
  if (config.secret) return config.secret;
  console.warn("[auth] session secret was missing; generated a new one");
  const secret = crypto.randomBytes(32).toString("hex");
  saveAuth({ ...config, secret });
  return secret;
}

export function issueSession(input?: {
  userAgent?: string;
  ip?: string;
  accountId?: string;
}): string {
  const config = readAuth();
  const secret = ensureSessionSecret(config);
  const id = crypto.randomUUID();
  const expires = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
  const now = new Date().toISOString();
  getDb()
    .prepare(
      "INSERT INTO auth_sessions (id, created_at, last_seen_at, expires_at, user_agent, ip, account_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .run(
      id,
      now,
      now,
      new Date(expires).toISOString(),
      (input?.userAgent ?? "").slice(0, 300),
      (input?.ip ?? "").slice(0, 80),
      input?.accountId ?? null,
    );
  const signature = crypto
    .createHmac("sha256", secret)
    .update(`v2:${id}:${expires}`)
    .digest("hex");
  return `${id}.${expires}.${signature}`;
}

export function sessionIdFromToken(value: string | undefined): string | null {
  if (!value) return null;
  const parts = value.split(".");
  return parts.length === 3 ? parts[0] : null;
}

export function verifySession(value: string | undefined): boolean {
  if (!value) return false;
  const config = readAuth();
  if (!config.secret) return false;
  const parts = value.split(".");

  // Legacy tokens (issued before session tracking) stay valid until expiry.
  if (parts.length === 2) {
    const [expiresRaw, signature] = parts;
    const expires = Number(expiresRaw);
    if (!Number.isFinite(expires) || expires < Date.now()) return false;
    const expected = crypto
      .createHmac("sha256", config.secret)
      .update(`v1:${expires}`)
      .digest("hex");
    return (
      signature.length === expected.length &&
      crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
    );
  }

  if (parts.length !== 3) return false;
  const [id, expiresRaw, signature] = parts;
  const expires = Number(expiresRaw);
  if (!Number.isFinite(expires) || expires < Date.now()) return false;
  const expected = crypto
    .createHmac("sha256", config.secret)
    .update(`v2:${id}:${expires}`)
    .digest("hex");
  if (
    signature.length !== expected.length ||
    !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
  ) {
    return false;
  }
  try {
    const row = getDb()
      .prepare(
        "SELECT revoked_at, expires_at FROM auth_sessions WHERE id = ?",
      )
      .get(id) as { revoked_at?: string | null; expires_at?: string } | undefined;
    if (!row || row.revoked_at) return false;
    if (new Date(row.expires_at ?? "").getTime() < Date.now()) return false;
    const stale = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    getDb()
      .prepare(
        "UPDATE auth_sessions SET last_seen_at = ? WHERE id = ? AND last_seen_at < ?",
      )
      .run(new Date().toISOString(), id, stale);
    return true;
  } catch {
    return false;
  }
}

export function listSessions(
  currentToken?: string,
): AuthSession[] {
  const db = getDb();
  db.prepare("DELETE FROM auth_sessions WHERE expires_at < ?").run(
    new Date().toISOString(),
  );
  const current = sessionIdFromToken(currentToken);
  return (
    db
      .prepare(
        "SELECT id, created_at, last_seen_at, expires_at, user_agent, ip, account_id FROM auth_sessions WHERE revoked_at IS NULL ORDER BY last_seen_at DESC",
      )
      .all() as Array<Record<string, unknown>>
  ).map((row) => ({
    id: String(row.id),
    createdAt: String(row.created_at),
    lastSeenAt: String(row.last_seen_at),
    expiresAt: String(row.expires_at),
    userAgent: String(row.user_agent ?? ""),
    ip: String(row.ip ?? ""),
    current: String(row.id) === current,
  }));
}

export function revokeSession(id: string): void {
  getDb()
    .prepare("UPDATE auth_sessions SET revoked_at = ? WHERE id = ?")
    .run(new Date().toISOString(), id);
}

export function revokeOtherSessions(currentToken: string | undefined): number {
  const current = sessionIdFromToken(currentToken);
  const result = current
    ? getDb()
        .prepare(
          "UPDATE auth_sessions SET revoked_at = ? WHERE id != ? AND revoked_at IS NULL",
        )
        .run(new Date().toISOString(), current)
    : getDb()
        .prepare(
          "UPDATE auth_sessions SET revoked_at = ? WHERE revoked_at IS NULL",
        )
        .run(new Date().toISOString());
  return Number(result.changes ?? 0);
}

export function revokeAllSessions(): void {
  getDb()
    .prepare(
      "UPDATE auth_sessions SET revoked_at = ? WHERE revoked_at IS NULL",
    )
    .run(new Date().toISOString());
}

export function rateLimitStatus(ip: string): {
  limited: boolean;
  retryAfter: number;
} {
  const db = getDb();
  const now = Date.now();
  db.prepare("DELETE FROM auth_attempts WHERE failed_at < ?").run(
    new Date(now - 24 * 60 * 60 * 1000).toISOString(),
  );
  const since = new Date(now - ATTEMPT_WINDOW_MS).toISOString();
  const rows = db
    .prepare(
      "SELECT failed_at FROM auth_attempts WHERE ip = ? AND failed_at >= ? ORDER BY failed_at ASC",
    )
    .all(ip, since) as Array<{ failed_at: string }>;
  if (rows.length < MAX_ATTEMPTS) {
    return { limited: false, retryAfter: 0 };
  }
  const oldest = new Date(rows[0].failed_at).getTime();
  return {
    limited: true,
    retryAfter: Math.max(
      1,
      Math.ceil((oldest + ATTEMPT_WINDOW_MS - now) / 1000),
    ),
  };
}

export function recordAuthFailure(ip: string): void {
  getDb()
    .prepare("INSERT INTO auth_attempts (id, ip, failed_at) VALUES (?, ?, ?)")
    .run(crypto.randomUUID(), ip, new Date().toISOString());
}

export function clearAuthFailures(ip: string): void {
  getDb().prepare("DELETE FROM auth_attempts WHERE ip = ?").run(ip);
}

export async function readAuthAsync(): Promise<AuthConfig> {
  const row = await getAsyncDbAdapter().get<{ value?: string }>(
    "SELECT value FROM meta WHERE key = ?",
    [META_KEY],
  );
  if (!row?.value) return defaults();
  try {
    return { ...defaults(), ...(JSON.parse(row.value) as Partial<AuthConfig>) };
  } catch {
    return defaults();
  }
}

export async function verifySessionAsync(
  value: string | undefined,
): Promise<boolean> {
  if (!value) return false;
  const config = await readAuthAsync();
  if (!config.secret) return false;
  const parts = value.split(".");
  if (parts.length === 2) {
    const [expiresRaw, signature] = parts;
    const expires = Number(expiresRaw);
    if (!Number.isFinite(expires) || expires < Date.now()) return false;
    const expected = crypto
      .createHmac("sha256", config.secret)
      .update(`v1:${expires}`)
      .digest("hex");
    return (
      signature.length === expected.length &&
      crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
    );
  }
  if (parts.length !== 3) return false;
  const [id, expiresRaw, signature] = parts;
  const expires = Number(expiresRaw);
  if (!Number.isFinite(expires) || expires < Date.now()) return false;
  const expected = crypto
    .createHmac("sha256", config.secret)
    .update(`v2:${id}:${expires}`)
    .digest("hex");
  if (
    signature.length !== expected.length ||
    !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
  ) {
    return false;
  }
  const row = await getAsyncDbAdapter().get<{
    revoked_at?: string | null;
    expires_at?: string;
  }>("SELECT revoked_at, expires_at FROM auth_sessions WHERE id = ?", [id]);
  if (!row || row.revoked_at) return false;
  if (new Date(row.expires_at ?? "").getTime() < Date.now()) return false;
  const stale = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  await getAsyncDbAdapter().run(
    "UPDATE auth_sessions SET last_seen_at = ? WHERE id = ? AND last_seen_at < ?",
    [new Date().toISOString(), id, stale],
  );
  return true;
}
export async function verifyKeyAsync(key: string): Promise<boolean> {
  const config = await readAuthAsync();
  if (!config.enabled || !config.hash || !config.salt) return false;
  const expected = Buffer.from(config.hash, "hex");
  const actual = Buffer.from(hashKey(key, config.salt), "hex");
  return (
    expected.length === actual.length &&
    crypto.timingSafeEqual(expected, actual)
  );
}

export async function issueSessionAsync(input?: {
  userAgent?: string;
  ip?: string;
  accountId?: string;
}): Promise<string> {
  const config = await readAuthAsync();
  let secret = config.secret;
  if (!secret) {
    console.warn("[auth] session secret was missing; generated a new one");
    secret = crypto.randomBytes(32).toString("hex");
    await saveAuthAsync({ ...config, secret });
    // Re-read so concurrent first logins converge on one stored secret.
    secret = (await readAuthAsync()).secret || secret;
  }
  const id = crypto.randomUUID();
  const expires = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
  const now = new Date().toISOString();
  await getAsyncDbAdapter().run(
    "INSERT INTO auth_sessions (id, created_at, last_seen_at, expires_at, user_agent, ip, account_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [
      id,
      now,
      now,
      new Date(expires).toISOString(),
      (input?.userAgent ?? "").slice(0, 300),
      (input?.ip ?? "").slice(0, 80),
      input?.accountId ?? null,
    ],
  );
  const signature = crypto
    .createHmac("sha256", secret)
    .update(`v2:${id}:${expires}`)
    .digest("hex");
  return `${id}.${expires}.${signature}`;
}

export async function rateLimitStatusAsync(ip: string): Promise<{
  limited: boolean;
  retryAfter: number;
}> {
  const db = getAsyncDbAdapter();
  const now = Date.now();
  await db.run("DELETE FROM auth_attempts WHERE failed_at < ?", [
    new Date(now - 24 * 60 * 60 * 1000).toISOString(),
  ]);
  const since = new Date(now - ATTEMPT_WINDOW_MS).toISOString();
  const rows = await db.all<{ failed_at: string }>(
    "SELECT failed_at FROM auth_attempts WHERE ip = ? AND failed_at >= ? ORDER BY failed_at ASC",
    [ip, since],
  );
  if (rows.length < MAX_ATTEMPTS) return { limited: false, retryAfter: 0 };
  const oldest = new Date(rows[0].failed_at).getTime();
  return {
    limited: true,
    retryAfter: Math.max(
      1,
      Math.ceil((oldest + ATTEMPT_WINDOW_MS - now) / 1000),
    ),
  };
}

export async function recordAuthFailureAsync(ip: string): Promise<void> {
  await getAsyncDbAdapter().run(
    "INSERT INTO auth_attempts (id, ip, failed_at) VALUES (?, ?, ?)",
    [crypto.randomUUID(), ip, new Date().toISOString()],
  );
}

export async function clearAuthFailuresAsync(ip: string): Promise<void> {
  await getAsyncDbAdapter().run("DELETE FROM auth_attempts WHERE ip = ?", [ip]);
}

export async function rateLimitUsernameAsync(
  username: string,
): Promise<{ limited: boolean; retryAfter: number }> {
  const key = username.trim().toLowerCase();
  if (!key) return { limited: false, retryAfter: 0 };
  const db = getAsyncDbAdapter();
  const now = Date.now();
  await db.run("DELETE FROM auth_account_attempts WHERE failed_at < ?", [
    new Date(now - 24 * 60 * 60 * 1000).toISOString(),
  ]);
  const since = new Date(now - ATTEMPT_WINDOW_MS).toISOString();
  const rows = await db.all<{ failed_at: string }>(
    "SELECT failed_at FROM auth_account_attempts WHERE username = ? AND failed_at >= ? ORDER BY failed_at ASC",
    [key, since],
  );
  if (rows.length < 10) return { limited: false, retryAfter: 0 };
  const oldest = new Date(rows[0].failed_at).getTime();
  return {
    limited: true,
    retryAfter: Math.max(
      1,
      Math.ceil((oldest + ATTEMPT_WINDOW_MS - now) / 1000),
    ),
  };
}

export async function recordAccountFailureAsync(
  username: string,
): Promise<void> {
  const key = username.trim().toLowerCase();
  if (!key) return;
  await getAsyncDbAdapter().run(
    "INSERT INTO auth_account_attempts (id, username, failed_at) VALUES (?, ?, ?)",
    [crypto.randomUUID(), key, new Date().toISOString()],
  );
}

export async function clearAccountFailuresAsync(
  username: string,
): Promise<void> {
  await getAsyncDbAdapter().run(
    "DELETE FROM auth_account_attempts WHERE username = ?",
    [username.trim().toLowerCase()],
  );
}
export async function saveAuthAsync(config: AuthConfig): Promise<void> {
  await getAsyncDbAdapter().run(
    "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [META_KEY, JSON.stringify(config)],
  );
}

export async function setAccessKeyAsync(key: string): Promise<void> {
  const current = await readAuthAsync();
  const salt = current.salt || crypto.randomBytes(16).toString("hex");
  const secret = current.secret || crypto.randomBytes(32).toString("hex");
  await saveAuthAsync({
    enabled: true,
    salt,
    secret,
    hash: hashKey(key, salt),
  });
}

export async function disableAuthAsync(): Promise<void> {
  const config = await readAuthAsync();
  await saveAuthAsync({ ...config, enabled: false });
}

export async function revokeAllSessionsAsync(): Promise<void> {
  await getAsyncDbAdapter().run(
    "UPDATE auth_sessions SET revoked_at = ? WHERE revoked_at IS NULL",
    [new Date().toISOString()],
  );
}

export async function revokeSessionAsync(id: string): Promise<void> {
  await getAsyncDbAdapter().run(
    "UPDATE auth_sessions SET revoked_at = ? WHERE id = ?",
    [new Date().toISOString(), id],
  );
}

export async function listSessionsAsync(
  currentToken?: string,
): Promise<AuthSession[]> {
  const db = getAsyncDbAdapter();
  await db.run("DELETE FROM auth_sessions WHERE expires_at < ?", [
    new Date().toISOString(),
  ]);
  const current = sessionIdFromToken(currentToken);
  const rows = await db.all<Record<string, unknown>>(
    "SELECT id, created_at, last_seen_at, expires_at, user_agent, ip, account_id FROM auth_sessions WHERE revoked_at IS NULL ORDER BY last_seen_at DESC",
  );
  return rows.map((row) => ({
    id: String(row.id),
    createdAt: new Date(String(row.created_at)).toISOString(),
    lastSeenAt: new Date(String(row.last_seen_at)).toISOString(),
    expiresAt: new Date(String(row.expires_at)).toISOString(),
    userAgent: String(row.user_agent ?? ""),
    ip: String(row.ip ?? ""),
    current: String(row.id) === current,
  }));
}

export async function revokeOtherSessionsAsync(
  currentToken: string | undefined,
): Promise<number> {
  const current = sessionIdFromToken(currentToken);
  const result = current
    ? await getAsyncDbAdapter().run(
        "UPDATE auth_sessions SET revoked_at = ? WHERE id != ? AND revoked_at IS NULL",
        [new Date().toISOString(), current],
      )
    : await getAsyncDbAdapter().run(
        "UPDATE auth_sessions SET revoked_at = ? WHERE revoked_at IS NULL",
        [new Date().toISOString()],
      );
  return result.changes;
}