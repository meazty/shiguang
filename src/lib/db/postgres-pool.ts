import { Pool } from "pg";
import { databaseUrl } from "@/lib/database-config";

let pool: Pool | null = null;

export function getPostgresPool(): Pool {
  const connectionString = databaseUrl();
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
