import { getDbPath } from "./db";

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
