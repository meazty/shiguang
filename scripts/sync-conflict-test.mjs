import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const ROOT = process.cwd();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "shiguang-sync-test-"));
const sourceDb = path.join(process.env.LOCALAPPDATA, "Shiguang", "shiguang.db");
const dbA = path.join(TMP, "a.db");
const dbB = path.join(TMP, "b.db");
const objects = new Map();
const fakePort = 3987;
let serverA;
let serverB;

function escapeSql(value) {
  return value.replace(/'/g, "''");
}

function makeDb(target) {
  const source = new DatabaseSync(sourceDb);
  source.exec(`VACUUM INTO '${escapeSql(target)}'`);
  source.close();
  const db = new DatabaseSync(target);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("DELETE FROM pages;");
  db.exec("DELETE FROM inbox_items;");
  db.exec("DELETE FROM sync_state;");
  db.exec("DELETE FROM sync_tombstones;");
  db.exec("DELETE FROM meta WHERE key IN ('sync_device_id', 'sync_last_report');");
  const storage = {
    mode: "s3",
    s3: {
      endpoint: `http://127.0.0.1:${fakePort}`,
      region: "us-east-1",
      bucket: "files",
      accessKey: "test",
      secretKey: "test",
      prefix: "test/",
    },
    gallery: {
      useStorageServer: true,
      endpoint: "",
      region: "us-east-1",
      bucket: "images",
      accessKey: "",
      secretKey: "",
      prefix: "",
    },
  };
  db.prepare(
    "INSERT INTO meta (key, value) VALUES ('storage', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ).run(JSON.stringify(storage));
  db.close();
}

function startFakeS3() {
  return new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      const url = new URL(req.url ?? "/", `http://127.0.0.1:${fakePort}`);
      if (req.method === "GET" && url.searchParams.get("list-type") === "2") {
        const prefix = url.searchParams.get("prefix") ?? "";
        const keys = [...objects.keys()].filter((key) => key.startsWith(prefix));
        const body = [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">',
          ...keys.map(
            (key) =>
              `<Contents><Key>${key}</Key><Size>${objects.get(key).length}</Size><LastModified>2026-01-01T00:00:00.000Z</LastModified></Contents>`,
          ),
          "</ListBucketResult>",
        ].join("");
        res.writeHead(200, { "content-type": "application/xml" });
        res.end(body);
        return;
      }
      const key = decodeURIComponent(url.pathname.replace(/^\/files\/?/, ""));
      if (req.method === "PUT") {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        objects.set(key, Buffer.concat(chunks));
        res.writeHead(200);
        res.end();
        return;
      }
      if (req.method === "GET" && objects.has(key)) {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(objects.get(key));
        return;
      }
      if (req.method === "DELETE") {
        objects.delete(key);
        res.writeHead(204);
        res.end();
        return;
      }
      res.writeHead(404);
      res.end();
    });
    server.listen(fakePort, "127.0.0.1", () => resolve(server));
  });
}

async function waitFor(url) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      await fetch(url);
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  throw new Error(`server did not start: ${url}`);
}

function startApp(db, port) {
  const child = spawn(
    process.execPath,
    [path.join(ROOT, "node_modules/next/dist/bin/next"), "start", "-p", String(port)],
    {
      cwd: ROOT,
      env: { ...process.env, SHIGUANG_DB: db },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  child.stdout.on("data", () => undefined);
  child.stderr.on("data", () => undefined);
  return child;
}

async function call(port, token, pathname, options = {}) {
  const response = await fetch(`http://127.0.0.1:${port}${pathname}`, {
    ...options,
    headers: {
      "content-type": "application/json",
      cookie: `sg_session=${token}`,
      ...(options.headers ?? {}),
    },
  });
  const text = await response.text();
  let data = {};
  try {
    data = JSON.parse(text);
  } catch {
    data = { text };
  }
  return { status: response.status, data };
}

async function createPage(port, token, title) {
  const result = await call(port, token, "/api/pages", {
    method: "POST",
    body: JSON.stringify({ title }),
  });
  return result.data.page;
}

async function sync(port, token) {
  return call(port, token, "/api/sync/run", { method: "POST" });
}

async function pages(port, token) {
  const result = await call(port, token, "/api/pages");
  return result.data.pages ?? [];
}

try {
  const s3 = await startFakeS3();
  makeDb(dbA);
  makeDb(dbB);
  const authDb = new DatabaseSync(dbA);
  const auth = JSON.parse(
    authDb.prepare("SELECT value FROM meta WHERE key = 'auth'").get().value,
  );
  authDb.close();
  const expires = Date.now() + 3_600_000;
  const signature = crypto
    .createHmac("sha256", auth.secret)
    .update(`v1:${expires}`)
    .digest("hex");
  const token = `${expires}.${signature}`;

  serverA = startApp(dbA, 3211);
  serverB = startApp(dbB, 3212);
  await waitFor("http://127.0.0.1:3211/api/app-identity");
  await waitFor("http://127.0.0.1:3212/api/app-identity");

  const page = await createPage(3211, token, "P4 冲突页");
  const firstSync = await sync(3211, token);
  const pull = await sync(3212, token);
  const pulled = (await pages(3212, token)).find((item) => item.id === page.id);
  console.log("initial", {
    pushed: firstSync.data.report?.pushed,
    pulled: pull.data.report?.pulled,
    title: pulled?.title,
  });

  await call(3211, token, `/api/pages/${page.id}`, {
    method: "PATCH",
    body: JSON.stringify({ title: "A 版本" }),
  });
  await call(3212, token, `/api/pages/${page.id}`, {
    method: "PATCH",
    body: JSON.stringify({ title: "B 版本" }),
  });
  await sync(3212, token);
  const conflict = await sync(3211, token);
  const aPages = await pages(3211, token);
  await sync(3212, token);
  const bPages = await pages(3212, token);
  console.log("conflict", {
    aCount: aPages.length,
    bCount: bPages.length,
    aTitles: aPages.map((item) => item.title),
    aConflict: conflict.data.report?.conflicts,
    bCopy: bPages.some(
      (item) => item.title.includes("A 版本") && item.title.includes("冲突副本"),
    ),
  });

  const deleted = await createPage(3212, token, "P4 删除页");
  await sync(3212, token);
  await sync(3211, token);
  await call(3212, token, `/api/pages/bulk`, {
    method: "POST",
    body: JSON.stringify({ ids: [deleted.id], action: "delete" }),
  });
  await sync(3212, token);
  await sync(3211, token);
  const dbCheck = new DatabaseSync(dbA);
  const row = dbCheck
    .prepare("SELECT archived_at FROM pages WHERE id = ?")
    .get(deleted.id);
  dbCheck.close();
  console.log("tombstone", { archived: Boolean(row?.archived_at) });

  if (aPages.length !== 2 || bPages.length !== 2) {
    throw new Error("conflict copy count mismatch");
  }
  console.log("P4-1 ok");
  s3.close();
} finally {
  serverA?.kill();
  serverB?.kill();
  await new Promise((resolve) => setTimeout(resolve, 1500));
  try {
    fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  } catch {
    console.log("temp dir left for cleanup:", TMP);
  }
}
