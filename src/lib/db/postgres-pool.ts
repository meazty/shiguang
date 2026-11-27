import { Pool } from "pg";

let pool: Pool | null = null;

export function getPostgresPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("缺少 DATABASE_URL");
  if (!pool) {
    pool = new Pool({
      connectionString,
      max: 8,
      connectionTimeoutMillis: 10_000,
    });
  }
  return pool;
}
