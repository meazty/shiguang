import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getDataDir } from "@/lib/db";

const PREFIX = "enc:v1:";

let cachedKey: Buffer | null = null;

function keyPath(): string {
  return path.join(getDataDir(), "secret.key");
}

/** Env key (any string, hashed) wins; otherwise a 0600 key file beside the DB. */
function loadKey(): Buffer {
  if (cachedKey) return cachedKey;
  const fromEnv = process.env.SHIGUANG_SECRET_KEY?.trim();
  if (fromEnv) {
    cachedKey = crypto.createHash("sha256").update(fromEnv, "utf8").digest();
    return cachedKey;
  }
  const file = keyPath();
  try {
    const raw = fs.readFileSync(file, "utf8").trim();
    if (/^[0-9a-f]{64}$/i.test(raw)) {
      cachedKey = Buffer.from(raw, "hex");
      return cachedKey;
    }
  } catch {
    /* generate below */
  }
  const key = crypto.randomBytes(32);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, key.toString("hex"), { mode: 0o600 });
  try {
    fs.chmodSync(file, 0o600);
  } catch {
    /* windows best effort */
  }
  cachedKey = key;
  return key;
}

export function encryptSecret(value: string): string {
  if (!value || value.startsWith(PREFIX)) return value;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", loadKey(), iv);
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${[
    iv.toString("base64url"),
    tag.toString("base64url"),
    data.toString("base64url"),
  ].join(".")}`;
}

/** Legacy plaintext values pass through so existing installs keep working. */
export function decryptSecret(value: string): string {
  if (!value || !value.startsWith(PREFIX)) return value;
  try {
    const [ivRaw, tagRaw, dataRaw] = value.slice(PREFIX.length).split(".");
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      loadKey(),
      Buffer.from(ivRaw, "base64url"),
    );
    decipher.setAuthTag(Buffer.from(tagRaw, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(dataRaw, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    // A lost/rotated key must not crash config reads; treat the secret as unset.
    return "";
  }
}

export function secretKeyPath(): string {
  return keyPath();
}
