import { Pool, type PoolClient } from "pg";
import type { AsyncDbAdapter, DbParams } from "./adapter";

function toPositional(sql: string): string {
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
}

type Executor = Pool | PoolClient;

async function queryRows<T>(
  executor: Executor,
  sql: string,
  params: DbParams,
): Promise<T[]> {
  const result = await executor.query(toPositional(sql), params);
  return result.rows as T[];
}

class PostgresAdapter implements AsyncDbAdapter {
  constructor(
    private readonly executor: Executor,
    private readonly pool?: Pool,
  ) {}

  async all<T = Record<string, unknown>>(
    sql: string,
    params: DbParams = [],
  ): Promise<T[]> {
    return queryRows<T>(this.executor, sql, params);
  }

  async get<T = Record<string, unknown>>(
    sql: string,
    params: DbParams = [],
  ): Promise<T | null> {
    const found = await queryRows<T>(this.executor, sql, params);
    return found[0] ?? null;
  }

  async run(sql: string, params: DbParams = []) {
    const result = await this.executor.query(toPositional(sql), params);
    return { changes: Number(result.rowCount ?? 0) };
  }

  async transaction<T>(
    work: (tx: AsyncDbAdapter) => Promise<T>,
  ): Promise<T> {
    if (!this.pool) return work(this);
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await work(new PostgresAdapter(client));
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}

export function createPostgresAdapter(pool: Pool): AsyncDbAdapter {
  return new PostgresAdapter(pool, pool);
}
