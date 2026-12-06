-- Gatherlight / 拾光 PostgreSQL schema.
-- Idempotent baseline: safe to run on an empty database and on an existing one.
-- Incremental changes live in src/lib/db/postgres-migrate.ts.

CREATE TABLE IF NOT EXISTS meta (
  key   text PRIMARY KEY,
  value text NOT NULL
);

CREATE TABLE IF NOT EXISTS file_permissions (
  name           text PRIMARY KEY,
  account_id     text,
  allow_download boolean NOT NULL DEFAULT true,
  page_id        text,
  updated_at     timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS accounts (
  id            text PRIMARY KEY,
  username      text NOT NULL UNIQUE,
  display_name  text NOT NULL DEFAULT '',
  password_hash text NOT NULL,
  salt          text NOT NULL,
  role          text NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  created_at    timestamptz NOT NULL,
  deletion_requested_at timestamptz,
  disabled_at   timestamptz,
  access_key_hash text,
  access_key_salt text,
  access_key_hint text,
  access_key_created_at timestamptz,
  access_key_last_used_at timestamptz,
  username_changed_at timestamptz,
  totp_secret text,
  totp_enabled_at timestamptz,
  totp_last_step bigint
);

CREATE TABLE IF NOT EXISTS account_recovery_codes (
  id          text PRIMARY KEY,
  account_id  text NOT NULL,
  code_hash   text NOT NULL,
  salt        text NOT NULL,
  used_at     timestamptz,
  created_at  timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_account_attempts (
  id          text PRIMARY KEY,
  username    text NOT NULL,
  failed_at   timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_events (
  id          text PRIMARY KEY,
  account_id  text,
  username    text NOT NULL DEFAULT '',
  method      text NOT NULL DEFAULT 'password',
  success     boolean NOT NULL DEFAULT false,
  ip          text NOT NULL DEFAULT '',
  user_agent  text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS account_requests (
  id            text PRIMARY KEY,
  username      text NOT NULL,
  display_name  text NOT NULL DEFAULT '',
  password_hash text NOT NULL,
  salt          text NOT NULL,
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at    timestamptz NOT NULL,
  reviewed_at   timestamptz,
  reviewed_by   text
);
CREATE INDEX IF NOT EXISTS idx_account_requests_status ON account_requests(status, created_at);

CREATE TABLE IF NOT EXISTS auth_sessions (
  id           text PRIMARY KEY,
  account_id   text REFERENCES accounts(id) ON DELETE CASCADE,
  created_at   timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL,
  expires_at   timestamptz NOT NULL,
  user_agent   text NOT NULL DEFAULT '',
  ip           text NOT NULL DEFAULT '',
  revoked_at   timestamptz
);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires ON auth_sessions(expires_at);

CREATE TABLE IF NOT EXISTS workspaces (
  id               text PRIMARY KEY,
  name             text NOT NULL,
  icon             text,
  description      text NOT NULL DEFAULT '',
  owner_account_id text REFERENCES accounts(id) ON DELETE SET NULL,
  created_at       timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS workspace_members (
  id           text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  account_id   text REFERENCES accounts(id) ON DELETE SET NULL,
  name         text NOT NULL,
  email        text NOT NULL DEFAULT '',
  role         text NOT NULL DEFAULT 'viewer'
               CHECK (role IN ('viewer', 'commenter', 'editor', 'manager')),
  created_at   timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_members_workspace ON workspace_members(workspace_id, created_at);
CREATE INDEX IF NOT EXISTS idx_members_account ON workspace_members(account_id);

CREATE TABLE IF NOT EXISTS pages (
  id                 text PRIMARY KEY,
  parent_id          text REFERENCES pages(id) ON DELETE CASCADE,
  workspace_id       text REFERENCES workspaces(id) ON DELETE CASCADE,
  title              text NOT NULL DEFAULT '',
  icon               text,
  cover              text,
  cover_y            integer NOT NULL DEFAULT 50,
  position           text NOT NULL,
  pinned             boolean NOT NULL DEFAULT false,
  tags               jsonb NOT NULL DEFAULT '[]'::jsonb,
  locked             boolean NOT NULL DEFAULT false,
  lock_hash          text,
  lock_salt          text,
  lock_hint          text,
  lock_recovery_hash text,
  lock_recovery_salt text,
  created_at         timestamptz NOT NULL,
  updated_at         timestamptz NOT NULL,
  archived_at        timestamptz
);
CREATE INDEX IF NOT EXISTS idx_pages_parent ON pages(parent_id, position);
CREATE INDEX IF NOT EXISTS idx_pages_workspace ON pages(workspace_id, archived_at);

CREATE TABLE IF NOT EXISTS page_docs (
  page_id    text PRIMARY KEY REFERENCES pages(id) ON DELETE CASCADE,
  doc        text NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS page_versions (
  id         text PRIMARY KEY,
  page_id    text NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  doc        text NOT NULL,
  created_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_versions_page ON page_versions(page_id, created_at DESC);

-- Full-text search target. The SQLite page_fts virtual table becomes this
-- table plus a GIN index; searchPages() must switch to tsquery/ILIKE.
CREATE TABLE IF NOT EXISTS page_search (
  page_id text PRIMARY KEY REFERENCES pages(id) ON DELETE CASCADE,
  title   text NOT NULL DEFAULT '',
  body    text NOT NULL DEFAULT '',
  search_vector tsvector GENERATED ALWAYS AS (
    to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(body, ''))
  ) STORED
);
CREATE INDEX IF NOT EXISTS idx_page_search ON page_search USING GIN(search_vector);

CREATE TABLE IF NOT EXISTS page_permissions (
  page_id    text NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  role       text NOT NULL DEFAULT 'viewer'
             CHECK (role IN ('viewer', 'commenter', 'editor', 'manager')),
  created_at timestamptz NOT NULL,
  seen_at    timestamptz,
  PRIMARY KEY (page_id, account_id)
);

CREATE TABLE IF NOT EXISTS page_shares (
  token      text PRIMARY KEY,
  page_id    text NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  role       text NOT NULL DEFAULT 'viewer',
  permission text NOT NULL DEFAULT 'viewer',
  expires_at timestamptz,
  key_salt   text,
  key_hash   text,
  created_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS comments (
  id          text PRIMARY KEY,
  page_id     text NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  block_id    text,
  anchor_text text,
  body        text NOT NULL,
  resolved_at timestamptz,
  created_at  timestamptz NOT NULL,
  author_id   text
);
CREATE INDEX IF NOT EXISTS idx_comments_page ON comments(page_id, created_at);

CREATE TABLE IF NOT EXISTS comment_notifications (
  id         text PRIMARY KEY,
  account_id text NOT NULL,
  page_id    text NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  comment_id text NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  kind       text NOT NULL DEFAULT 'mention',
  actor_id   text,
  read_at    timestamptz,
  created_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_comment_notifications_account
  ON comment_notifications(account_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_comment_notifications_unique
  ON comment_notifications(comment_id, account_id);

CREATE TABLE IF NOT EXISTS page_links (
  source_id text NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  target_id text NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  PRIMARY KEY (source_id, target_id)
);
CREATE INDEX IF NOT EXISTS idx_links_target ON page_links(target_id);

CREATE TABLE IF NOT EXISTS databases (
  id         text PRIMARY KEY,
  page_id    text NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  title      text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  deleted_at timestamptz
);
CREATE INDEX IF NOT EXISTS databases_page_idx ON databases(page_id);

CREATE TABLE IF NOT EXISTS database_properties (
  id          text PRIMARY KEY,
  database_id text NOT NULL REFERENCES databases(id) ON DELETE CASCADE,
  name        text NOT NULL DEFAULT '',
  type        text NOT NULL DEFAULT 'text',
  options     jsonb NOT NULL DEFAULT '{}'::jsonb,
  position    integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS database_properties_idx ON database_properties(database_id, position);

CREATE TABLE IF NOT EXISTS database_rows (
  id          text PRIMARY KEY,
  database_id text NOT NULL REFERENCES databases(id) ON DELETE CASCADE,
  data        jsonb NOT NULL DEFAULT '{}'::jsonb,
  position    integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL,
  updated_at  timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS database_rows_idx ON database_rows(database_id, position);

CREATE TABLE IF NOT EXISTS database_views (
  id          text PRIMARY KEY,
  database_id text NOT NULL REFERENCES databases(id) ON DELETE CASCADE,
  name        text NOT NULL DEFAULT '表格',
  type        text NOT NULL DEFAULT 'table',
  config      jsonb NOT NULL DEFAULT '{}'::jsonb,
  position    integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS database_views_idx ON database_views(database_id, position);

CREATE TABLE IF NOT EXISTS account_settings (
  account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  key        text NOT NULL,
  value      text NOT NULL,
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (account_id, key)
);

CREATE TABLE IF NOT EXISTS notifications (
  id           text PRIMARY KEY,
  account_id   text REFERENCES accounts(id) ON DELETE CASCADE,
  page_id      text REFERENCES pages(id) ON DELETE CASCADE,
  title        text NOT NULL,
  body         text NOT NULL DEFAULT '',
  url          text,
  repeat       text NOT NULL DEFAULT 'none',
  due_at       timestamptz NOT NULL,
  delivered_at timestamptz,
  read_at      timestamptz,
  created_at   timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notifications_due ON notifications(due_at);
CREATE INDEX IF NOT EXISTS idx_notifications_account ON notifications(account_id, due_at);

CREATE TABLE IF NOT EXISTS inbox_items (
  id         text PRIMARY KEY,
  account_id text,
  content    text NOT NULL,
  created_at timestamptz NOT NULL
);
ALTER TABLE inbox_items ADD COLUMN IF NOT EXISTS account_id text;
UPDATE inbox_items SET account_id = (
  SELECT id FROM accounts WHERE role = 'owner' ORDER BY created_at LIMIT 1
) WHERE account_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_inbox_items_account ON inbox_items(account_id, created_at);

CREATE TABLE IF NOT EXISTS page_templates (
  id          text PRIMARY KEY,
  name        text NOT NULL,
  description text NOT NULL DEFAULT '',
  icon        text,
  title       text NOT NULL DEFAULT '',
  doc         text NOT NULL,
  workspace_id text,
  created_by   text,
  market_pack_id text,
  created_at  timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS market_installs (
  pack_id      text PRIMARY KEY,
  status       text NOT NULL DEFAULT 'enabled',
  version      text NOT NULL DEFAULT '',
  template_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  installed_by text,
  created_at   timestamptz NOT NULL,
  updated_at   timestamptz NOT NULL
);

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

CREATE TABLE IF NOT EXISTS audit_events (
  id         text PRIMARY KEY,
  actor      text NOT NULL,
  action     text NOT NULL,
  target     text NOT NULL DEFAULT '',
  detail     text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_events(created_at DESC);

CREATE TABLE IF NOT EXISTS ai_cache (
  key        text PRIMARY KEY,
  value      text NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_attempts (
  id        text PRIMARY KEY,
  ip        text NOT NULL,
  failed_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_auth_attempts_ip ON auth_attempts(ip, failed_at);

CREATE TABLE IF NOT EXISTS sync_state (
  page_id     text PRIMARY KEY REFERENCES pages(id) ON DELETE CASCADE,
  remote_rev  text,
  remote_hash text,
  synced_hash text,
  synced_at   timestamptz
);

CREATE TABLE IF NOT EXISTS sync_tombstones (
  page_id    text PRIMARY KEY,
  deleted_at timestamptz NOT NULL,
  pushed_at  timestamptz
);
