import { describe, expect, it } from "vitest";
import {
  decryptBackup,
  encryptBackup,
  isEncryptedBackup,
} from "@/lib/backup-crypto";

describe("backup-crypto", () => {
  it("round-trips a backup with the correct password", () => {
    const data = Buffer.from("拾光备份内容 — binary \u0000\u0001 payload", "utf8");
    const encrypted = encryptBackup(data, "correct horse");
    expect(decryptBackup(encrypted, "correct horse").equals(data)).toBe(true);
  });

  it("tags the output with the SGB1 magic header", () => {
    const encrypted = encryptBackup(Buffer.from("x"), "pw");
    expect(encrypted.subarray(0, 4).toString("ascii")).toBe("SGB1");
    expect(isEncryptedBackup(encrypted)).toBe(true);
  });

  it("does not treat plain data as encrypted", () => {
    expect(isEncryptedBackup(Buffer.from("plain backup"))).toBe(false);
  });

  it("rejects a wrong password", () => {
    const encrypted = encryptBackup(Buffer.from("secret"), "right");
    expect(() => decryptBackup(encrypted, "wrong")).toThrow();
  });

  it("rejects data that is not an encrypted backup", () => {
    expect(() => decryptBackup(Buffer.from("plain"), "pw")).toThrow(
      "不是有效的加密备份",
    );
  });
});
