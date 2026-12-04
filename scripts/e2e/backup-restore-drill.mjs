// G3 加密备份恢复演练：源实例导出加密备份 → 在全新空实例恢复 →
// 校验页面集合、文档 hash、搜索索引、页面链接与附件文件。
// SQLite 与 PostgreSQL 各跑一遍；二者都使用临时数据目录，不触碰真实数据。
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  mkdirSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  ROOT,
  installOwner,
  login,
  makeChecker,
  req,
  sleep,
  startServer,
} from "./harness.mjs";

const PASSWORD = "drill-pass-123";
const WRONG_PASSWORD = "wrong-pass-999";
const TOKEN = `restoreprobe${Date.now().toString(36)}`;
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

const checker = makeChecker();
const tempDirs = [];

function tempDir(prefix) {
  const dir = mkdtempSync(path.join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function sha256(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function isSgb(buffer) {
  return buffer.subarray(0, 4).toString("latin1") === "SGB1";
}

async function uploadImage(base, cookie) {
  const form = new FormData();
  form.append("file", new Blob([PNG], { type: "image/png" }), "drill.png");
  const response = await fetch(base + "/api/upload", {
    method: "POST",
    headers: { cookie },
    body: form,
  });
  const data = await response.json().catch(() => null);
  return {
    status: response.status,
    url: data?.url ?? "",
    sha: sha256(PNG),
  };
}

function sourceDoc(childId, childTitle, imageUrl) {
  return [
    {
      id: "drill-probe",
      type: "paragraph",
      props: { textAlignment: "left", backgroundColor: "default", textColor: "default" },
      content: [
        {
          type: "text",
          text: `加密恢复演练探针 ${TOKEN}`,
          styles: {},
        },
      ],
      children: [],
    },
    {
      id: "drill-link",
      type: "paragraph",
      props: { textAlignment: "left" },
      content: [
        { type: "pageLink", props: { pageId: childId, title: childTitle } },
        { type: "text", text: " 指向子页", styles: {} },
      ],
      children: [],
    },
    {
      id: "drill-image",
      type: "image",
      props: { url: imageUrl, caption: "恢复演练附件", previewWidth: 160 },
      content: [],
      children: [],
    },
  ];
}

async function seed(base, cookie) {
  const parent = await req(base, "/api/pages", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ title: "恢复演练源页" }),
  });
  const parentId = parent.json()?.page?.id;
  const childTitle = "恢复演练子页";
  const child = await req(base, "/api/pages", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ title: childTitle, parentId }),
  });
  const childId = child.json()?.page?.id;
  const image = await uploadImage(base, cookie);
  const doc = sourceDoc(childId ?? "", childTitle, image.url);
  const saved = parentId
    ? await req(base, `/api/pages/${parentId}/doc`, {
        method: "PUT",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ doc }),
      })
    : null;
  if (childId) {
    await req(base, `/api/pages/${childId}/doc`, {
      method: "PUT",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({
        doc: [
          {
            id: "drill-child",
            type: "paragraph",
            props: { textAlignment: "left" },
            content: [{ type: "text", text: "子页正文", styles: {} }],
            children: [],
          },
        ],
      }),
    });
  }
  return {
    parentId,
    childId,
    imageUrl: image.url,
    uploadStatus: image.status,
    imageSha: image.sha,
    savedStatus: saved?.status ?? 0,
  };
}

async function exportEncrypted(base, cookie, route) {
  const response = await fetch(`${base}${route}?password=${PASSWORD}`, {
    headers: { cookie },
  });
  return {
    status: response.status,
    bytes: Buffer.from(await response.arrayBuffer()),
  };
}

async function restoreEncrypted(base, cookie, route, bytes, password) {
  const form = new FormData();
  form.append(
    "file",
    new Blob([bytes], { type: "application/octet-stream" }),
    "drill-backup.sgb",
  );
  form.append("password", password);
  const response = await fetch(base + route, {
    method: "POST",
    headers: { cookie },
    body: form,
  });
  return {
    status: response.status,
    body: await response.text(),
  };
}

