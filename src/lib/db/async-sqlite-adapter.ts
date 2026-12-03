import { getDb } from "@/lib/db";
import type { AsyncDbAdapter, DbParams } from "./adapter";

function normalize(params: DbParams) {
  return params.map((value) =>
    typeof value === "boolean" ? (value ? 1 : 0) : value,
  ) as Array<string | number | null>;
}

function rawAll<T>(sql: string, params: DbParams): T[] {
  return getDb().prepare(sql).all(...normalize(params)) as T[];
}

function rawGet<T>(sql: string, params: DbParams): T | null {
  return (getDb().prepare(sql).get(...normalize(params)) as T | undefined) ?? null;
}

function rawRun(sql: string, params: DbParams) {
  const result = getDb().prepare(sql).run(...normalize(params));
  return { changes: Number(result.changes ?? 0) };
}

export function createAsyncSqliteAdapter(): AsyncDbAdapter {
  // SQLite uses one shared connection, so concurrent BEGINs from parallel
  // requests would nest/abort each other. Queue every statement instead.
  let tail: Promise<unknown> = Promise.resolve();
  let depth = 0;

  function enqueue<T>(task: () => T | Promise<T>): Promise<T> {
    const next = tail.then(task, task);
    tail = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  const scoped: AsyncDbAdapter = {
    async all<T>(sql: string, params: DbParams = []) {
      return rawAll<T>(sql, params);
    },
    async get<T>(sql: string, params: DbParams = []) {
      return rawGet<T>(sql, params);
    },
    async run(sql: string, params: DbParams = []) {
      return rawRun(sql, params);
    },
    async transaction() {
      throw new Error("nested transaction is not supported");
    },
  };

  return {
    all<T>(sql: string, params: DbParams = []) {
      return enqueue(() => rawAll<T>(sql, params));
    },
    get<T>(sql: string, params: DbParams = []) {
      return enqueue(() => rawGet<T>(sql, params));
    },
    run(sql: string, params: DbParams = []) {
      return enqueue(() => rawRun(sql, params));
    },
    transaction<T>(work: (tx: AsyncDbAdapter) => Promise<T>) {
      return enqueue(async () => {
        if (depth > 0) {
          throw new Error("nested transaction is not supported");
        }
        const db = getDb();
        depth += 1;
        db.exec("BEGIN");
        try {
          const result = await work(scoped);
          db.exec("COMMIT");
          return result;
        } catch (error) {
          db.exec("ROLLBACK");
          throw error;
        } finally {
          depth -= 1;
        }
      });
    },
  };
}
