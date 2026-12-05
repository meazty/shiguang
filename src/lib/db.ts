import { DatabaseSync } from "node:sqlite";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * A single-file SQLite database. No server, no container, no account.
 *
 * It deliberately lives OUTSIDE the project directory: Next's dev file
 * watcher would otherwise reload the page on every write.
 * Override the location with SHIGUANG_DB (older TINGYU_DB / LUMEN_DB names still work).
 */
const DB_FILE = "shiguang.db";

function appDataDir(): string {
  if (process.platform === "win32" && process.env.LOCALAPPDATA) {
    return path.join(process.env.LOCALAPPDATA, "Shiguang");
  }
  if (process.env.XDG_DATA_HOME) {
    return path.join(process.env.XDG_DATA_HOME, "shiguang");
  }
  return path.join(os.homedir(), ".local", "share", "shiguang");
}

/** Copy an older Lumen/Liubai/Tingyu database over, once, without deleting it. */
function migrateLegacy(targetDir: string): void {
  const target = path.join(targetDir, DB_FILE);
  if (fs.existsSync(target)) return;

  const legacy = [
    { dir: path.join(path.dirname(targetDir), "Lumen"), file: "lumen.db" },
    { dir: path.join(path.dirname(targetDir), "Liubai"), file: "liubai.db" },
    { dir: path.join(path.dirname(targetDir), "Tingyu"), file: "tingyu.db" },
  ];

  for (const item of legacy) {
    const source = path.join(/* turbopackIgnore: true */ item.dir, item.file);
    if (!fs.existsSync(/* turbopackIgnore: true */ source)) continue;

    fs.mkdirSync(targetDir, { recursive: true });

    // VACUUM INTO reads through the connection, so any un-checkpointed WAL
    // frames are included. Copying the three files byte-for-byte can replay a
    // stale WAL and silently roll the data back.
    try {
      const legacyDb = new DatabaseSync(
        /* turbopackIgnore: true */ source,
        { readOnly: true },
      );
      legacyDb.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
      legacyDb.close();
      return;
    } catch {
      // Fall through to a plain copy on old SQLite builds.
    }

    try {
      for (const suffix of ["", "-wal", "-shm"]) {
        if (fs.existsSync(/* turbopackIgnore: true */ source + suffix)) {
          fs.copyFileSync(
            /* turbopackIgnore: true */ source + suffix,
            target + suffix,
          );
        }
      }
    } catch {
      // A failed migration must never block the app; keep the old file around.
    }
    return;
  }
}

function defaultDbPath(): string {
  const dir = appDataDir();
  migrateLegacy(dir);
  return path.join(dir, DB_FILE);
}

const DB_PATH =
  process.env.SHIGUANG_DB ??
  process.env.TINGYU_DB ??
  process.env.LUMEN_DB ??
  defaultDbPath();

export function getDbPath(): string {
  return DB_PATH;
}

/** Directory that holds the database and its side files (uploads, backups). */
export function getDataDir(): string {
  return path.dirname(DB_PATH);
}

