import type { DbAdapter } from "./adapter";
import { createSqliteAdapter } from "./sqlite-adapter";

let adapter: DbAdapter | null = null;

/**
 * Single switch point for the future PostgreSQL adapter.
 * Today the application always resolves to SQLite.
 */
export function getDbAdapter(): DbAdapter {
  if (!adapter) adapter = createSqliteAdapter();
  return adapter;
}
