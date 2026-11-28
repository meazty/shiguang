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
  {
    version: "2026-11-28-databases",
    sql: `
      CREATE TABLE IF NOT EXISTS databases (
        id text PRIMARY KEY,
        page_id text NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
        title text NOT NULL DEFAULT '',
        created_at timestamptz NOT NULL,
        updated_at timestamptz NOT NULL
      );
      CREATE INDEX IF NOT EXISTS databases_page_idx ON databases(page_id);
      CREATE TABLE IF NOT EXISTS database_properties (
        id text PRIMARY KEY,
        database_id text NOT NULL REFERENCES databases(id) ON DELETE CASCADE,
        name text NOT NULL DEFAULT '',
        type text NOT NULL DEFAULT 'text',
        options jsonb NOT NULL DEFAULT '{}'::jsonb,
        position integer NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS database_properties_idx ON database_properties(database_id, position);
      CREATE TABLE IF NOT EXISTS database_rows (
        id text PRIMARY KEY,
        database_id text NOT NULL REFERENCES databases(id) ON DELETE CASCADE,
        data jsonb NOT NULL DEFAULT '{}'::jsonb,
        position integer NOT NULL DEFAULT 0,
        created_at timestamptz NOT NULL,
        updated_at timestamptz NOT NULL
      );
      CREATE INDEX IF NOT EXISTS database_rows_idx ON database_rows(database_id, position);
      CREATE TABLE IF NOT EXISTS database_views (
        id text PRIMARY KEY,
        database_id text NOT NULL REFERENCES databases(id) ON DELETE CASCADE,
        name text NOT NULL DEFAULT '表格',
        type text NOT NULL DEFAULT 'table',
        config jsonb NOT NULL DEFAULT '{}'::jsonb,
        position integer NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS database_views_idx ON database_views(database_id, position);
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
