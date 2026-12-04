import fs from "node:fs";
import path from "node:path";
import { getDb, getDbPath } from "./db";

export type DatabaseProvider = "sqlite" | "postgres";

export type InstallConfig = {
  provider?: DatabaseProvider;
  databaseUrl?: string;
  pgEnabled?: boolean;
};

export function installConfigPath(): string {
  return path.join(path.dirname(getDbPath()), "install.json");
}

export function readInstallConfig(): InstallConfig {
  try {
    const raw = fs.readFileSync(installConfigPath(), "utf8");
    const parsed = JSON.parse(raw) as InstallConfig;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function writeInstallConfig(config: InstallConfig): void {
  const file = installConfigPath();
  fs.writeFileSync(file, JSON.stringify(config, null, 2), { mode: 0o600 });
  try {
    fs.chmodSync(file, 0o600);
  } catch {
    /* windows best effort */
  }
}

export function databaseUrl(): string | null {
  return process.env["DATABASE_URL"] ?? readInstallConfig().databaseUrl ?? null;
}

export function postgresRuntimeEnabled(): boolean {
  return (
    process.env["SHIGUANG_PG_ENABLE"] === "1" ||
    readInstallConfig().pgEnabled === true
  );
}

export function databaseProvider(): DatabaseProvider {
  const configured =
    process.env["SHIGUANG_DB_PROVIDER"] ?? readInstallConfig().provider;
  return configured === "postgres" ? "postgres" : "sqlite";
}

export function databaseStatus() {
  const provider = databaseProvider();
  const hasUrl = Boolean(databaseUrl());
  const runtime =
    postgresRuntimeEnabled() && provider === "postgres" && hasUrl
      ? "postgres"
      : "sqlite";
  return {
    provider,
    sqlitePath: provider === "sqlite" ? getDbPath() : null,
    postgresConfigured: hasUrl,
    runtime,
    warning:
      provider === "postgres" && runtime !== "postgres"
        ? "PostgreSQL 已配置，但缺少 DATABASE_URL 或未启用运行时开关；当前仍使用 SQLite。"
        : null,
  };
}

export async function checkDatabase(): Promise<{
  ok: boolean;
  detail: string;
  schema: { accounts: boolean; pages: boolean; pageSearch: boolean };
}> {
  if (databaseProvider() === "postgres") {
    if (!databaseUrl()) {
      return {
        ok: false,
        detail: "缺少 DATABASE_URL",
        schema: { accounts: false, pages: false, pageSearch: false },
      };
    }
    try {
      const { getPostgresPool } = await import("./db/postgres-pool");
      const pool = getPostgresPool();
      const ping = await pool.query("SELECT 1 AS ok");
      const tables = await pool.query(
        `SELECT to_regclass('public.accounts') AS accounts,
                to_regclass('public.pages') AS pages,
                to_regclass('public.page_search') AS page_search`,
      );
      const row = tables.rows[0] as Record<string, unknown>;
      return {
        ok: Boolean(ping.rows[0]?.ok),
        detail: "PostgreSQL 连接正常",
        schema: {
          accounts: Boolean(row.accounts),
          pages: Boolean(row.pages),
          pageSearch: Boolean(row.page_search),
        },
      };
    } catch (error) {
      return {
        ok: false,
        detail: (error as Error).message,
        schema: { accounts: false, pages: false, pageSearch: false },
      };
    }
  }
  try {
    const db = getDb();
    const row = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('accounts','pages')",
      )
      .all() as Array<{ name: string }>;
    const names = new Set(row.map((item) => item.name));
    return {
      ok: true,
      detail: "SQLite 可用",
      schema: {
        accounts: names.has("accounts"),
        pages: names.has("pages"),
        pageSearch: false,
      },
    };
  } catch (error) {
    return {
      ok: false,
      detail: (error as Error).message,
      schema: { accounts: false, pages: false, pageSearch: false },
    };
  }
}