async function capture(base, cookie, seeded) {
  const pagesRes = await req(base, "/api/pages", { headers: { cookie } });
  const pages = (pagesRes.json()?.pages ?? []).map((page) => ({
    id: page.id,
    title: page.title,
  }));
  const docRes = await req(base, `/api/pages/${seeded.parentId}/doc`, {
    headers: { cookie },
  });
  const doc = docRes.json()?.doc ?? null;
  const search = await req(
    base,
    `/api/search?q=${encodeURIComponent(TOKEN)}`,
    { headers: { cookie } },
  );
  const searchIds = (search.json()?.pages ?? []).map((page) => page.id);
  const graph = await req(base, "/api/graph", { headers: { cookie } });
  const edges = graph.json()?.edges ?? [];
  const image = await fetch(base + seeded.imageUrl, { headers: { cookie } });
  const imageBytes = Buffer.from(await image.arrayBuffer());
  return {
    pageIds: pages.map((page) => page.id).sort(),
    titles: pages.map((page) => page.title).sort(),
    docHash: doc ? sha256(Buffer.from(JSON.stringify(doc))) : "",
    docText: JSON.stringify(doc),
    searchIds,
    edges,
    imageStatus: image.status,
    imageSha: sha256(imageBytes),
  };
}

function verifyRecovered(label, target, source, seeded) {
  checker.check(
    `${label}：页面集合与源实例一致`,
    JSON.stringify(target.pageIds) === JSON.stringify(source.pageIds),
    `source=${source.pageIds.length} target=${target.pageIds.length}`,
  );
  checker.check(
    `${label}：文档 hash 一致`,
    Boolean(source.docHash) && target.docHash === source.docHash,
    `${source.docHash.slice(0, 12)} / ${target.docHash.slice(0, 12)}`,
  );
  checker.check(
    `${label}：搜索索引恢复`,
    target.searchIds.includes(seeded.parentId),
    `hits=${target.searchIds.length}`,
  );
  checker.check(
    `${label}：页面链接恢复`,
    target.edges.some(
      (edge) =>
        edge.source === seeded.parentId && edge.target === seeded.childId,
    ),
    `edges=${target.edges.length}`,
  );
  checker.check(
    `${label}：附件引用与文件可用`,
    target.docText.includes(seeded.imageUrl) &&
      target.imageStatus === 200 &&
      target.imageSha === seeded.imageSha,
    `status=${target.imageStatus}`,
  );
}

