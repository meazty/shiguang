// G7 PostgreSQL 页面同步端到端：两个独立 PGlite 实例共享一个 S3 模拟服务，
// 覆盖推送、拉取、附件上传/引用、冲突副本与删除标记。全部使用临时目录。
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ROOT, login, makeChecker, req, sleep } from "./harness.mjs";
import { startS3 } from "./s3-server.mjs";

const PASSWORD = "sync-pass-123";
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const PNG_SHA = crypto.createHash("sha256").update(PNG).digest("hex");
const TOKEN = `syncprobe${Date.now().toString(36)}`;

const checker = makeChecker();
const tempDirs = [];

function tempDir(prefix) {
  const dir = mkdtempSync(path.join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function startPgSocket(port, pgData) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [path.join(ROOT, "scripts", "e2e", "pg-socket.mjs")],
      {
        cwd: ROOT,
        env: { ...process.env, PG_DATA: pgData, PG_PORT: String(port) },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let log = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill();
      reject(new Error(`PGlite 启动超时\n${log.slice(-800)}`));
    }, 30_000);
    const onData = (chunk) => {
      log += chunk;
      if (!settled && log.includes("PGLITE_READY")) {
        settled = true;
        clearTimeout(timer);
        resolve({
          stop: async () => {
            child.kill();
            await sleep(500);
          },
        });
      }
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.on("exit", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error(`PGlite 退出（${code}）\n${log.slice(-800)}`));
    });
  });
}

async function startPgWeb(port, dataDir, databaseUrl) {
  const nextBin = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
  if (!existsSync(path.join(ROOT, ".next", "BUILD_ID"))) {
    throw new Error("未找到构建产物，请先 pnpm build");
  }
  const child = spawn(process.execPath, [nextBin, "start", "-p", String(port)], {
    cwd: ROOT,
    env: {
      ...process.env,
      NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1",
      SHIGUANG_DB: path.join(dataDir, "shiguang.db"),
      DATABASE_URL: databaseUrl,
      SHIGUANG_DB_PROVIDER: "postgres",
      SHIGUANG_PG_ENABLE: "1",
      PORT: String(port),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", (chunk) => (log += chunk));
  child.stderr.on("data", (chunk) => (log += chunk));
  const base = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`服务启动失败（${child.exitCode}）\n${log.slice(-1200)}`);
    }
    try {
      const res = await fetch(base + "/api/health");
      if (res.status) {
        return {
          base,
          stop: async () => {
            child.kill();
            await sleep(800);
          },
        };
      }
    } catch {
      /* not ready */
    }
    await sleep(400);
  }
  child.kill();
  throw new Error(`服务启动超时\n${log.slice(-1200)}`);
}

async function installPg(base, databaseUrl, username, displayName) {
  return req(base, "/api/setup/install", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      provider: "postgres",
      databaseUrl,
      username,
      password: PASSWORD,
      displayName,
    }),
  });
}

async function configureS3(base, cookie, s3) {
  return req(base, "/api/storage", {
    method: "PUT",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({
      mode: "s3",
      s3: {
        endpoint: s3.url,
        region: "us-east-1",
        bucket: "files",
        accessKey: "e2e-ak",
        secretKey: "e2e-sk",
        prefix: "",
      },
    }),
  });
}

async function uploadImage(base, cookie) {
  const form = new FormData();
  form.append("file", new Blob([PNG], { type: "image/png" }), "sync.png");
  const response = await fetch(base + "/api/upload", {
    method: "POST",
    headers: { cookie },
    body: form,
  });
  const data = await response.json().catch(() => null);
  return { status: response.status, url: data?.url ?? "" };
}

function paragraph(id, text) {
  return {
    id,
    type: "paragraph",
    props: { textAlignment: "left", backgroundColor: "default", textColor: "default" },
    content: [{ type: "text", text, styles: {} }],
    children: [],
  };
}

function imageBlock(url) {
  return {
    id: "sync-image",
    type: "image",
    props: { url, caption: "同步附件", previewWidth: 160 },
    content: [],
    children: [],
  };
}

async function saveDoc(base, cookie, pageId, doc) {
  return req(base, `/api/pages/${pageId}/doc`, {
    method: "PUT",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ doc }),
  });
}

async function readDoc(base, cookie, pageId) {
  const response = await req(base, `/api/pages/${pageId}/doc`, {
    headers: { cookie },
  });
  return response.json()?.doc ?? null;
}

async function runSync(base, cookie) {
  const response = await req(base, "/api/sync/run", {
    method: "POST",
    headers: { cookie },
  });
  return { status: response.status, report: response.json()?.report, body: response.json() };
}

