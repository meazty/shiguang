import { getDb } from "@/lib/db";
import type { DbAdapter, DbParams } from "./adapter";

function normalize(params: DbParams) {
  return params.map((value) =>
    typeof value === "boolean" ? (value ? 1 : 0) : value,
  ) as Array<string | number | null>;
}

export function createSqliteAdapter(): DbAdapter {
  return {
    all<T>(sql: string, params: DbParams = []): T[] {
      return getDb().prepare(sql).all(...normalize(params)) as T[];
    },
    get<T>(sql: string, params: DbParams = []): T | null {
      return (
        (getDb().prepare(sql).get(...normalize(params)) as T | undefined) ??
        null
      );
    },
    run(sql: string, params: DbParams = []) {
      const result = getDb().prepare(sql).run(...normalize(params));
      return { changes: Number(result.changes ?? 0) };
    },
    transaction<T>(work: () => T): T {
      const db = getDb();
      db.exec("BEGIN");
      try {
        const result = work();
        db.exec("COMMIT");
        return result;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
}
