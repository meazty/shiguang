import { getDb, getDbPath } from "./db";

export type DatabaseProvider = "sqlite" | "postgres";

export function databaseProvider(): DatabaseProvider {
  return process.env.SHIGUANG_DB_PROVIDER === "postgres"
    ? "postgres"
    : "sqlite";
}

export function databaseStatus() {
  const provider = databaseProvider();
  return {
    provider,
    sqlitePath: provider === "sqlite" ? getDbPath() : null,
    postgresConfigured: Boolean(process.env.DATABASE_URL),
    runtime: "sqlite",
    warning:
      provider === "postgres"
        ? "PostgreSQL 适配器已实现，但业务数据层尚未完成异步迁移；当前运行时仍使用 SQLite。"
        : null,
  };
}

export async function checkDatabase(): Promise<{
  ok: boolean;
  detail: string;
  schema: { accounts: boolean; pages: boolean; pageSearch: boolean };
}> {
  if (databaseProvider() === "postgres") {
    if (!process.env.DATABASE_URL) {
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
        detail: "PostgreSQL 连接正常；运行时切换仍未完成",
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