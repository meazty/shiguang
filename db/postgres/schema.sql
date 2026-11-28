-- Gatherlight / 拾光 PostgreSQL schema draft.
-- This is the target schema for A6. The application still runs on SQLite;
-- see POSTGRES_MIGRATION.md for the adapter work required before using this.

CREATE TABLE meta (
  key   text PRIMARY KEY,
  value text NOT NULL
);

CREATE TABLE accounts (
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
  totp_enabled_at timestamptz
);

CREATE TABLE account_recovery_codes (
  id          text PRIMARY KEY,
  account_id  text NOT NULL,
  code_hash   text NOT NULL,
  salt        text NOT NULL,
  used_at     timestamptz,
  created_at  timestamptz NOT NULL
);

CREATE TABLE auth_account_attempts (
  id          text PRIMARY KEY,
  username    text NOT NULL,
  failed_at   timestamptz NOT NULL
);

CREATE TABLE auth_events (
  id          text PRIMARY KEY,
  account_id  text,
  username    text NOT NULL DEFAULT '',
  method      text NOT NULL DEFAULT 'password',
  success     boolean NOT NULL DEFAULT false,
  ip          text NOT NULL DEFAULT '',
  user_agent  text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL
);

CREATE TABLE account_requests (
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
CREATE INDEX idx_account_requests_status ON account_requests(status, created_at);

CREATE TABLE auth_sessions (
  id           text PRIMARY KEY,
  account_id   text REFERENCES accounts(id) ON DELETE CASCADE,
  created_at   timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL,
  expires_at   timestamptz NOT NULL,
  user_agent   text NOT NULL DEFAULT '',
  ip           text NOT NULL DEFAULT '',
  revoked_at   timestamptz
);

CREATE TABLE workspaces (
  id               text PRIMARY KEY,
  name             text NOT NULL,
  icon             text,
  description      text NOT NULL DEFAULT '',
  owner_account_id text REFERENCES accounts(id) ON DELETE SET NULL,
  created_at       timestamptz NOT NULL
);

CREATE TABLE workspace_members (
  id           text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  account_id   text REFERENCES accounts(id) ON DELETE SET NULL,
  name         text NOT NULL,
  email        text NOT NULL DEFAULT '',
  role         text NOT NULL DEFAULT 'viewer'
               CHECK (role IN ('viewer', 'commenter', 'editor', 'manager')),
  created_at   timestamptz NOT NULL
);
CREATE INDEX idx_members_workspace ON workspace_members(workspace_id, created_at);
CREATE INDEX idx_members_account ON workspace_members(account_id);

CREATE TABLE pages (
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
CREATE INDEX idx_pages_parent ON pages(parent_id, position);
CREATE INDEX idx_pages_workspace ON pages(workspace_id, archived_at);

CREATE TABLE page_docs (
  page_id    text PRIMARY KEY REFERENCES pages(id) ON DELETE CASCADE,
  doc        text NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE page_versions (
  id         text PRIMARY KEY,
  page_id    text NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  doc        text NOT NULL,
  created_at timestamptz NOT NULL
);
CREATE INDEX idx_versions_page ON page_versions(page_id, created_at DESC);

-- Full-text search target. The SQLite page_fts virtual table becomes this
-- table plus a GIN index; searchPages() must switch to tsquery/ILIKE.
CREATE TABLE page_search (
  page_id text PRIMARY KEY REFERENCES pages(id) ON DELETE CASCADE,
  title   text NOT NULL DEFAULT '',
  body    text NOT NULL DEFAULT '',
  search_vector tsvector GENERATED ALWAYS AS (
    to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(body, ''))
  ) STORED
);
CREATE INDEX idx_page_search ON page_search USING GIN(search_vector);

CREATE TABLE page_permissions (
  page_id    text NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  role       text NOT NULL DEFAULT 'viewer'
             CHECK (role IN ('viewer', 'commenter', 'editor', 'manager')),
  created_at timestamptz NOT NULL,
  PRIMARY KEY (page_id, account_id)
);

CREATE TABLE page_shares (
  token      text PRIMARY KEY,
  page_id    text NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  role       text NOT NULL DEFAULT 'viewer',
  permission text NOT NULL DEFAULT 'viewer',
  expires_at timestamptz,
  key_salt   text,
  key_hash   text,
  created_at timestamptz NOT NULL
);

CREATE TABLE comments (
  id          text PRIMARY KEY,
  page_id     text NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  block_id    text,
  anchor_text text,
  body        text NOT NULL,
  resolved_at timestamptz,
  created_at  timestamptz NOT NULL
);
CREATE INDEX idx_comments_page ON comments(page_id, created_at);

CREATE TABLE page_links (
  source_id text NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  target_id text NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  PRIMARY KEY (source_id, target_id)
);

CREATE TABLE databases (
  id         text PRIMARY KEY,
  page_id    text NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  title      text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);
CREATE INDEX databases_page_idx ON databases(page_id);

CREATE TABLE database_properties (
  id          text PRIMARY KEY,
  database_id text NOT NULL REFERENCES databases(id) ON DELETE CASCADE,
  name        text NOT NULL DEFAULT '',
  type        text NOT NULL DEFAULT 'text',
  options     jsonb NOT NULL DEFAULT '{}'::jsonb,
  position    integer NOT NULL DEFAULT 0
);
CREATE INDEX database_properties_idx ON database_properties(database_id, position);

CREATE TABLE database_rows (
  id          text PRIMARY KEY,
  database_id text NOT NULL REFERENCES databases(id) ON DELETE CASCADE,
  data        jsonb NOT NULL DEFAULT '{}'::jsonb,
  position    integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL,
  updated_at  timestamptz NOT NULL
);
CREATE INDEX database_rows_idx ON database_rows(database_id, position);

CREATE TABLE database_views (
  id          text PRIMARY KEY,
  database_id text NOT NULL REFERENCES databases(id) ON DELETE CASCADE,
  name        text NOT NULL DEFAULT '表格',
  type        text NOT NULL DEFAULT 'table',
  config      jsonb NOT NULL DEFAULT '{}'::jsonb,
  position    integer NOT NULL DEFAULT 0
);
CREATE INDEX database_views_idx ON database_views(database_id, position);

CREATE TABLE account_settings (
  account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  key        text NOT NULL,
  value      text NOT NULL,
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (account_id, key)
);

CREATE TABLE notifications (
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
CREATE INDEX idx_notifications_due ON notifications(due_at);
CREATE INDEX idx_notifications_account ON notifications(account_id, due_at);

CREATE TABLE inbox_items (
  id         text PRIMARY KEY,
  content    text NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE TABLE page_templates (
  id         text PRIMARY KEY,
  name       text NOT NULL,
  icon       text,
  doc        text NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE TABLE audit_events (
  id         text PRIMARY KEY,
  actor      text NOT NULL,
  action     text NOT NULL,
  target     text NOT NULL DEFAULT '',
  detail     text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL
);
CREATE INDEX idx_audit_created ON audit_events(created_at DESC);

CREATE TABLE ai_cache (
  key        text PRIMARY KEY,
  value      text NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE TABLE auth_attempts (
  id        text PRIMARY KEY,
  ip        text NOT NULL,
  failed_at timestamptz NOT NULL
);
CREATE INDEX idx_auth_attempts_ip ON auth_attempts(ip, failed_at);

CREATE TABLE sync_state (
  page_id    text PRIMARY KEY REFERENCES pages(id) ON DELETE CASCADE,
  remote_rev text,
  synced_at  timestamptz
);

CREATE TABLE sync_tombstones (
  page_id    text PRIMARY KEY,
  remote_rev text,
  deleted_at timestamptz NOT NULL
);
