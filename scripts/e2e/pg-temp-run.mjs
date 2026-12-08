// 真实 PostgreSQL 临时实例回归：用 initdb/pg_ctl 起一个一次性集群，
// 先委托 pg-run.mjs 跑完整安装/重启/备份恢复/双账号隔离链路，再模拟旧库
// （删列 + 删迁移记录）重启服务，验证启动迁移能自动补齐。
// 所有状态都在系统临时目录，结束后停库并删除；服务端代码不做任何改动。
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";
import { makeChecker, sleep, ROOT } from "./harness.mjs";

const { Client } = pg;

const DB_USER = "shiguang";
const MIGRATION = "2026-12-03-totp-replay";
const COLUMN = "totp_last_step";

function exe(name) {
  return process.platform === "win32" ? `${name}.exe` : name;
}

const pgBin = process.env.PG_BIN?.trim();
function tool(name) {
  return pgBin ? path.join(pgBin, exe(name)) : exe(name);
}

function hasTool(name) {
  const result = spawnSync(tool(name), ["--version"], {
    stdio: "ignore",
    windowsHide: true,
  });
  return result.status === 0;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function runTool(name, args) {
  return spawnSync(tool(name), args, {
    cwd: ROOT,
    encoding: "utf8",
    windowsHide: true,
  });
}

// pg_ctl 会在 Windows 上把已启动的 postgres 句柄留给父进程的管道，
// 用同步管道等待 EOF 会永久阻塞；集群日志走 -l 文件，这里直接丢弃 stdio。
function pgCtl(args) {
  return spawnSync(tool("pg_ctl"), args, {
    cwd: ROOT,
    stdio: "ignore",
    windowsHide: true,
    timeout: 120_000,
  });
}

function pgLogTail() {
  try {
    return readFileSync(pgLog, "utf8").slice(-2000);
  } catch {
    return "";
  }
}

function fail(message, detail) {
  console.error(message);
  if (detail) console.error(detail);
  process.exit(2);
}

if (!hasTool("initdb") || !hasTool("pg_ctl")) {
  fail(
    "未找到 initdb/pg_ctl；请安装 PostgreSQL 或通过 PG_BIN 指向其 bin 目录，例如：",
    process.platform === "win32"
      ? "PG_BIN=D:\\App\\Exploit\\PostgreSQL\\bin pnpm e2e:pg-temp"
      : "PG_BIN=/usr/lib/postgresql/16/bin pnpm e2e:pg-temp",
  );
}

if (!existsSync(path.join(ROOT, ".next", "BUILD_ID"))) {
  fail("未找到 .next 构建产物，请先 pnpm build");
}

const tempDir = mkdtempSync(path.join(tmpdir(), "shiguang-pg-temp-"));
const dataDir = path.join(tempDir, "pgdata");
const appDataDir = path.join(tempDir, "data");
const pgLog = path.join(tempDir, "postgres.log");

let pgPort = 0;
let pgStarted = false;
let app = null;
let cleanedUp = false;

function databaseUrl() {
  return `postgresql://${DB_USER}@127.0.0.1:${pgPort}/postgres`;
}

function stopApp() {
  if (!app) return;
  const current = app;
  app = null;
  current.stop();
}

function cleanup() {
  if (cleanedUp) return;
  cleanedUp = true;
  stopApp();
  if (pgStarted) {
    pgStarted = false;
    pgCtl(["-D", dataDir, "-m", "immediate", "-w", "stop"]);
  }
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      rmSync(tempDir, { recursive: true, force: true });
      return;
    } catch {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300);
    }
  }
}

process.on("SIGINT", () => {
  cleanup();
  process.exit(130);
});
process.on("SIGTERM", () => {
  cleanup();
  process.exit(143);
});

async function client() {
  const c = new Client({
    connectionString: databaseUrl(),
    connectionTimeoutMillis: 15_000,
  });
  await c.connect();
  return c;
}

async function columnExists(c) {
  const res = await c.query(
    `SELECT data_type FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'accounts' AND column_name = $1`,
    [COLUMN],
  );
  return res.rows[0]?.data_type ?? null;
}

async function migrationRecorded(c) {
  const res = await c.query(
    "SELECT 1 FROM schema_migrations WHERE version = $1",
    [MIGRATION],
  );
  return res.rowCount > 0;
}

function startSuite(webPort) {
  return new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      [path.join(ROOT, "scripts", "e2e", "pg-run.mjs")],
      {
        cwd: ROOT,
        env: {
          ...process.env,
          E2E_PG_URL: databaseUrl(),
          E2E_PG_PORT: String(webPort),
        },
        stdio: "inherit",
        windowsHide: true,
      },
    );
    console.log(`TEMP_PG  已启动 pg-run（pid=${child.pid ?? "?"} web=:${webPort}）`);
    child.on("exit", (code, signal) => resolve({ code, signal }));
    child.on("error", (error) => {
      console.error(`启动 pg-run 失败: ${error.message}`);
      resolve({ code: 1, signal: null });
    });
  });
}

