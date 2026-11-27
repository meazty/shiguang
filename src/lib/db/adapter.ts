export type DbParams = Array<string | number | boolean | null>;

export interface DbAdapter {
  all<T = Record<string, unknown>>(sql: string, params?: DbParams): T[];
  get<T = Record<string, unknown>>(sql: string, params?: DbParams): T | null;
  run(sql: string, params?: DbParams): { changes: number };
  transaction<T>(work: () => T): T;
}

/**
 * Minimal adapter contract for the SQLite -> PostgreSQL migration.
 *
 * Business modules should move to this interface before a PostgreSQL
 * implementation is added. Until then getDb() remains the default path.
 */
export type DatabaseDialect = "sqlite" | "postgres";

export interface AsyncDbAdapter {
  all<T = Record<string, unknown>>(
    sql: string,
    params?: DbParams,
  ): Promise<T[]>;
  get<T = Record<string, unknown>>(
    sql: string,
    params?: DbParams,
  ): Promise<T | null>;
  run(sql: string, params?: DbParams): Promise<{ changes: number }>;
  transaction<T>(work: (tx: AsyncDbAdapter) => Promise<T>): Promise<T>;
}