export function getUploadsDir(accountId?: string): string {
  return accountId
    ? path.join(getDataDir(), "uploads", "accounts", accountId)
    : path.join(getDataDir(), "uploads");
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS pages (
  id          TEXT PRIMARY KEY,
  parent_id   TEXT REFERENCES pages(id) ON DELETE CASCADE,
  title       TEXT NOT NULL DEFAULT '',
  icon        TEXT,
  cover       TEXT,
  cover_y     INTEGER NOT NULL DEFAULT 50,
  position    TEXT NOT NULL,
  pinned      INTEGER NOT NULL DEFAULT 0,
  tags        TEXT NOT NULL DEFAULT '[]',
  locked      INTEGER NOT NULL DEFAULT 0,
  lock_hash   TEXT,
  lock_salt   TEXT,
  lock_hint   TEXT,
  lock_recovery_hash TEXT,
  lock_recovery_salt TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  archived_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_pages_parent ON pages(parent_id, position);

CREATE VIRTUAL TABLE IF NOT EXISTS page_fts USING fts5(
  page_id UNINDEXED,
  title,
  body,
  tokenize = 'trigram'
);

CREATE TABLE IF NOT EXISTS page_docs (
  page_id    TEXT PRIMARY KEY REFERENCES pages(id) ON DELETE CASCADE,
  doc        TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS page_versions (
  id         TEXT PRIMARY KEY,
  page_id    TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  doc        TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_versions_page ON page_versions(page_id, created_at DESC);

CREATE TABLE IF NOT EXISTS page_shares (
  token      TEXT PRIMARY KEY,
  page_id    TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  role       TEXT NOT NULL DEFAULT 'viewer',
  permission TEXT NOT NULL DEFAULT 'viewer',
  expires_at TEXT,
  key_salt   TEXT,
  key_hash   TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS comments (
  id          TEXT PRIMARY KEY,
  page_id     TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  block_id    TEXT,
  anchor_text TEXT,
  body        TEXT NOT NULL,
  resolved_at TEXT,
  created_at  TEXT NOT NULL,
  author_id   TEXT
);
CREATE INDEX IF NOT EXISTS idx_comments_page ON comments(page_id, created_at);

CREATE TABLE IF NOT EXISTS comment_notifications (
  id         TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  page_id    TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  comment_id TEXT NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL DEFAULT 'mention',
  actor_id   TEXT,
  read_at    TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_comment_notifications_account
  ON comment_notifications(account_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_comment_notifications_unique
  ON comment_notifications(comment_id, account_id);

CREATE TABLE IF NOT EXISTS page_links (
  source_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  target_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  PRIMARY KEY (source_id, target_id)
);
CREATE INDEX IF NOT EXISTS idx_links_target ON page_links(target_id);

CREATE TABLE IF NOT EXISTS databases (
  id         TEXT PRIMARY KEY,
  page_id    TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  title      TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_databases_page ON databases(page_id);

CREATE TABLE IF NOT EXISTS database_properties (
  id          TEXT PRIMARY KEY,
  database_id TEXT NOT NULL REFERENCES databases(id) ON DELETE CASCADE,
  name        TEXT NOT NULL DEFAULT '',
  type        TEXT NOT NULL DEFAULT 'text',
  options     TEXT NOT NULL DEFAULT '{}',
  position    INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_database_properties ON database_properties(database_id, position);

CREATE TABLE IF NOT EXISTS database_rows (
  id          TEXT PRIMARY KEY,
  database_id TEXT NOT NULL REFERENCES databases(id) ON DELETE CASCADE,
  data        TEXT NOT NULL DEFAULT '{}',
  position    INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_database_rows ON database_rows(database_id, position);

CREATE TABLE IF NOT EXISTS database_views (
  id          TEXT PRIMARY KEY,
  database_id TEXT NOT NULL REFERENCES databases(id) ON DELETE CASCADE,
  name        TEXT NOT NULL DEFAULT '表格',
  type        TEXT NOT NULL DEFAULT 'table',
  config      TEXT NOT NULL DEFAULT '{}',
  position    INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_database_views ON database_views(database_id, position);

CREATE TABLE IF NOT EXISTS workspaces (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  icon        TEXT,
  description TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL,
  owner_account_id TEXT
);

CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS file_permissions (
  name           TEXT PRIMARY KEY,
  account_id     TEXT,
  allow_download INTEGER NOT NULL DEFAULT 1,
  page_id        TEXT,
  updated_at     TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS workspace_members (
  id           TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  email        TEXT NOT NULL DEFAULT '',
  role         TEXT NOT NULL DEFAULT 'viewer',
  created_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_members_workspace ON workspace_members(workspace_id, created_at);

CREATE TABLE IF NOT EXISTS account_settings (
  account_id TEXT NOT NULL,
  key        TEXT NOT NULL,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (account_id, key)
);

CREATE TABLE IF NOT EXISTS page_permissions (
  page_id    TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  role       TEXT NOT NULL DEFAULT 'viewer',
  created_at TEXT NOT NULL,
  seen_at    TEXT,
  PRIMARY KEY (page_id, account_id)
);

CREATE TABLE IF NOT EXISTS audit_events (
  id         TEXT PRIMARY KEY,
  actor      TEXT NOT NULL,
  action     TEXT NOT NULL,
  target     TEXT NOT NULL DEFAULT '',
  detail     TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_events(created_at DESC);

CREATE TABLE IF NOT EXISTS ai_cache (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS accounts (
  id            TEXT PRIMARY KEY,
  username      TEXT NOT NULL UNIQUE,
  display_name  TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  salt          TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'member',
  created_at    TEXT NOT NULL,
  deletion_requested_at TEXT,
  disabled_at   TEXT,
  access_key_hash TEXT,
  access_key_salt TEXT,
  access_key_hint TEXT,
  access_key_created_at TEXT,
  access_key_last_used_at TEXT,
  username_changed_at TEXT,
  totp_secret TEXT,
  totp_enabled_at TEXT,
  totp_last_step INTEGER
);

CREATE TABLE IF NOT EXISTS account_recovery_codes (
  id          TEXT PRIMARY KEY,
  account_id  TEXT NOT NULL,
  code_hash   TEXT NOT NULL,
  salt        TEXT NOT NULL,
  used_at     TEXT,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_account_attempts (
  id          TEXT PRIMARY KEY,
  username    TEXT NOT NULL,
  failed_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_events (
  id          TEXT PRIMARY KEY,
  account_id  TEXT,
  username    TEXT NOT NULL DEFAULT '',
  method      TEXT NOT NULL DEFAULT 'password',
  success     INTEGER NOT NULL DEFAULT 0,
  ip          TEXT NOT NULL DEFAULT '',
  user_agent  TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS account_requests (
  id            TEXT PRIMARY KEY,
  username      TEXT NOT NULL,
  display_name  TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  salt          TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'pending',
  created_at    TEXT NOT NULL,
  reviewed_at   TEXT,
  reviewed_by   TEXT
);
CREATE INDEX IF NOT EXISTS idx_account_requests_status ON account_requests(status, created_at);

CREATE TABLE IF NOT EXISTS auth_sessions (
  id           TEXT PRIMARY KEY,
  created_at   TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  expires_at   TEXT NOT NULL,
  user_agent   TEXT NOT NULL DEFAULT '',
  ip           TEXT NOT NULL DEFAULT '',
  revoked_at   TEXT
);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires ON auth_sessions(expires_at);

CREATE TABLE IF NOT EXISTS auth_attempts (
  id        TEXT PRIMARY KEY,
  ip        TEXT NOT NULL,
  failed_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_auth_attempts_ip ON auth_attempts(ip, failed_at);

CREATE TABLE IF NOT EXISTS sync_state (
  page_id     TEXT PRIMARY KEY,
  remote_rev  TEXT,
  remote_hash TEXT,
  synced_hash TEXT,
  synced_at   TEXT
);

CREATE TABLE IF NOT EXISTS sync_tombstones (
  page_id    TEXT PRIMARY KEY,
  deleted_at TEXT NOT NULL,
  pushed_at  TEXT
);

CREATE TABLE IF NOT EXISTS notifications (
  id           TEXT PRIMARY KEY,
  page_id      TEXT REFERENCES pages(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  body         TEXT NOT NULL DEFAULT '',
  url          TEXT,
  repeat       TEXT NOT NULL DEFAULT 'none',
  due_at       TEXT NOT NULL,
  delivered_at TEXT,
  read_at      TEXT,
  created_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notifications_due ON notifications(due_at);

CREATE TABLE IF NOT EXISTS inbox_items (
  id         TEXT PRIMARY KEY,
  account_id TEXT,
  content    TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS page_templates (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  icon        TEXT,
  title       TEXT NOT NULL DEFAULT '',
  doc         TEXT NOT NULL,
  workspace_id TEXT,
  created_by   TEXT,
  market_pack_id TEXT,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS market_installs (
  pack_id      TEXT PRIMARY KEY,
  status       TEXT NOT NULL DEFAULT 'enabled',
  version      TEXT NOT NULL DEFAULT '',
  template_ids TEXT NOT NULL DEFAULT '[]',
  installed_by TEXT,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS market_packs (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  icon        TEXT NOT NULL DEFAULT '',
  version     TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  tags        TEXT NOT NULL DEFAULT '[]',
  pages       TEXT NOT NULL DEFAULT '[]',
  created_by  TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
`;

function migrate(db: DatabaseSync): void {
  const accountColumns = db
    .prepare("PRAGMA table_info(accounts)")
    .all() as Array<{ name?: string }>;
  if (!accountColumns.some((column) => column.name === "deletion_requested_at")) {
    db.exec("ALTER TABLE accounts ADD COLUMN deletion_requested_at TEXT");
  }
  if (!accountColumns.some((column) => column.name === "disabled_at")) {
    db.exec("ALTER TABLE accounts ADD COLUMN disabled_at TEXT");
  }
  if (!accountColumns.some((column) => column.name === "access_key_hash")) {
    db.exec("ALTER TABLE accounts ADD COLUMN access_key_hash TEXT");
  }
  if (!accountColumns.some((column) => column.name === "access_key_salt")) {
    db.exec("ALTER TABLE accounts ADD COLUMN access_key_salt TEXT");
  }
  if (!accountColumns.some((column) => column.name === "access_key_hint")) {
    db.exec("ALTER TABLE accounts ADD COLUMN access_key_hint TEXT");
  }
  if (!accountColumns.some((column) => column.name === "access_key_created_at")) {
    db.exec("ALTER TABLE accounts ADD COLUMN access_key_created_at TEXT");
  }
  if (!accountColumns.some((column) => column.name === "access_key_last_used_at")) {
    db.exec("ALTER TABLE accounts ADD COLUMN access_key_last_used_at TEXT");
  }
  if (!accountColumns.some((column) => column.name === "username_changed_at")) {
    db.exec("ALTER TABLE accounts ADD COLUMN username_changed_at TEXT");
  }
  if (!accountColumns.some((column) => column.name === "totp_secret")) {
    db.exec("ALTER TABLE accounts ADD COLUMN totp_secret TEXT");
  }
  if (!accountColumns.some((column) => column.name === "totp_enabled_at")) {
    db.exec("ALTER TABLE accounts ADD COLUMN totp_enabled_at TEXT");
  }
  if (!accountColumns.some((column) => column.name === "totp_last_step")) {
    db.exec("ALTER TABLE accounts ADD COLUMN totp_last_step INTEGER");
  }
  const sessionColumns = db
    .prepare("PRAGMA table_info(auth_sessions)")
    .all() as Array<{ name?: string }>;
  if (!sessionColumns.some((column) => column.name === "account_id")) {
    db.exec("ALTER TABLE auth_sessions ADD COLUMN account_id TEXT");
  }
  const workspaceColumns = db
    .prepare("PRAGMA table_info(workspaces)")
    .all() as Array<{ name?: string }>;
  if (!workspaceColumns.some((column) => column.name === "owner_account_id")) {
    db.exec("ALTER TABLE workspaces ADD COLUMN owner_account_id TEXT");
  }

  const memberColumns = db
    .prepare("PRAGMA table_info(workspace_members)")
    .all() as Array<{ name?: string }>;
  if (!memberColumns.some((column) => column.name === "account_id")) {
    db.exec("ALTER TABLE workspace_members ADD COLUMN account_id TEXT");
  }
  const permissionColumns = db
    .prepare("PRAGMA table_info(page_permissions)")
    .all() as Array<{ name?: string }>;
  if (!permissionColumns.some((column) => column.name === "seen_at")) {
    db.exec("ALTER TABLE page_permissions ADD COLUMN seen_at TEXT");
  }
  const columns = db
    .prepare("PRAGMA table_info(pages)")
    .all() as Array<{ name?: string }>;
  if (!columns.some((column) => column.name === "cover_y")) {
    db.exec("ALTER TABLE pages ADD COLUMN cover_y INTEGER NOT NULL DEFAULT 50");
  }
  if (!columns.some((column) => column.name === "workspace_id")) {
    db.exec("ALTER TABLE pages ADD COLUMN workspace_id TEXT");
  }
  if (!columns.some((column) => column.name === "tags")) {
    db.exec("ALTER TABLE pages ADD COLUMN tags TEXT NOT NULL DEFAULT '[]'");
  }
  if (!columns.some((column) => column.name === "locked")) {
    db.exec("ALTER TABLE pages ADD COLUMN locked INTEGER NOT NULL DEFAULT 0");
  }
  if (!columns.some((column) => column.name === "lock_hash")) {
    db.exec("ALTER TABLE pages ADD COLUMN lock_hash TEXT");
  }
  if (!columns.some((column) => column.name === "lock_salt")) {
    db.exec("ALTER TABLE pages ADD COLUMN lock_salt TEXT");
  }
  if (!columns.some((column) => column.name === "lock_hint")) {
    db.exec("ALTER TABLE pages ADD COLUMN lock_hint TEXT");
  }
  if (!columns.some((column) => column.name === "lock_recovery_hash")) {
    db.exec("ALTER TABLE pages ADD COLUMN lock_recovery_hash TEXT");
  }
  if (!columns.some((column) => column.name === "lock_recovery_salt")) {
    db.exec("ALTER TABLE pages ADD COLUMN lock_recovery_salt TEXT");
  }
  const existing = db
    .prepare("SELECT id FROM workspaces ORDER BY created_at ASC LIMIT 1")
    .get() as { id?: string } | undefined;
  let workspaceId = existing?.id;
  if (!workspaceId) {
    workspaceId = crypto.randomUUID();
    db.prepare(
      "INSERT INTO workspaces (id, name, icon, description, created_at) VALUES (?, ?, ?, ?, ?)",
    ).run(workspaceId, "拾光", null, "", nowIso());
  }
  db.prepare("UPDATE pages SET workspace_id = ? WHERE workspace_id IS NULL").run(
    workspaceId,
  );
  db.exec(
    "CREATE INDEX IF NOT EXISTS idx_pages_workspace_position ON pages(workspace_id, position)",
  );
  const shareColumns = db
    .prepare("PRAGMA table_info(page_shares)")
    .all() as Array<{ name?: string }>;
  if (!shareColumns.some((column) => column.name === "permission")) {
    db.exec(
      "ALTER TABLE page_shares ADD COLUMN permission TEXT NOT NULL DEFAULT 'viewer'",
    );
  }
  if (!shareColumns.some((column) => column.name === "expires_at")) {
    db.exec("ALTER TABLE page_shares ADD COLUMN expires_at TEXT");
  }
  if (!shareColumns.some((column) => column.name === "key_salt")) {
    db.exec("ALTER TABLE page_shares ADD COLUMN key_salt TEXT");
  }
  if (!shareColumns.some((column) => column.name === "key_hash")) {
    db.exec("ALTER TABLE page_shares ADD COLUMN key_hash TEXT");
  }
  const commentColumns = db
    .prepare("PRAGMA table_info(comments)")
    .all() as Array<{ name?: string }>;
  if (!commentColumns.some((column) => column.name === "author_id")) {
    db.exec("ALTER TABLE comments ADD COLUMN author_id TEXT");
  }
  const notificationColumns = db
    .prepare("PRAGMA table_info(notifications)")
    .all() as Array<{ name?: string }>;
  if (!notificationColumns.some((column) => column.name === "account_id")) {
    db.exec("ALTER TABLE notifications ADD COLUMN account_id TEXT");
  }
  if (!notificationColumns.some((column) => column.name === "url")) {
    db.exec("ALTER TABLE notifications ADD COLUMN url TEXT");
  }
  if (!notificationColumns.some((column) => column.name === "repeat")) {
    db.exec(
      "ALTER TABLE notifications ADD COLUMN repeat TEXT NOT NULL DEFAULT 'none'",
    );
  }
  const inboxColumns = db
    .prepare("PRAGMA table_info(inbox_items)")
    .all() as Array<{ name?: string }>;
  if (!inboxColumns.some((column) => column.name === "account_id")) {
    db.exec("ALTER TABLE inbox_items ADD COLUMN account_id TEXT");
    db.exec(
      `UPDATE inbox_items SET account_id = (
        SELECT id FROM accounts WHERE role = 'owner' ORDER BY created_at LIMIT 1
      ) WHERE account_id IS NULL`,
    );
  }
  db.exec(
    "CREATE INDEX IF NOT EXISTS idx_inbox_items_account ON inbox_items(account_id, created_at)",
  );
  const databaseColumns = db
    .prepare("PRAGMA table_info(databases)")
    .all() as Array<{ name?: string }>;
  if (!databaseColumns.some((column) => column.name === "deleted_at")) {
    db.exec("ALTER TABLE databases ADD COLUMN deleted_at TEXT");
  }
  const marketColumns = db
    .prepare("PRAGMA table_info(market_installs)")
    .all() as Array<{ name?: string }>;
  if (!marketColumns.some((column) => column.name === "version")) {
    db.exec("ALTER TABLE market_installs ADD COLUMN version TEXT NOT NULL DEFAULT ''");
  }
  const templateColumns = db
    .prepare("PRAGMA table_info(page_templates)")
    .all() as Array<{ name?: string }>;
  if (!templateColumns.some((column) => column.name === "workspace_id")) {
    db.exec("ALTER TABLE page_templates ADD COLUMN workspace_id TEXT");
  }
  if (!templateColumns.some((column) => column.name === "created_by")) {
    db.exec("ALTER TABLE page_templates ADD COLUMN created_by TEXT");
  }
  if (!templateColumns.some((column) => column.name === "market_pack_id")) {
    db.exec("ALTER TABLE page_templates ADD COLUMN market_pack_id TEXT");
    const installs = db
      .prepare("SELECT pack_id, template_ids, installed_by FROM market_installs")
      .all() as Array<{
      pack_id: string;
      template_ids: string;
      installed_by: string | null;
    }>;
    const update = db.prepare(
      "UPDATE page_templates SET market_pack_id = ?, created_by = ? WHERE id = ? AND market_pack_id IS NULL",
    );
    for (const install of installs) {
      let ids: unknown[] = [];
      try {
        const parsed = JSON.parse(install.template_ids) as unknown;
        if (Array.isArray(parsed)) ids = parsed;
      } catch {
        ids = [];
      }
      for (const id of ids) {
        update.run(install.pack_id, install.installed_by, String(id));
      }
    }
  }
  db.exec(
    "UPDATE pages SET position = substr('00000000' || position, -8) WHERE position NOT GLOB '*[^0-9]*' AND length(position) < 8",
  );
  db.exec(`
    WITH RECURSIVE eff(id, workspace_id) AS (
      SELECT id, workspace_id FROM pages WHERE workspace_id IS NOT NULL
      UNION
      SELECT child.id, eff.workspace_id
      FROM pages child JOIN eff ON child.parent_id = eff.id
      WHERE child.workspace_id IS NULL
    )
    UPDATE pages SET workspace_id = (SELECT workspace_id FROM eff WHERE eff.id = pages.id)
    WHERE workspace_id IS NULL AND id IN (SELECT id FROM eff)
  `);
}

function open(): DatabaseSync {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(SCHEMA);
  migrate(db);
  return db;
}

const globalWithDb = globalThis as unknown as { __lumenDb?: DatabaseSync };

export type BackupRetention = { local: number; remote: number };

export function getBackupsDir(): string {
  return path.join(getDataDir(), "backups", "admin");
}

const BACKUP_NAME = /^shiguang-\d{4}-\d{2}-\d{2}\.db$/;

/** Snapshot the live database with VACUUM INTO (WAL-safe, single file). */
function writeSnapshot(db: DatabaseSync, file: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file)) fs.rmSync(file);
  db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
}

const DEFAULT_RETENTION: BackupRetention = { local: 7, remote: 10 };

function normalizeRetention(value: unknown): BackupRetention {
  const parsed = (value ?? {}) as Partial<BackupRetention>;
  const clamp = (input: unknown, fallback: number) => {
    const number = Number(input);
    return Number.isFinite(number)
      ? Math.min(60, Math.max(1, Math.round(number)))
      : fallback;
  };
  return {
    local: clamp(parsed.local, DEFAULT_RETENTION.local),
    remote: clamp(parsed.remote, DEFAULT_RETENTION.remote),
  };
}

export function readBackupRetention(): BackupRetention {
  try {
    const row = getDb()
      .prepare("SELECT value FROM meta WHERE key = 'backup_retention'")
      .get() as { value?: string } | undefined;
    return row?.value
      ? normalizeRetention(JSON.parse(row.value))
      : { ...DEFAULT_RETENTION };
  } catch {
    return { ...DEFAULT_RETENTION };
  }
}

export function saveBackupRetention(
  patch: Partial<BackupRetention>,
): BackupRetention {
  const next = normalizeRetention({ ...readBackupRetention(), ...patch });
  getDb()
    .prepare(
      "INSERT INTO meta (key, value) VALUES ('backup_retention', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    )
    .run(JSON.stringify(next));
  pruneBackups(getBackupsDir(), next.local);
  return next;
}

export async function readBackupRetentionAsync(): Promise<BackupRetention> {
  const { getAsyncDbAdapter } = await import("./db/client");
  try {
    const row = await getAsyncDbAdapter().get<{ value?: string }>(
      "SELECT value FROM meta WHERE key = 'backup_retention'",
    );
    return row?.value
      ? normalizeRetention(JSON.parse(row.value))
      : { ...DEFAULT_RETENTION };
  } catch {
    return { ...DEFAULT_RETENTION };
  }
}

export async function saveBackupRetentionAsync(
  patch: Partial<BackupRetention>,
): Promise<BackupRetention> {
  const { getAsyncDbAdapter } = await import("./db/client");
  const next = normalizeRetention({
    ...(await readBackupRetentionAsync()),
    ...patch,
  });
  await getAsyncDbAdapter().run(
    "INSERT INTO meta (key, value) VALUES ('backup_retention', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [JSON.stringify(next)],
  );
  pruneBackups(getBackupsDir(), next.local);
  return next;
}

function pruneBackups(dir: string, keep = readBackupRetention().local): void {
  try {
    const names = fs
      .readdirSync(dir)
      .filter((name) => BACKUP_NAME.test(name))
      .sort()
      .reverse();
    for (const extra of names.slice(keep)) {
      fs.rmSync(path.join(dir, extra), { force: true });
    }
  } catch {
    /* pruning is best-effort */
  }
}

export function listBackups(): {
  name: string;
  size: number;
  createdAt: string;
}[] {
  const dir = getBackupsDir();
  try {
    return fs
      .readdirSync(dir)
      .filter((name) => BACKUP_NAME.test(name))
      .map((name) => {
        const stat = fs.statSync(path.join(dir, name));
        return { name, size: stat.size, createdAt: stat.mtime.toISOString() };
      })
      .sort((a, b) => (a.name < b.name ? 1 : -1));
  } catch {
    return [];
  }
}

/** Create today's snapshot; returns false when it already exists (unless forced). */
export function createBackup(force = false): boolean {
  const today = new Date().toISOString().slice(0, 10);
  const file = path.join(getBackupsDir(), `shiguang-${today}.db`);
  if (!force && fs.existsSync(file)) return false;
  try {
    writeSnapshot(getDb(), file);
    pruneBackups(getBackupsDir());
    return true;
  } catch {
    return false;
  }
}

/** Replace the live database with a snapshot; the next getDb() reopens it. */
export function restoreBackup(name: string): boolean {
  if (!BACKUP_NAME.test(name)) return false;
  const source = path.join(getBackupsDir(), name);
  if (!fs.existsSync(source)) return false;

  try {
    writeSnapshot(getDb(), `${DB_PATH}.before-restore`);
    globalWithDb.__lumenDb?.close();
    globalWithDb.__lumenDb = undefined;
    for (const suffix of ["-wal", "-shm"]) {
      fs.rmSync(DB_PATH + suffix, { force: true });
    }
    fs.copyFileSync(source, DB_PATH);
    return true;
  } catch {
    return false;
  }
}

/** One snapshot per day, taken lazily on the first database access. */
function maybeDailyBackup(db: DatabaseSync): void {
  const today = new Date().toISOString().slice(0, 10);
  const file = path.join(getBackupsDir(), `shiguang-${today}.db`);
  if (fs.existsSync(file)) return;
  try {
    writeSnapshot(db, file);
    pruneBackups(getBackupsDir());
  } catch {
    /* never block the app because a backup failed */
  }
}

export function getDb(): DatabaseSync {
  if (!globalWithDb.__lumenDb) {
    const db = open();
    globalWithDb.__lumenDb = db;
    maybeDailyBackup(db);
  }
  return globalWithDb.__lumenDb;
}

export const nowIso = () => new Date().toISOString();
export const newId = () => crypto.randomUUID();

/** SQLite returns ISO strings, Postgres returns Date objects — both become ISO. */
export function normalizeTimestamp(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString();
}

/** Sortable position that always appends at the end of a sibling list. */
export function nextPosition(parentId: string | null): string {
  const db = getDb();
  const row = (
    parentId
      ? db
          .prepare(
            "SELECT position FROM pages WHERE parent_id = ? ORDER BY position DESC LIMIT 1",
          )
          .get(parentId)
      : db
          .prepare(
            "SELECT position FROM pages WHERE parent_id IS NULL ORDER BY position DESC LIMIT 1",
          )
          .get()
  ) as { position: string } | undefined;
  const last = row ? Number.parseInt(row.position, 10) : 0;
  return String(last + 1000).padStart(8, "0");
}
export function checkDatabaseHealth(): {
  ok: boolean;
  integrity: string;
  pages: number;
  latestBackup: { name: string; createdAt: string; size: number } | null;
  backupIntegrity: string | null;
} {
  const db = getDb();
  let integrity = "unknown";
  let pages = 0;
  try {
    const rows = db.prepare("PRAGMA integrity_check").all() as Array<{
      integrity_check?: string;
    }>;
    integrity = rows[0]?.integrity_check ?? "unknown";
    pages = Number(
      (db.prepare("SELECT COUNT(*) AS count FROM pages").get() as {
        count?: number;
      }).count ?? 0,
    );
  } catch (error) {
    return {
      ok: false,
      integrity: (error as Error).message,
      pages: 0,
      latestBackup: null,
      backupIntegrity: null,
    };
  }

  const latest = listBackups()[0] ?? null;
  let backupIntegrity: string | null = null;
  if (latest) {
    try {
      const backup = new DatabaseSync(path.join(getBackupsDir(), latest.name), {
        readOnly: true,
      });
      const rows = backup
        .prepare("PRAGMA integrity_check")
        .all() as Array<{ integrity_check?: string }>;
      backupIntegrity = rows[0]?.integrity_check ?? "unknown";
      backup.close();
    } catch (error) {
      backupIntegrity = (error as Error).message;
    }
  }

  return {
    ok: integrity === "ok" && (backupIntegrity === null || backupIntegrity === "ok"),
    integrity,
    pages,
    latestBackup: latest,
    backupIntegrity,
  };
}