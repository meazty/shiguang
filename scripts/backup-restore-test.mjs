import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const ROOT = process.cwd();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "shiguang-restore-test-"));
const dbPath = path.join(TMP, "restore.db");
const sourcePath = path.join(
  process.env.LOCALAPPDATA,
  "Shiguang",
  "shiguang.db",
);
const port = 3214;
let child;

function sql(value) {
  return value.replace(/'/g, "''");
}

try {
  const source = new DatabaseSync(sourcePath);
  source.exec(`VACUUM INTO '${sql(dbPath)}'`);
  source.close();

  child = spawn(
    process.execPath,
    [path.join(ROOT, "node_modules/next/dist/bin/next"), "start", "-p", String(port)],
    {
      cwd: ROOT,
      env: { ...process.env, SHIGUANG_DB: dbPath },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  child.stdout.on("data", () => undefined);
  child.stderr.on("data", () => undefined);
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      await fetch(`http://127.0.0.1:${port}/api/app-identity`);
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }

  const db = new DatabaseSync(dbPath);
  const auth = JSON.parse(
    db.prepare("SELECT value FROM meta WHERE key = 'auth'").get().value,
  );
  db.close();
  const expires = Date.now() + 3_600_000;
  const signature = crypto
    .createHmac("sha256", auth.secret)
    .update(`v1:${expires}`)
    .digest("hex");
  const cookie = `sg_session=${expires}.${signature}`;

  async function call(pathname, options = {}) {
    const response = await fetch(`http://127.0.0.1:${port}${pathname}`, {
      ...options,
      headers: {
        "content-type": "application/json",
        cookie,
        ...(options.headers ?? {}),
      },
    });
    return { status: response.status, data: await response.json() };
  }

  const pageList = await call("/api/pages");
  const page = pageList.data.pages?.[0];
  if (!page) throw new Error("no page to restore");
  const originalTitle = page.title;

  const made = await call("/api/backups", {
    method: "POST",
    body: JSON.stringify({ force: true }),
  });
  const backup = made.data.backups?.[0];
  if (!backup) throw new Error("backup was not created");

  await call(`/api/pages/${page.id}`, {
    method: "PATCH",
    body: JSON.stringify({ title: "P4 恢复测试修改" }),
  });
  const changed = await call(`/api/pages/${page.id}`);
  if (changed.data.page?.title !== "P4 恢复测试修改") {
    throw new Error("page update did not apply");
  }

  const restored = await call("/api/backups/restore", {
    method: "POST",
    body: JSON.stringify({ name: backup.name }),
  });
  console.log("restore response", restored.status, restored.data);
  if (restored.status !== 200) throw new Error("restore failed");
  const after = await call(`/api/pages/${page.id}`);
  const beforeRestore = fs.existsSync(`${dbPath}.before-restore`);

  const retention = await call("/api/backups/retention");
  const saved = await call("/api/backups/retention", {
    method: "POST",
    body: JSON.stringify({ local: 5, remote: 3 }),
  });

  console.log("restore", {
    backup: backup.name,
    restored: restored.status,
    titleBefore: originalTitle,
    titleAfter: after.data.page?.title,
    beforeRestore,
    retentionDefault: retention.data.retention,
    retentionSaved: saved.data.retention,
  });

  if (after.data.page?.title !== originalTitle) {
    throw new Error("restored title mismatch");
  }
  if (!beforeRestore) throw new Error("before-restore snapshot missing");
  if (saved.data.retention?.local !== 5) {
    throw new Error("retention did not persist");
  }
  console.log("P4-2 restore drill ok");
} finally {
  child?.kill();
  await new Promise((resolve) => setTimeout(resolve, 1200));
  try {
    fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  } catch {
    console.log("temp dir left for cleanup:", TMP);
  }
}
