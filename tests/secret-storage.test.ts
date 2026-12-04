import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

type Adapter = {
  get<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
  run(sql: string, params?: unknown[]): Promise<{ changes: number }>;
};

let dir = "";
let db: Adapter;
let s3: typeof import("@/lib/s3");
let ai: typeof import("@/lib/ai");
let webdav: typeof import("@/lib/webdav");

async function metaValue(key: string): Promise<string> {
  const row = await db.get<{ value?: string }>(
    "SELECT value FROM meta WHERE key = ?",
    [key],
  );
  return row?.value ?? "";
}

function expectEncrypted(raw: string, secrets: string[]) {
  expect(raw).toContain("enc:v1:");
  for (const secret of secrets) {
    expect(raw).not.toContain(secret);
  }
}

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "shiguang-secret-storage-"));
  process.env.SHIGUANG_DB = path.join(dir, "shiguang.db");
  process.env.SHIGUANG_SECRET_KEY = "integration-master-key";
  delete process.env.DATABASE_URL;
  delete process.env.SHIGUANG_DB_PROVIDER;
  delete process.env.SHIGUANG_PG_ENABLE;
  const { getAsyncDbAdapter } = await import("@/lib/db/client");
  db = getAsyncDbAdapter() as unknown as Adapter;
  await db.run(
    "INSERT INTO accounts (id, username, display_name, password_hash, salt, role, created_at) VALUES (?, ?, ?, 'x', 'x', 'member', ?)",
    ["acct-1", "member-1", "member-1", new Date().toISOString()],
  );
  s3 = await import("@/lib/s3");
  ai = await import("@/lib/ai");
  webdav = await import("@/lib/webdav");
});

afterAll(() => {
  delete process.env.SHIGUANG_DB;
  delete process.env.SHIGUANG_SECRET_KEY;
  // The SQLite handle stays open for the worker's lifetime on Windows.
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* temp dir is cleaned by the OS */
  }
});

describe("secret storage at rest", () => {
  it("encrypts S3 and gallery credentials for both scopes", async () => {
    const config: import("@/lib/s3").StorageConfig = {
      mode: "s3",
      s3: {
        endpoint: "https://s3.example.com",
        region: "us-east-1",
        bucket: "files",
        accessKey: "AKIA-files-access",
        secretKey: "files-secret-key",
        prefix: "sg/",
      },
      gallery: {
        useStorageServer: false,
        endpoint: "https://s3.example.com",
        region: "us-east-1",
        bucket: "images",
        accessKey: "gallery-access",
        secretKey: "gallery-secret",
        prefix: "",
      },
    };
    const secrets = [
      "AKIA-files-access",
      "files-secret-key",
      "gallery-access",
      "gallery-secret",
    ];

    s3.saveStorageConfig(config);
    expectEncrypted(await metaValue("storage"), secrets);
    const global = s3.readStorageConfig();
    expect(global.s3.secretKey).toBe("files-secret-key");
    expect(global.gallery.accessKey).toBe("gallery-access");

    await s3.saveStorageConfigAsync(config, "acct-1");
    const scopedRow = await db.get<{ value?: string }>(
      "SELECT value FROM account_settings WHERE account_id = ? AND key = 'storage'",
      ["acct-1"],
    );
    expectEncrypted(scopedRow?.value ?? "", secrets);
    const scoped = await s3.readStorageConfigAsync("acct-1");
    expect(scoped.s3.accessKey).toBe("AKIA-files-access");
    expect(scoped.gallery.secretKey).toBe("gallery-secret");
  });

  it("encrypts the AI api key but keeps hasKey working", async () => {
    await ai.saveAIConfigAsync({
      enabled: true,
      apiKey: "sk-live-integration",
    });
    expectEncrypted(await metaValue("ai_config"), ["sk-live-integration"]);
    const config = await ai.readAIConfigAsync();
    expect(config.apiKey).toBe("sk-live-integration");
    expect((await ai.publicAIConfigAsync()).hasKey).toBe(true);
  });

  it("encrypts the WebDAV password and reads it back", async () => {
    await webdav.saveWebdavConfigAsync({
      url: "https://dav.example.com/remote.php/dav",
      username: "backup",
      password: "dav-integration-pass",
    });
    expectEncrypted(await metaValue("webdav_backup"), [
      "dav-integration-pass",
    ]);
    const config = await webdav.readWebdavConfigAsync();
    expect(config.password).toBe("dav-integration-pass");
    expect(config.username).toBe("backup");
  });

  it("still reads legacy plaintext rows and rewraps them on save", async () => {
    const legacy = JSON.stringify({
      url: "https://legacy.example.com",
      username: "legacy",
      password: "legacy-plain-pass",
    });
    await db.run(
      "INSERT INTO meta (key, value) VALUES ('webdav_backup', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      [legacy],
    );
    const config = await webdav.readWebdavConfigAsync();
    expect(config.password).toBe("legacy-plain-pass");

    await webdav.saveWebdavConfigAsync({});
    expectEncrypted(await metaValue("webdav_backup"), ["legacy-plain-pass"]);
    expect((await webdav.readWebdavConfigAsync()).password).toBe(
      "legacy-plain-pass",
    );
  });
});