function startApp(webPort) {
  const nextBin = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
  const child = spawn(process.execPath, [nextBin, "start", "-p", String(webPort)], {
    cwd: ROOT,
    env: {
      ...process.env,
      NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1",
      SHIGUANG_DB: path.join(appDataDir, "shiguang.db"),
      DATABASE_URL: databaseUrl(),
      SHIGUANG_DB_PROVIDER: "postgres",
      SHIGUANG_PG_ENABLE: "1",
      PORT: String(webPort),
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  let log = "";
  child.stdout.on("data", (chunk) => (log += chunk));
  child.stderr.on("data", (chunk) => (log += chunk));
  const base = `http://127.0.0.1:${webPort}`;
  return {
    base,
    log: () => log,
    stop: () => {
      child.kill();
    },
    child,
  };
}

async function waitForReady(server) {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (server.child.exitCode !== null) {
      throw new Error(
        `服务启动失败（${server.child.exitCode}）\n${server.log().slice(-1500)}`,
      );
    }
    try {
      const res = await fetch(`${server.base}/api/health`);
      if (res.status) return;
    } catch {
      /* not ready */
    }
    await sleep(400);
  }
  throw new Error(`服务启动超时\n${server.log().slice(-1500)}`);
}

async function main() {
  const checker = makeChecker();
  try {
    pgPort = await freePort();
    console.log(`TEMP_PG  一次性集群 ${tempDir} @ 127.0.0.1:${pgPort}`);

    const init = runTool("initdb", [
      "-D",
      dataDir,
      "-U",
      DB_USER,
      "--auth=trust",
      "--encoding=UTF8",
      "--no-locale",
    ]);
    if (init.status !== 0) {
      throw new Error(
        `initdb 失败（${init.status}）\n${init.stderr || init.stdout || ""}`.slice(0, 2000),
      );
    }

    const start = pgCtl([
      "-D",
      dataDir,
      "-l",
      pgLog,
      "-o",
      `-p ${pgPort} -h 127.0.0.1`,
      "-w",
      "-t",
      "60",
      "start",
    ]);
    if (start.status !== 0) {
      throw new Error(
        `pg_ctl start 失败（${start.status}）\n${pgLogTail()}`.slice(0, 2000),
      );
    }
    pgStarted = true;
    console.log("TEMP_PG  集群已启动");

    console.log("\n════ 阶段一：完整发布链路（pg-run） ════");
    const suiteWebPort = await freePort();
    console.log(`TEMP_PG  阶段一端口 ${suiteWebPort}`);
    const suite = await startSuite(suiteWebPort);
    checker.check(
      "pg-run 全链路（安装/重启/备份恢复/双账号隔离）",
      suite.code === 0 && !suite.signal,
      `code=${suite.code} signal=${suite.signal ?? "none"}`,
    );

    console.log("\n════ 阶段二：旧库启动自动迁移 ════");
    const baseline = await client();
    try {
      checker.check(
        "基线迁移已包含目标列",
        (await columnExists(baseline)) === "bigint",
      );
      checker.check(
        "基线迁移记录存在",
        await migrationRecorded(baseline),
      );
      await baseline.query(`ALTER TABLE accounts DROP COLUMN IF EXISTS ${COLUMN}`);
      const deleted = await baseline.query(
        "DELETE FROM schema_migrations WHERE version = $1",
        [MIGRATION],
      );
      checker.check(
        "已模拟旧库：删列并移除迁移记录",
        deleted.rowCount === 1 && (await columnExists(baseline)) === null,
      );
    } finally {
      await baseline.end();
    }

    const appWebPort = await freePort();
    console.log(`TEMP_PG  阶段二端口 ${appWebPort}`);
    mkdirSync(appDataDir, { recursive: true });
    app = startApp(appWebPort);
    await waitForReady(app);
    checker.check("重启后服务可用", true, `port=${appWebPort}`);

    const verify = await client();
    try {
      const deadline = Date.now() + 30_000;
      let type = await columnExists(verify);
      while (!type && Date.now() < deadline) {
        await sleep(300);
        type = await columnExists(verify);
      }
      checker.check("启动迁移补回 totp_last_step 列", type === "bigint", `type=${type}`);
      checker.check(
        "启动迁移写回迁移记录",
        await migrationRecorded(verify),
      );
    } finally {
      await verify.end();
    }
    const log = app.log();
    checker.check(
      "启动日志记录应用迁移",
      /\[migrate\] postgres applied=1\b/.test(log),
      log.split("\n").find((line) => line.includes("[migrate]")) ?? "no migrate log",
    );

    stopApp();
    await sleep(800);
  } catch (error) {
    console.error(`\n临时 PG 回归失败: ${error.stack || error.message}`);
    checker.check("临时 PG 回归执行", false, String(error.message).slice(0, 300));
  } finally {
    cleanup();
  }
  process.exit(checker.summary() > 0 ? 1 : 0);
}

main();
