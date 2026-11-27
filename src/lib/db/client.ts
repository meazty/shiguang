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
      postgresRuntimeEnabled() && databaseProvider() === "postgres"
        ? createPostgresAdapter(getPostgresPool())
        : createAsyncSqliteAdapter();
  }
  return asyncAdapter;
}
