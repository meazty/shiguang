import crypto from "node:crypto";
import { newId, nowIso } from "@/lib/db";
import { getAsyncDbAdapter } from "@/lib/db/client";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomCode(): string {
  const chars = Array.from({ length: 10 }, () => {
    const index = crypto.randomInt(0, ALPHABET.length);
    return ALPHABET[index];
  });
  return `${chars.slice(0, 5).join("")}-${chars.slice(5).join("")}`;
}

function hash(code: string, salt: string): string {
  return crypto.createHash("sha256").update(`${salt}:${code}`).digest("hex");
}

function normalize(code: string): string {
  return code.replace(/[^A-Z2-9]/gi, "").toUpperCase();
}

export async function createRecoveryCodesAsync(
  accountId: string,
): Promise<string[]> {
  const db = getAsyncDbAdapter();
  await db.run("DELETE FROM account_recovery_codes WHERE account_id = ?", [
    accountId,
  ]);
  const codes = Array.from({ length: 8 }, randomCode);
  for (const code of codes) {
    const salt = crypto.randomBytes(16).toString("hex");
    await db.run(
      `INSERT INTO account_recovery_codes
       (id, account_id, code_hash, salt, used_at, created_at)
       VALUES (?, ?, ?, ?, NULL, ?)`,
      [newId(), accountId, hash(normalize(code), salt), salt, nowIso()],
    );
  }
  return codes;
}

export async function consumeRecoveryCodeAsync(
  accountId: string,
  code: string,
): Promise<boolean> {
  const normalized = normalize(code);
  if (normalized.length !== 10) return false;
  const db = getAsyncDbAdapter();
  const rows = await db.all<{ id: string; code_hash: string; salt: string }>(
    "SELECT id, code_hash, salt FROM account_recovery_codes WHERE account_id = ? AND used_at IS NULL",
    [accountId],
  );
  for (const row of rows) {
    const expected = Buffer.from(row.code_hash, "hex");
    const actual = Buffer.from(hash(normalized, row.salt), "hex");
    if (
      expected.length === actual.length &&
      crypto.timingSafeEqual(expected, actual)
    ) {
      await db.run(
        "UPDATE account_recovery_codes SET used_at = ? WHERE id = ?",
        [nowIso(), row.id],
      );
      return true;
    }
  }
  return false;
}

export async function countRecoveryCodesAsync(accountId: string) {
  const row = await getAsyncDbAdapter().get<{ count?: number | string }>(
    "SELECT COUNT(*) AS count FROM account_recovery_codes WHERE account_id = ? AND used_at IS NULL",
    [accountId],
  );
  return Number(row?.count ?? 0);
}
