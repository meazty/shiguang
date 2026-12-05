// 真实 PostgreSQL 回归：用标准 PG* 环境变量连接管理库，建一次性数据库，
// 交给 pg-run.mjs 跑完整链路，结束后强制断开并删除该库。
// 凭据只从环境变量读取，不写入文件、不打印连接串。
import { spawn } from "node:child_process";
import path from "node:path";
import pg from "pg";
import { ROOT } from "./harness.mjs";

const { Client } = pg;

const host = process.env.PGHOST;
const port = Number(process.env.PGPORT ?? 5432);
const user = process.env.PGUSER;
const password = process.env.PGPASSWORD ?? "";
const adminDatabase = process.env.PGDATABASE || "postgres";
const useSsl = process.env.PGSSLMODE === "require";

if (!host || !user) {
  console.error("缺少 PGHOST/PGUSER；请通过环境变量提供真实 PostgreSQL 凭据。");
  process.exit(2);
}

const adminConfig = {
  host,
  port,
  user,
  password,
  database: adminDatabase,
  ssl: useSsl ? { rejectUnauthorized: false } : false,
  connectionTimeoutMillis: 15_000,
};

const databaseName = `shiguang_e2e_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
if (!/^[a-z0-9_]+$/.test(databaseName)) {
  console.error("生成的数据库名不合法");
  process.exit(2);
}

function connectionString(database) {
  const url = new URL("postgresql://localhost");
  url.username = encodeURIComponent(user);
  url.password = encodeURIComponent(password);
  url.hostname = host;
  url.port = String(port);
  url.pathname = `/${database}`;
  if (useSsl) url.searchParams.set("sslmode", "require");
  return url.toString();
}

async function createDatabase() {
  const client = new Client(adminConfig);
  await client.connect();
  try {
    await client.query(`CREATE DATABASE "${databaseName}"`);
  } finally {
    await client.end();
  }
}

async function dropDatabase() {
  const client = new Client(adminConfig);
  await client.connect();
  try {
    await client.query(
      "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()",
      [databaseName],
    );
    await client.query(`DROP DATABASE IF EXISTS "${databaseName}"`);
  } finally {
    await client.end();
  }
}

function runSuite() {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(ROOT, "scripts", "e2e", "pg-run.mjs")], {
      cwd: ROOT,
      env: { ...process.env, E2E_PG_URL: connectionString(databaseName) },
      stdio: "inherit",
      windowsHide: true,
    });
    child.on("exit", (code, signal) => resolve({ code, signal }));
    child.on("error", (error) => {
      console.error(`启动 pg-run 失败: ${error.message}`);
      resolve({ code: 1, signal: null });
    });
  });
}

async function main() {
  console.log(`REAL_PG  临时库 ${databaseName} @ ${host}:${port}/${adminDatabase}`);
  await createDatabase();
  let result = { code: 1, signal: null };
  let dropError = null;
  try {
    result = await runSuite();
  } finally {
    try {
      await dropDatabase();
      console.log(`REAL_PG  已删除临时库 ${databaseName}`);
    } catch (error) {
      dropError = error;
      console.error(`REAL_PG  删除临时库失败: ${error.message}`);
    }
  }
  if (result.signal) console.error(`pg-run 被信号 ${result.signal} 终止`);
  process.exit(result.code ?? (dropError ? 1 : 0));
}

main().catch((error) => {
  console.error(`真实 PG 回归失败: ${error.message}`);
  process.exit(1);
});
