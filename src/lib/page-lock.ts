import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getDb } from "@/lib/db";
import { getAsyncDbAdapter } from "@/lib/db/client";

const COOKIE_TTL_SECONDS = 60 * 60;
const META_KEY = "page_lock_secret";

type LockRow = {
  locked?: number;
  lock_hash?: string | null;
  lock_salt?: string | null;
  lock_recovery_hash?: string | null;
  lock_recovery_salt?: string | null;
};

function lockSecret(): string {
  const db = getDb();
  const row = db
    .prepare("SELECT value FROM meta WHERE key = ?")
    .get(META_KEY) as { value?: string } | undefined;
  if (row?.value) return row.value;
  const secret = crypto.randomBytes(32).toString("hex");
  db.prepare(
    "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ).run(META_KEY, secret);
  return secret;
}

function lockRow(pageId: string): LockRow | undefined {
  return getDb()
    .prepare("SELECT locked, lock_hash, lock_salt, lock_recovery_hash, lock_recovery_salt FROM pages WHERE id = ?")
    .get(pageId) as LockRow | undefined;
}

export function hashPagePassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 32).toString("hex");
}

export function isPageLocked(pageId: string): boolean {
  return Number(lockRow(pageId)?.locked) === 1;
}

export function setPageLock(
  pageId: string,
  password: string,
  hint: string | null,
): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = hashPagePassword(password, salt);
  const recoveryCode = crypto
    .randomBytes(6)
    .toString("hex")
    .toUpperCase()
    .match(/.{4}/g)!
    .join("-");
  const recoverySalt = crypto.randomBytes(16).toString("hex");
  const recoveryHash = hashPagePassword(
    normalizeRecoveryCode(recoveryCode),
    recoverySalt,
  );
  getDb()
    .prepare(
      "UPDATE pages SET locked = TRUE, lock_hash = ?, lock_salt = ?, lock_hint = ?, lock_recovery_hash = ?, lock_recovery_salt = ? WHERE id = ?",
    )
    .run(
      hash,
      salt,
      hint?.trim().slice(0, 80) || null,
      recoveryHash,
      recoverySalt,
      pageId,
    );
  return recoveryCode;
}

