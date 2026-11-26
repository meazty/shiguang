import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const ROOT = process.cwd();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "shiguang-attachment-test-"));
const dbA = path.join(TMP, "a", "a.db");
const dbB = path.join(TMP, "b", "b.db");
const uploadsA = path.join(TMP, "a", "uploads");
const source = path.join(process.env.LOCALAPPDATA, "Shiguang", "shiguang.db");
const objects = new Map();
const fakePort = 3988;
let serverA;
let serverB;

function sql(value) {
  return value.replace(/'/g, "''");
}

function makeDb(target, uploads) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const src = new DatabaseSync(source);
  src.exec(`VACUUM INTO '${sql(target)}'`);
  src.close();
  const db = new DatabaseSync(target);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("DELETE FROM pages;");
  db.exec("DELETE FROM sync_state;");
  db.exec("DELETE FROM sync_tombstones;");
  db.exec("DELETE FROM meta WHERE key IN ('sync_device_id', 'sync_last_report');");
  db.prepare(
    "INSERT INTO meta (key, value) VALUES ('storage', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ).run(
    JSON.stringify({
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
    }),
  );
  db.close();
  fs.mkdirSync(uploads, { recursive: true });
}

function startS3() {
  return new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      const url = new URL(req.url ?? "/", `http://127.0.0.1:${fakePort}`);
      if (req.method === "GET" && url.searchParams.get("list-type") === "2") {
        const prefix = url.searchParams.get("prefix") ?? "";
        const keys = [...objects.keys()].filter((key) => key.startsWith(prefix));
        res.writeHead(200, { "content-type": "application/xml" });
        res.end(
          [
            '<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">',
            ...keys.map(
              (key) =>
                `<Contents><Key>${key}</Key><Size>${objects.get(key).length}</Size><LastModified>2026-01-01T00:00:00.000Z</LastModified></Contents>`,
            ),
            "</ListBucketResult>",
          ].join(""),
        );
        return;
      }
      const key = decodeURIComponent(url.pathname.replace(/^\/files\/?/, ""));
      if (req.method === "PUT") {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        if (key.includes("sync/v1/files/")) {
          await new Promise((resolve) => setTimeout(resolve, 700));
        }
        objects.set(key, Buffer.concat(chunks));
        res.writeHead(200);
        res.end();
        return;
      }
      if (req.method === "GET" && objects.has(key)) {
        res.writeHead(200, { "content-type": "application/octet-stream" });
        res.end(objects.get(key));
        return;
      }
      res.writeHead(404);
      res.end();
    });
    server.listen(fakePort, "127.0.0.1", () => resolve(server));
  });
}

function startApp(db, port) {
  return spawn(
    process.execPath,
    [path.join(ROOT, "node_modules/next/dist/bin/next"), "start", "-p", String(port)],
    {
      cwd: ROOT,
      env: { ...process.env, SHIGUANG_DB: db },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
}

async function wait(url) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      await fetch(url);
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  throw new Error("server did not start");
}

async function call(port, cookie, pathname, options = {}) {
  const response = await fetch(`http://127.0.0.1:${port}${pathname}`, {
    ...options,
    headers: {
      "content-type": "application/json",
      cookie,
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

try {
  makeDb(dbA, uploadsA);
  makeDb(dbB, path.join(TMP, "b", "uploads"));
  const sample = crypto.randomBytes(2 * 1024 * 1024);
  fs.writeFileSync(path.join(uploadsA, "photo.jpg"), sample);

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
  const cookie = `sg_session=${expires}.${signature}`;

  const s3 = await startS3();
  serverA = startApp(dbA, 3215);
  serverB = startApp(dbB, 3216);
  await wait("http://127.0.0.1:3215/api/app-identity");
  await wait("http://127.0.0.1:3216/api/app-identity");

  const created = await call(3215, cookie, "/api/pages", {
    method: "POST",
    body: JSON.stringify({ title: "P4 附件同步页" }),
  });
  const page = created.data.page;
  await call(3215, cookie, `/api/pages/${page.id}/doc`, {
    method: "PUT",
    body: JSON.stringify({
      doc: [
        {
          id: crypto.randomUUID(),
          type: "image",
          props: {
            url: "/api/files/photo.jpg",
            caption: "附件同步测试",
            backgroundColor: "default",
            textAlignment: "left",
            previewWidth: 512,
          },
          children: [],
        },
      ],
    }),
  });

  const syncPromise = call(3215, cookie, "/api/sync/run", { method: "POST" });
  const progress = [];
  for (let attempt = 0; attempt < 15; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 120));
    const current = await call(3215, cookie, "/api/sync/progress");
    if (current.data.progress?.running) progress.push(current.data.progress);
  }
  const syncA = await syncPromise;
  const syncB = await call(3216, cookie, "/api/sync/run", { method: "POST" });
  const docB = await call(3216, cookie, `/api/pages/${page.id}/doc`);
  const block = JSON.parse(docB.data.doc ?? "[]")[0];
  const assetKey = [...objects.keys()].find((key) =>
    key.startsWith("sync/v1/files/"),
  );
  console.log({
    attachments: syncA.data.report?.attachments,
    progressSamples: progress.length,
    progressPhase: progress.find((item) => item.phase === "attachments")?.phase,
    pushed: syncA.data.report?.pushed,
    pulled: syncB.data.report?.pulled,
    url: block?.props?.url,
    assetKey,
    assetSize: assetKey ? objects.get(assetKey).length : 0,
  });
  if (
    syncA.data.report?.attachments !== 1 ||
    progress.length === 0 ||
    !block?.props?.url?.includes("/api/files/s3/") ||
    !assetKey ||
    objects.get(assetKey).length !== sample.length
  ) {
    throw new Error("attachment sync assertion failed");
  }

  fs.writeFileSync(
    path.join(uploadsA, "photo2.jpg"),
    crypto.randomBytes(2 * 1024 * 1024),
  );
  const created2 = await call(3215, cookie, "/api/pages", {
    method: "POST",
    body: JSON.stringify({ title: "P4 附件取消页" }),
  });
  await call(3215, cookie, `/api/pages/${created2.data.page.id}/doc`, {
    method: "PUT",
    body: JSON.stringify({
      doc: [
        {
          id: crypto.randomUUID(),
          type: "image",
          props: {
            url: "/api/files/photo2.jpg",
            caption: "取消测试",
            backgroundColor: "default",
            textAlignment: "left",
            previewWidth: 512,
          },
          children: [],
        },
      ],
    }),
  });
  const cancelRun = call(3215, cookie, "/api/sync/run", { method: "POST" });
  let cancelRequested = false;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    const current = await call(3215, cookie, "/api/sync/progress");
    if (current.data.progress?.phase === "attachments") {
      const cancel = await call(3215, cookie, "/api/sync/cancel", {
        method: "POST",
      });
      cancelRequested = Boolean(cancel.data.ok);
      break;
    }
  }
  const canceled = await cancelRun;
  console.log("cancel", {
    requested: cancelRequested,
    canceled: canceled.data.report?.canceled,
  });
  if (!cancelRequested || !canceled.data.report?.canceled) {
    throw new Error("sync cancel assertion failed");
  }
  console.log("P4-4 attachment sync ok");
  s3.close();
} finally {
  serverA?.kill();
  serverB?.kill();
  await new Promise((resolve) => setTimeout(resolve, 1200));
  try {
    fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  } catch {
    console.log("temp dir left for cleanup:", TMP);
  }
}