async function sqliteDrill() {
  console.log("\n── SQLite 加密恢复演练 ──");
  const sourceDir = tempDir("shiguang-drill-sqlite-src-");
  const source = await startServer({
    dbPath: path.join(sourceDir, "shiguang.db"),
    port: 3295,
  });
  let sourceState;
  let sourceBackup;
  let cookie;
  const username = "drill-src";
  try {
    const install = await installOwner(source.base, {
      username,
      password: PASSWORD,
      displayName: "Drill Source",
    });
    checker.check("SQLite 源实例安装", install.status === 200, `status=${install.status}`);
    const auth = await login(source.base, username, PASSWORD);
    checker.check("SQLite 源账号登录", auth.ok, `status=${auth.status}`);
    cookie = auth.pair;
    const seeded = await seed(source.base, cookie);
    checker.check(
      "SQLite 种子数据写入",
      Boolean(seeded.parentId && seeded.childId) &&
        seeded.uploadStatus === 200 &&
        seeded.savedStatus === 200,
      `page=${seeded.savedStatus} upload=${seeded.uploadStatus}`,
    );
    sourceState = await capture(source.base, cookie, seeded);
    sourceBackup = await exportEncrypted(
      source.base,
      cookie,
      "/api/backups/encrypted",
    );
    checker.check(
      "SQLite 加密导出为 SGB1",
      sourceBackup.status === 200 && isSgb(sourceBackup.bytes),
      `status=${sourceBackup.status} bytes=${sourceBackup.bytes.length}`,
    );
    sourceState.seeded = seeded;
  } finally {
    source.stop();
    await sleep(500);
  }

  const targetDir = tempDir("shiguang-drill-sqlite-dst-");
  const target = await startServer({
    dbPath: path.join(targetDir, "shiguang.db"),
    port: 3296,
  });
  try {
    const install = await installOwner(target.base, {
      username: "drill-dst",
      password: PASSWORD,
      displayName: "Drill Target",
    });
    checker.check("SQLite 空实例安装", install.status === 200, `status=${install.status}`);
    const targetAuth = await login(target.base, "drill-dst", PASSWORD);
    checker.check("SQLite 空实例登录", targetAuth.ok, `status=${targetAuth.status}`);

    const residual = await req(target.base, "/api/pages", {
      method: "POST",
      headers: { cookie: targetAuth.pair, "content-type": "application/json" },
      body: JSON.stringify({ title: "目标实例残留页" }),
    });
    checker.check("SQLite 空实例残留页已创建", residual.status === 201);

    const wrong = await restoreEncrypted(
      target.base,
      targetAuth.pair,
      "/api/backups/encrypted",
      sourceBackup.bytes,
      WRONG_PASSWORD,
    );
    const afterWrong = await req(target.base, "/api/pages", {
      headers: { cookie: targetAuth.pair },
    });
    checker.check(
      "SQLite 错误密码被拒绝且数据未变",
      wrong.status === 400 &&
        (afterWrong.json()?.pages ?? []).some(
          (page) => page.title === "目标实例残留页",
        ),
      `status=${wrong.status}`,
    );

    copyUploads(sourceDir, targetDir);
    const restored = await restoreEncrypted(
      target.base,
      targetAuth.pair,
      "/api/backups/encrypted",
      sourceBackup.bytes,
      PASSWORD,
    );
    checker.check("SQLite 空实例恢复成功", restored.status === 200, restored.body.slice(0, 80));

    const recovered = await capture(target.base, cookie, sourceState.seeded);
    verifyRecovered("SQLite", recovered, sourceState, sourceState.seeded);
    checker.check(
      "SQLite：目标残留页已被覆盖",
      !recovered.titles.includes("目标实例残留页"),
      recovered.titles.join(","),
    );
    const relogin = await login(target.base, username, PASSWORD);
    checker.check("SQLite：恢复后原账号可登录", relogin.ok, `status=${relogin.status}`);
  } finally {
    target.stop();
    await sleep(500);
  }
}

function copyUploads(fromDir, toDir) {
  const source = path.join(fromDir, "uploads");
  if (!existsSync(source)) return;
  mkdirSync(path.join(toDir, "uploads"), { recursive: true });
  cpSync(source, path.join(toDir, "uploads"), { recursive: true });
}

