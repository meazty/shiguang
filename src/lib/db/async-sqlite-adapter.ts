import { getDb } from "@/lib/db";
import type { AsyncDbAdapter, DbParams } from "./adapter";

function normalize(params: DbParams) {
  return params.map((value) =>
    typeof value === "boolean" ? (value ? 1 : 0) : value,
  ) as Array<string | number | null>;
}

export function createAsyncSqliteAdapter(): AsyncDbAdapter {
  const adapter: AsyncDbAdapter = {
    async all<T>(sql: string, params: DbParams = []) {
      return getDb().prepare(sql).all(...normalize(params)) as T[];
    },
    async get<T>(sql: string, params: DbParams = []) {
      return (
        (getDb().prepare(sql).get(...normalize(params)) as T | undefined) ??
        null
      );
    },
    async run(sql: string, params: DbParams = []) {
      const result = getDb().prepare(sql).run(...normalize(params));
      return { changes: Number(result.changes ?? 0) };
    },
    async transaction<T>(work: (tx: AsyncDbAdapter) => Promise<T>) {
      const db = getDb();
      db.exec("BEGIN");
      try {
        const result = await work(adapter);
        db.exec("COMMIT");
        return result;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
  return adapter;
}
