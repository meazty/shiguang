import crypto from "node:crypto";

const MAGIC = Buffer.from("SGB1");
const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export function encryptBackup(data: Buffer, password: string): Buffer {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(password, salt, 32, SCRYPT);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([MAGIC, salt, iv, cipher.getAuthTag(), ciphertext]);
}

export function isEncryptedBackup(data: Buffer): boolean {
  return data.length > 4 && data.subarray(0, 4).equals(MAGIC);
}

export function decryptBackup(data: Buffer, password: string): Buffer {
  if (!isEncryptedBackup(data) || data.length < 4 + 16 + 12 + 16) {
    throw new Error("不是有效的加密备份");
  }
  const salt = data.subarray(4, 20);
  const iv = data.subarray(20, 32);
  const tag = data.subarray(32, 48);
  const ciphertext = data.subarray(48);
  const key = crypto.scryptSync(password, salt, 32, SCRYPT);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } catch {
    throw new Error("密码不正确或备份已损坏");
  }
}