function startPgSocket(port, dataDir) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [path.join(ROOT, "scripts", "e2e", "pg-socket.mjs")],
      {
        cwd: ROOT,
        env: { ...process.env, PG_DATA: dataDir, PG_PORT: String(port) },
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
  const install = await req(base, "/api/setup/install", {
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
  return install;
}

async function pgDrill() {
  console.log("\n── PostgreSQL 加密恢复演练 ──");
  const sourceRoot = tempDir("shiguang-drill-pg-src-");
  const sourceData = path.join(sourceRoot, "data");
  const sourcePgData = path.join(sourceRoot, "pglite");
  const sourceUrl = "postgresql://postgres:postgres@127.0.0.1:55435/postgres";
  const username = "pgdrillsrc";

  let sourcePg = null;
  let sourceWeb = null;
  let sourceState;
  let sourceBackup;
  let cookie;
  try {
    sourcePg = await startPgSocket(55435, sourcePgData);
    sourceWeb = await startPgWeb(3415, sourceData, sourceUrl);
    const install = await installPg(sourceWeb.base, sourceUrl, username, "PG Drill Source");
    checker.check(
      "PG 源实例安装",
      install.status === 200 && install.json()?.restartRequired === true,
      `status=${install.status}`,
    );
    await sourceWeb.stop();
    sourceWeb = await startPgWeb(3415, sourceData, sourceUrl);
    const auth = await login(sourceWeb.base, username, PASSWORD);
    checker.check("PG 源账号登录", auth.ok, `status=${auth.status}`);
    cookie = auth.pair;
    const seeded = await seed(sourceWeb.base, cookie);
    checker.check(
      "PG 种子数据写入",
      Boolean(seeded.parentId && seeded.childId) &&
        seeded.uploadStatus === 200 &&
        seeded.savedStatus === 200,
      `page=${seeded.savedStatus} upload=${seeded.uploadStatus}`,
    );
    sourceState = await capture(sourceWeb.base, cookie, seeded);
    sourceState.seeded = seeded;
    sourceBackup = await exportEncrypted(
      sourceWeb.base,
      cookie,
      "/api/backups/export",
    );
    checker.check(
      "PG 加密导出为 SGB1",
      sourceBackup.status === 200 && isSgb(sourceBackup.bytes),
      `status=${sourceBackup.status} bytes=${sourceBackup.bytes.length}`,
    );
  } finally {
    if (sourceWeb) await sourceWeb.stop();
    if (sourcePg) await sourcePg.stop();
  }

  const targetRoot = tempDir("shiguang-drill-pg-dst-");
  const targetData = path.join(targetRoot, "data");
  const targetPgData = path.join(targetRoot, "pglite");
  const targetUrl = "postgresql://postgres:postgres@127.0.0.1:55436/postgres";
  let targetPg = null;
  let targetWeb = null;
  try {
    targetPg = await startPgSocket(55436, targetPgData);
    targetWeb = await startPgWeb(3416, targetData, targetUrl);
    const install = await installPg(targetWeb.base, targetUrl, "pgdrilldst", "PG Drill Target");
    checker.check(
      "PG 空实例安装",
      install.status === 200 && install.json()?.restartRequired === true,
      `status=${install.status}`,
    );
    await targetWeb.stop();
    targetWeb = await startPgWeb(3416, targetData, targetUrl);
    const targetAuth = await login(targetWeb.base, "pgdrilldst", PASSWORD);
    checker.check("PG 空实例登录", targetAuth.ok, `status=${targetAuth.status}`);

    const residual = await req(targetWeb.base, "/api/pages", {
      method: "POST",
      headers: { cookie: targetAuth.pair, "content-type": "application/json" },
      body: JSON.stringify({ title: "目标实例残留页" }),
    });
    checker.check("PG 空实例残留页已创建", residual.status === 201);

    const wrong = await restoreEncrypted(
      targetWeb.base,
      targetAuth.pair,
      "/api/backups/restore-pg",
      sourceBackup.bytes,
      WRONG_PASSWORD,
    );
    const afterWrong = await req(targetWeb.base, "/api/pages", {
      headers: { cookie: targetAuth.pair },
    });
    checker.check(
      "PG 错误密码被拒绝且数据未变",
      wrong.status === 400 &&
        (afterWrong.json()?.pages ?? []).some(
          (page) => page.title === "目标实例残留页",
        ),
      `status=${wrong.status} ${wrong.body.slice(0, 60)}`,
    );

    copyUploads(sourceData, targetData);
    const restored = await restoreEncrypted(
      targetWeb.base,
      targetAuth.pair,
      "/api/backups/restore-pg",
      sourceBackup.bytes,
      PASSWORD,
    );
    checker.check(
      "PG 空实例恢复成功",
      restored.status === 200,
      restored.body.slice(0, 100),
    );

    const recovered = await capture(targetWeb.base, cookie, sourceState.seeded);
    verifyRecovered("PG", recovered, sourceState, sourceState.seeded);
    checker.check(
      "PG：目标残留页已被覆盖",
      !recovered.titles.includes("目标实例残留页"),
      recovered.titles.join(","),
    );
    const relogin = await login(targetWeb.base, username, PASSWORD);
    checker.check("PG：恢复后原账号可登录", relogin.ok, `status=${relogin.status}`);
  } finally {
    if (targetWeb) await targetWeb.stop();
    if (targetPg) await targetPg.stop();
  }
}

try {
  await sqliteDrill();
  await pgDrill();
} catch (error) {
  checker.check("演练执行", false, error?.message ?? String(error));
} finally {
  for (const dir of tempDirs.reverse()) {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      /* best effort */
    }
  }
}
process.exit(checker.failed() ? 1 : 0);
