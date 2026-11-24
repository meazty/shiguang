import { DatabaseSync } from "node:sqlite";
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

export function getUploadsDir(): string {
  return path.join(getDataDir(), "uploads");
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS pages (
  id          TEXT PRIMARY KEY,
  parent_id   TEXT REFERENCES pages(id) ON DELETE CASCADE,
  title       TEXT NOT NULL DEFAULT '',
  icon        TEXT,
  cover       TEXT,
  position    TEXT NOT NULL,
  pinned      INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  archived_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_pages_parent ON pages(parent_id, position);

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
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS comments (
  id          TEXT PRIMARY KEY,
  page_id     TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  block_id    TEXT,
  anchor_text TEXT,
  body        TEXT NOT NULL,
  resolved_at TEXT,
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_comments_page ON comments(page_id, created_at);

CREATE TABLE IF NOT EXISTS page_links (
  source_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  target_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  PRIMARY KEY (source_id, target_id)
);
CREATE INDEX IF NOT EXISTS idx_links_target ON page_links(target_id);

CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

function open(): DatabaseSync {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(SCHEMA);
  return db;
}

const globalWithDb = globalThis as unknown as { __lumenDb?: DatabaseSync };

export function getDb(): DatabaseSync {
  if (!globalWithDb.__lumenDb) {
    globalWithDb.__lumenDb = open();
  }
  return globalWithDb.__lumenDb;
}

export const nowIso = () => new Date().toISOString();
export const newId = () => crypto.randomUUID();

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