function normalizeRecoveryCode(code: string): string {
  return code.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

export function verifyRecoveryCode(pageId: string, code: string): boolean {
  const row = lockRow(pageId);
  if (
    !row ||
    Number(row.locked) !== 1 ||
    !row.lock_recovery_hash ||
    !row.lock_recovery_salt
  ) {
    return false;
  }
  const expected = Buffer.from(row.lock_recovery_hash, "hex");
  const actual = Buffer.from(
    hashPagePassword(
      normalizeRecoveryCode(code),
      row.lock_recovery_salt,
    ),
    "hex",
  );
  return (
    expected.length === actual.length &&
    crypto.timingSafeEqual(expected, actual)
  );
}

export function verifyPagePassword(pageId: string, password: string): boolean {
  const row = lockRow(pageId);
  if (!row || Number(row.locked) !== 1 || !row.lock_hash || !row.lock_salt) {
    return false;
  }
  const expected = Buffer.from(row.lock_hash, "hex");
  const actual = Buffer.from(
    hashPagePassword(password, row.lock_salt),
    "hex",
  );
  return (
    expected.length === actual.length &&
    crypto.timingSafeEqual(expected, actual)
  );
}

export function clearPageLock(pageId: string): void {
  getDb()
    .prepare(
      "UPDATE pages SET locked = FALSE, lock_hash = NULL, lock_salt = NULL, lock_hint = NULL, lock_recovery_hash = NULL, lock_recovery_salt = NULL WHERE id = ?",
    )
    .run(pageId);
}

export function pageUnlockCookieName(pageId: string): string {
  return `sg_page_${pageId}`;
}

export function issuePageUnlock(pageId: string): string {
  const expires = Date.now() + COOKIE_TTL_SECONDS * 1000;
  const signature = crypto
    .createHmac("sha256", lockSecret())
    .update(`page:${pageId}:${expires}`)
    .digest("hex");
  return `${expires}.${signature}`;
}

export function verifyPageUnlock(
  pageId: string,
  value: string | undefined,
): boolean {
  if (!value) return false;
  const [expiresRaw, signature] = value.split(".");
  const expires = Number(expiresRaw);
  if (!Number.isFinite(expires) || expires < Date.now()) return false;
  const expected = crypto
    .createHmac("sha256", lockSecret())
    .update(`page:${pageId}:${expires}`)
    .digest("hex");
  if (signature.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

export async function hasPageUnlock(pageId: string): Promise<boolean> {
  const store = await cookies();
  return verifyPageUnlockAsync(
    pageId,
    store.get(pageUnlockCookieName(pageId))?.value,
  );
}

export const pageUnlockMaxAge = COOKIE_TTL_SECONDS;

async function lockSecretAsync(): Promise<string> {
  const db = getAsyncDbAdapter();
  const row = await db.get<{ value?: string }>(
    "SELECT value FROM meta WHERE key = ?",
    [META_KEY],
  );
  if (row?.value) return row.value;
  const secret = crypto.randomBytes(32).toString("hex");
  await db.run(
    "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [META_KEY, secret],
  );
  return secret;
}

async function lockRowAsync(pageId: string): Promise<LockRow | undefined> {
  const row = await getAsyncDbAdapter().get<LockRow>(
    "SELECT locked, lock_hash, lock_salt, lock_recovery_hash, lock_recovery_salt FROM pages WHERE id = ?",
    [pageId],
  );
  return row ?? undefined;
}

export async function isPageLockedAsync(pageId: string): Promise<boolean> {
  return Number((await lockRowAsync(pageId))?.locked) === 1;
}

export async function setPageLockAsync(
  pageId: string,
  password: string,
  hint: string | null,
): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = hashPagePassword(password, salt);
  const recoveryCode = crypto
    .randomBytes(6)
    .toString("hex")
    .toUpperCase()
    .match(/.{4}/g)!
    .join("-");
  const recoverySalt = crypto.randomBytes(16).toString("hex");
  const recoveryHash = hashPagePassword(
    normalizeRecoveryCode(recoveryCode),
    recoverySalt,
  );
  await getAsyncDbAdapter().run(
    "UPDATE pages SET locked = TRUE, lock_hash = ?, lock_salt = ?, lock_hint = ?, lock_recovery_hash = ?, lock_recovery_salt = ? WHERE id = ?",
    [
      hash,
      salt,
      hint?.trim().slice(0, 80) || null,
      recoveryHash,
      recoverySalt,
      pageId,
    ],
  );
  return recoveryCode;
}

export async function verifyRecoveryCodeAsync(
  pageId: string,
  code: string,
): Promise<boolean> {
  const row = await lockRowAsync(pageId);
  if (
    !row ||
    Number(row.locked) !== 1 ||
    !row.lock_recovery_hash ||
    !row.lock_recovery_salt
  ) {
    return false;
  }
  const expected = Buffer.from(row.lock_recovery_hash, "hex");
  const actual = Buffer.from(
    hashPagePassword(normalizeRecoveryCode(code), row.lock_recovery_salt),
    "hex",
  );
  return (
    expected.length === actual.length &&
    crypto.timingSafeEqual(expected, actual)
  );
}

export async function verifyPagePasswordAsync(
  pageId: string,
  password: string,
): Promise<boolean> {
  const row = await lockRowAsync(pageId);
  if (!row || Number(row.locked) !== 1 || !row.lock_hash || !row.lock_salt) {
    return false;
  }
  const expected = Buffer.from(row.lock_hash, "hex");
  const actual = Buffer.from(hashPagePassword(password, row.lock_salt), "hex");
  return (
    expected.length === actual.length &&
    crypto.timingSafeEqual(expected, actual)
  );
}

export async function clearPageLockAsync(pageId: string): Promise<void> {
  await getAsyncDbAdapter().run(
    "UPDATE pages SET locked = FALSE, lock_hash = NULL, lock_salt = NULL, lock_hint = NULL, lock_recovery_hash = NULL, lock_recovery_salt = NULL WHERE id = ?",
    [pageId],
  );
}

export async function issuePageUnlockAsync(pageId: string): Promise<string> {
  const expires = Date.now() + COOKIE_TTL_SECONDS * 1000;
  const secret = await lockSecretAsync();
  const signature = crypto
    .createHmac("sha256", secret)
    .update(`page:${pageId}:${expires}`)
    .digest("hex");
  return `${expires}.${signature}`;
}

export async function verifyPageUnlockAsync(
  pageId: string,
  value: string | undefined,
): Promise<boolean> {
  if (!value) return false;
  const [expiresRaw, signature] = value.split(".");
  const expires = Number(expiresRaw);
  if (!Number.isFinite(expires) || expires < Date.now()) return false;
  const secret = await lockSecretAsync();
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`page:${pageId}:${expires}`)
    .digest("hex");
  if (signature.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}