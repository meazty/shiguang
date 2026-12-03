import fs from "node:fs/promises";
import path from "node:path";
import type { Pool } from "pg";

/** Create the baseline schema when the target database is still empty. */
export async function ensurePostgresSchemaAsync(pool: Pool): Promise<boolean> {
  const existing = await pool.query(
    "SELECT to_regclass('public.accounts') AS name",
  );
  if (existing.rows[0]?.name) return false;
  const schemaPath = path.join(process.cwd(), "db", "postgres", "schema.sql");
  const sql = await fs.readFile(schemaPath, "utf8");
  await pool.query(sql);
  return true;
}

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
    // 账户申请审批会写 reviewed_at / reviewed_by；基线已包含，旧库需补列。
    version: "2026-12-01-account-requests-review",
    sql: `
      ALTER TABLE account_requests ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;
      ALTER TABLE account_requests ADD COLUMN IF NOT EXISTS reviewed_by text;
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
  {
    version: "2026-12-01-soft-delete-databases",
    sql: `
      ALTER TABLE databases ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
      UPDATE pages SET position = lpad(position, 8, '0')
      WHERE position ~ '^[0-9]+$' AND length(position) < 8;
    `,
  },
  {
    version: "2026-12-01-inherit-page-workspace",
    sql: `
      WITH RECURSIVE eff AS (
        SELECT id, workspace_id FROM pages WHERE workspace_id IS NOT NULL
        UNION
        SELECT child.id, eff.workspace_id
        FROM pages child JOIN eff ON child.parent_id = eff.id
        WHERE child.workspace_id IS NULL
      )
      UPDATE pages SET workspace_id = eff.workspace_id
      FROM eff
      WHERE pages.id = eff.id AND pages.workspace_id IS NULL;
    `,
  },
  {
    version: "2026-12-01-schema-parity",
    sql: `
      ALTER TABLE page_templates ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '';
      ALTER TABLE page_templates ADD COLUMN IF NOT EXISTS title text NOT NULL DEFAULT '';
      ALTER TABLE sync_state ADD COLUMN IF NOT EXISTS remote_hash text;
      ALTER TABLE sync_state ADD COLUMN IF NOT EXISTS synced_hash text;
      ALTER TABLE sync_tombstones ADD COLUMN IF NOT EXISTS pushed_at timestamptz;
      CREATE INDEX IF NOT EXISTS idx_links_target ON page_links(target_id);
      CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires ON auth_sessions(expires_at);
    `,
  },
  {
    version: "2026-12-01-comment-author",
    sql: `
      ALTER TABLE comments ADD COLUMN IF NOT EXISTS author_id text;
    `,
  },
  {
    version: "2026-12-02-share-seen",
    sql: `
      ALTER TABLE page_permissions ADD COLUMN IF NOT EXISTS seen_at timestamptz;
    `,
  },
  {
    version: "2026-12-02-file-download-permission",
    sql: `
      CREATE TABLE IF NOT EXISTS file_permissions (
        name text PRIMARY KEY,
        account_id text,
        allow_download boolean NOT NULL DEFAULT true,
        page_id text,
        updated_at timestamptz NOT NULL
      );
    `,
  },
  {
    version: "2026-12-03-comment-notifications",
    sql: `
      CREATE TABLE IF NOT EXISTS comment_notifications (
        id text PRIMARY KEY,
        account_id text NOT NULL,
        page_id text NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
        comment_id text NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
        kind text NOT NULL DEFAULT 'mention',
        actor_id text,
        read_at timestamptz,
        created_at timestamptz NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_comment_notifications_account
        ON comment_notifications(account_id, created_at DESC);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_comment_notifications_unique
        ON comment_notifications(comment_id, account_id);
    `,
  },
  {
    version: "2026-12-03-plugin-market",
    sql: `
      CREATE TABLE IF NOT EXISTS market_installs (
        pack_id      text PRIMARY KEY,
        status       text NOT NULL DEFAULT 'enabled',
        template_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
        installed_by text,
        created_at   timestamptz NOT NULL,
        updated_at   timestamptz NOT NULL
      );
    `,
  },
  {
    version: "2026-12-03-market-version",
    sql: `
      ALTER TABLE market_installs ADD COLUMN IF NOT EXISTS version text NOT NULL DEFAULT '';
    `,
  },
  {
    version: "2026-12-03-market-packs",
    sql: `
      CREATE TABLE IF NOT EXISTS market_packs (
        id          text PRIMARY KEY,
        name        text NOT NULL,
        icon        text NOT NULL DEFAULT '',
        version     text NOT NULL,
        description text NOT NULL DEFAULT '',
        tags        jsonb NOT NULL DEFAULT '[]'::jsonb,
        pages       jsonb NOT NULL DEFAULT '[]'::jsonb,
        created_by  text,
        created_at  timestamptz NOT NULL,
        updated_at  timestamptz NOT NULL
      );
    `,
  },
  {
    version: "2026-12-03-template-scope",
    sql: `
      ALTER TABLE page_templates ADD COLUMN IF NOT EXISTS workspace_id text;
      ALTER TABLE page_templates ADD COLUMN IF NOT EXISTS created_by text;
      ALTER TABLE page_templates ADD COLUMN IF NOT EXISTS market_pack_id text;
      UPDATE page_templates t
         SET market_pack_id = i.pack_id,
             created_by = i.installed_by
        FROM market_installs i,
             jsonb_array_elements_text(i.template_ids) AS id
       WHERE t.id = id AND t.market_pack_id IS NULL;
    `,
  },
  {
    version: "2026-12-03-totp-replay",
    sql: `
      ALTER TABLE accounts ADD COLUMN IF NOT EXISTS totp_last_step bigint;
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
  await ensurePostgresSchemaAsync(pool);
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
