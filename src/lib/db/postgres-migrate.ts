import type { Pool } from "pg";

const MIGRATIONS: Array<{ version: string; sql: string }> = [
  {
    version: "2026-11-28-account-security",
    sql: `
      ALTER TABLE accounts ADD COLUMN IF NOT EXISTS deletion_requested_at timestamptz;
      ALTER TABLE accounts ADD COLUMN IF NOT EXISTS disabled_at timestamptz;
      ALTER TABLE accounts ADD COLUMN IF NOT EXISTS access_key_hash text;
      ALTER TABLE accounts ADD COLUMN IF NOT EXISTS access_key_salt text;
      ALTER TABLE accounts ADD COLUMN IF NOT EXISTS access_key_hint text;
      ALTER TABLE accounts ADD COLUMN IF NOT EXISTS access_key_created_at timestamptz;
      ALTER TABLE accounts ADD COLUMN IF NOT EXISTS access_key_last_used_at timestamptz;
      ALTER TABLE accounts ADD COLUMN IF NOT EXISTS username_changed_at timestamptz;
      ALTER TABLE accounts ADD COLUMN IF NOT EXISTS totp_secret text;
      ALTER TABLE accounts ADD COLUMN IF NOT EXISTS totp_enabled_at timestamptz;
    `,
  },
  {
    version: "2026-11-28-auth-events",
    sql: `
      CREATE TABLE IF NOT EXISTS auth_events (
        id text PRIMARY KEY,
        account_id text,
        username text NOT NULL DEFAULT '',
        method text NOT NULL DEFAULT 'password',
        success boolean NOT NULL DEFAULT false,
        ip text NOT NULL DEFAULT '',
        user_agent text NOT NULL DEFAULT '',
        created_at timestamptz NOT NULL
      );
      CREATE TABLE IF NOT EXISTS auth_account_attempts (
        id text PRIMARY KEY,
        username text NOT NULL,
        failed_at timestamptz NOT NULL
      );
    `,
  },
  {
    version: "2026-11-28-recovery-codes",
    sql: `
      CREATE TABLE IF NOT EXISTS account_recovery_codes (
        id text PRIMARY KEY,
        account_id text NOT NULL,
        code_hash text NOT NULL,
        salt text NOT NULL,
        used_at timestamptz,
        created_at timestamptz NOT NULL
      );
    `,
  },
  {
    version: "2026-11-28-account-requests",
    sql: `
      CREATE TABLE IF NOT EXISTS account_requests (
        id text PRIMARY KEY,
        username text NOT NULL,
        display_name text NOT NULL DEFAULT '',
        password_hash text NOT NULL,
        salt text NOT NULL,
        status text NOT NULL DEFAULT 'pending',
        created_at timestamptz NOT NULL
      );
      CREATE INDEX IF NOT EXISTS account_requests_status_idx
        ON account_requests (status, created_at);
    `,
  },
];

export type MigrationResult = {
  applied: string[];
  skipped: string[];
  failed?: string;
};

export async function ensurePostgresMigrationsAsync(
  pool: Pool,
): Promise<MigrationResult> {
  const applied: string[] = [];
  const skipped: string[] = [];
  await pool.query(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
       version text PRIMARY KEY,
       applied_at timestamptz NOT NULL DEFAULT now()
     )`,
  );
  for (const migration of MIGRATIONS) {
    const existing = await pool.query(
      "SELECT 1 FROM schema_migrations WHERE version = $1",
      [migration.version],
    );
    if (existing.rowCount) {
      skipped.push(migration.version);
      continue;
    }
    try {
      await pool.query("BEGIN");
      await pool.query(migration.sql);
      await pool.query(
        "INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT DO NOTHING",
        [migration.version],
      );
      await pool.query("COMMIT");
      applied.push(migration.version);
    } catch (error) {
      await pool.query("ROLLBACK").catch(() => undefined);
      return {
        applied,
        skipped,
        failed: `${migration.version}: ${(error as Error).message}`,
      };
    }
  }
  return { applied, skipped };
}

export async function postgresMigrationStatusAsync(pool: Pool) {
  const table = await pool.query(
    "SELECT to_regclass('public.schema_migrations') AS name",
  );
  if (!table.rows[0]?.name) {
    return { initialized: false, applied: [] as string[], pending: MIGRATIONS.map((m) => m.version) };
  }
  const rows = await pool.query(
    "SELECT version, applied_at FROM schema_migrations ORDER BY applied_at ASC",
  );
  const applied = rows.rows.map((row) => String(row.version));
  return {
    initialized: true,
    applied,
    pending: MIGRATIONS.map((m) => m.version).filter(
      (version) => !applied.includes(version),
    ),
  };
}
