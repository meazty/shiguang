import type { AsyncDbAdapter, DbAdapter } from "./adapter";
import { createAsyncSqliteAdapter } from "./async-sqlite-adapter";
import { createSqliteAdapter } from "./sqlite-adapter";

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
  if (!asyncAdapter) asyncAdapter = createAsyncSqliteAdapter();
  return asyncAdapter;
}
