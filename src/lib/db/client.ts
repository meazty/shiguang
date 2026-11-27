import type { AsyncDbAdapter, DbAdapter } from "./adapter";
import { createAsyncSqliteAdapter } from "./async-sqlite-adapter";
import { createSqliteAdapter } from "./sqlite-adapter";
import { createPostgresAdapter } from "./postgres-adapter";
import { databaseProvider, postgresRuntimeEnabled } from "@/lib/database-config";
import { getPostgresPool } from "./postgres-pool";


let adapter: DbAdapter | null = null;
let asyncAdapter: AsyncDbAdapter | null = null;

/**
 * Single switch point for the future PostgreSQL adapter.
 * Today the application always resolves to SQLite.
 */
export function getDbAdapter(): DbAdapter {
  if (!adapter) adapter = createSqliteAdapter();
  return adapter;
}

export function getAsyncDbAdapter(): AsyncDbAdapter {
  if (!asyncAdapter) {
    asyncAdapter =
      process.env.SHIGUANG_PG_ENABLE === "1" &&
      process.env.SHIGUANG_DB_PROVIDER === "postgres" &&
      process.env.DATABASE_URL
        ? createPostgresAdapter(getPostgresPool())
        : createAsyncSqliteAdapter();
  }
  return asyncAdapter;
}