async function startInstance(label, port, pgPort, username) {
  const root = tempDir(`shiguang-sync-${label}-`);
  const dataDir = path.join(root, "data");
  const pgData = path.join(root, "pglite");
  const databaseUrl = `postgresql://postgres:postgres@127.0.0.1:${pgPort}/postgres`;
  const pg = await startPgSocket(pgPort, pgData);
  let web = await startPgWeb(port, dataDir, databaseUrl);
  const install = await installPg(web.base, databaseUrl, username, `Sync ${label}`);
  await web.stop();
  web = await startPgWeb(port, dataDir, databaseUrl);
  const auth = await login(web.base, username, PASSWORD);
  return {
    pg,
    web,
    install,
    auth,
    stop: async () => {
      await web.stop();
      await pg.stop();
    },
  };
}

async function main() {
  const s3 = await startS3();
  let source = null;
  let target = null;
  try {
    console.log("\n── 同步源实例 ──");
    source = await startInstance("src", 3417, 55437, "pgsyncsrc");
    checker.check(
      "源实例安装",
      source.install.status === 200 &&
        source.install.json()?.restartRequired === true,
      `status=${source.install.status}`,
    );
    checker.check("源账号登录", source.auth.ok, `status=${source.auth.status}`);
    if (!source.auth.ok) throw new Error("源实例登录失败");
    const cookie = source.auth.pair;
    const base = source.web.base;

    const created = await req(base, "/api/pages", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ title: "同步源页" }),
    });
    const pageId = created.json()?.page?.id;
    const image = await uploadImage(base, cookie);
    const saved = pageId
      ? await saveDoc(base, cookie, pageId, [
          paragraph("sync-probe", `同步探针 ${TOKEN}`),
          imageBlock(image.url),
        ])
      : null;
    checker.check(
      "源页面与附件写入",
      created.status === 201 &&
        image.status === 200 &&
        image.url.includes("?account=") &&
        saved?.status === 200,
      `page=${created.status} upload=${image.status}`,
    );

    // 本地模式上传后再切 S3，同步层才会把账号目录里的本地附件搬到远端。
    const configured = await configureS3(base, cookie, s3);
    checker.check(
      "源实例 S3 配置",
      configured.status === 200 && configured.json()?.ready === true,
      `status=${configured.status}`,
    );

    const status0 = await req(base, "/api/sync/status", { headers: { cookie } });
    checker.check(
      "同步状态显示已配置",
      status0.status === 200 && status0.json()?.configured === true,
      `status=${status0.status}`,
    );

    const push = await runSync(base, cookie);
    checker.check(
      "推送页面与附件",
      push.status === 200 &&
        push.report?.ok === true &&
        push.report.pushed >= 1 &&
        push.report.attachments === 1 &&
        (push.report.errors ?? []).length === 0,
      `pushed=${push.report?.pushed} attachments=${push.report?.attachments} errors=${(push.report?.errors ?? []).join(";")}`,
    );

    const keys = s3.keys();
    const pageKey = `sync/v1/pages/${pageId}.json`;
    const fileKey = `sync/v1/files/${PNG_SHA}.png`;
    checker.check(
      "S3 收到页面与附件对象",
      keys.includes(pageKey) && keys.includes(fileKey),
      `page=${keys.includes(pageKey)} file=${keys.includes(fileKey)}`,
    );

    const sourceDoc = await readDoc(base, cookie, pageId);
    checker.check(
      "本地文档改写为 S3 附件地址",
      typeof sourceDoc === "string" &&
        sourceDoc.includes(`/api/files/s3/${fileKey}`) &&
        !sourceDoc.includes("?account="),
      String(sourceDoc).slice(0, 160),
    );

    console.log("\n── 同步目标实例 ──");
    target = await startInstance("dst", 3418, 55438, "pgsyncdst");
    checker.check(
      "目标实例安装",
      target.install.status === 200 &&
        target.install.json()?.restartRequired === true,
      `status=${target.install.status}`,
    );
    checker.check("目标账号登录", target.auth.ok, `status=${target.auth.status}`);
    if (!target.auth.ok) throw new Error("目标实例登录失败");
    const targetCookie = target.auth.pair;
    const targetBase = target.web.base;
    const targetConfigured = await configureS3(targetBase, targetCookie, s3);
    checker.check(
      "目标实例 S3 配置",
      targetConfigured.status === 200 && targetConfigured.json()?.ready === true,
      `status=${targetConfigured.status}`,
    );

    const pull = await runSync(targetBase, targetCookie);
    checker.check(
      "拉取远端页面",
      pull.status === 200 &&
        pull.report?.ok === true &&
        pull.report.pulled >= 1 &&
        (pull.report.errors ?? []).length === 0,
      `pulled=${pull.report?.pulled} errors=${(pull.report?.errors ?? []).join(";")}`,
    );

    const targetPage = await req(targetBase, `/api/pages/${pageId}`, {
      headers: { cookie: targetCookie },
    });
    const targetDoc = await readDoc(targetBase, targetCookie, pageId);
    checker.check(
      "目标页面标题与正文一致",
      targetPage.status === 200 &&
        targetPage.json()?.page?.title === "同步源页" &&
        typeof targetDoc === "string" &&
        targetDoc.includes(TOKEN),
      `status=${targetPage.status}`,
    );

    const remoteFile = await fetch(`${targetBase}/api/files/s3/${fileKey}`, {
      headers: { cookie: targetCookie },
    });
    const remoteBytes = Buffer.from(await remoteFile.arrayBuffer());
    checker.check(
      "目标实例可读取远端附件",
      remoteFile.status === 200 && remoteBytes.length === PNG.length,
      `status=${remoteFile.status} bytes=${remoteBytes.length}`,
    );

    console.log("\n── 冲突处理 ──");
    const sourceTitle = "同步源页 源端改动";
    await req(base, `/api/pages/${pageId}`, {
      method: "PATCH",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ title: sourceTitle }),
    });
    await saveDoc(base, cookie, pageId, [
      paragraph("sync-source-edit", "source-change"),
    ]);
    const sourcePush2 = await runSync(base, cookie);
    checker.check(
      "源端再次推送",
      sourcePush2.status === 200 &&
        sourcePush2.report?.ok === true &&
        sourcePush2.report.pushed >= 1,
      `pushed=${sourcePush2.report?.pushed}`,
    );

    await req(targetBase, `/api/pages/${pageId}`, {
      method: "PATCH",
      headers: { cookie: targetCookie, "content-type": "application/json" },
      body: JSON.stringify({ title: "同步目标页 本地改动" }),
    });
    await saveDoc(targetBase, targetCookie, pageId, [
      paragraph("sync-target-edit", "local-change"),
    ]);
    const conflictSync = await runSync(targetBase, targetCookie);
    checker.check(
      "冲突检测并生成副本",
      conflictSync.status === 200 &&
        conflictSync.report?.conflicts === 1 &&
        (conflictSync.report?.conflictPages ?? []).length === 1 &&
        conflictSync.report.conflictPages[0].title.includes("冲突副本"),
      `conflicts=${conflictSync.report?.conflicts} pages=${JSON.stringify(conflictSync.report?.conflictPages ?? [])}`,
    );

    const resolved = await req(targetBase, `/api/pages/${pageId}`, {
      headers: { cookie: targetCookie },
    });
    const resolvedDoc = await readDoc(targetBase, targetCookie, pageId);
    checker.check(
      "原页面采用源端版本",
      resolved.json()?.page?.title === sourceTitle &&
        typeof resolvedDoc === "string" &&
        resolvedDoc.includes("source-change"),
      `title=${resolved.json()?.page?.title}`,
    );

    const copyId = conflictSync.report?.conflictPages?.[0]?.id;
    const copyDoc = copyId
      ? await readDoc(targetBase, targetCookie, copyId)
      : null;
    checker.check(
      "冲突副本保留本地版本",
      Boolean(copyId) &&
        typeof copyDoc === "string" &&
        copyDoc.includes("local-change"),
      `copy=${copyId}`,
    );
    checker.check(
      "冲突副本已推送",
      Boolean(copyId) && s3.keys().includes(`sync/v1/pages/${copyId}.json`),
    );

    console.log("\n── 删除同步 ──");
    const archived = await req(targetBase, `/api/pages/${pageId}`, {
      method: "DELETE",
      headers: { cookie: targetCookie },
    });
    const deleteSync = await runSync(targetBase, targetCookie);
    checker.check(
      "目标端删除后推送墓碑",
      archived.status === 200 &&
        deleteSync.status === 200 &&
        deleteSync.report?.deleted >= 1,
      `delete=${archived.status} deleted=${deleteSync.report?.deleted}`,
    );

    const sourcePull = await runSync(base, cookie);
    const sourceGone = await req(base, "/api/pages", { headers: { cookie } });
    const sourceIds = (sourceGone.json()?.pages ?? []).map((page) => page.id);
    checker.check(
      "源端拉取墓碑并移除页面",
      sourcePull.status === 200 &&
        sourcePull.report?.deleted >= 1 &&
        !sourceIds.includes(pageId),
      `deleted=${sourcePull.report?.deleted} ids=${sourceIds.length}`,
    );
  } finally {
    if (target) await target.stop();
    if (source) await source.stop();
    await s3.close();
    for (const dir of tempDirs) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  process.exitCode = checker.summary() ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
