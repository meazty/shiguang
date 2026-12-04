import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

type Adapter = {
  all<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  get<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
  run(sql: string, params?: unknown[]): Promise<{ changes: number }>;
};

const DAY = 24 * 60 * 60 * 1000;
const now = new Date().toISOString();
let dir = "";
let db: Adapter;

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "shiguang-purge-"));
  process.env.SHIGUANG_DB = path.join(dir, "shiguang.db");
  delete process.env.DATABASE_URL;
  delete process.env.SHIGUANG_DB_PROVIDER;
  delete process.env.SHIGUANG_PG_ENABLE;
  const { getAsyncDbAdapter } = await import("@/lib/db/client");
  db = getAsyncDbAdapter() as unknown as Adapter;

  const account = (id: string, role: string, deletedAt: string | null) =>
    db.run(
      "INSERT INTO accounts (id, username, display_name, password_hash, salt, role, created_at, deletion_requested_at) VALUES (?, ?, ?, 'x', 'x', ?, ?, ?)",
      [id, id, id, role, now, deletedAt],
    );
  await account("owner-1", "owner", null);
  await account("member-1", "member", new Date(Date.now() - 8 * DAY).toISOString());

  const workspace = (id: string, owner: string) =>
    db.run(
      "INSERT INTO workspaces (id, name, description, created_at, owner_account_id) VALUES (?, ?, '', ?, ?)",
      [id, id, now, owner],
    );
  await workspace("ws-owner", "owner-1");
  await workspace("ws-member", "member-1");

  const member = (id: string, workspaceId: string, accountId: string) =>
    db.run(
      "INSERT INTO workspace_members (id, workspace_id, name, email, role, created_at, account_id) VALUES (?, ?, ?, '', 'manager', ?, ?)",
      [id, workspaceId, accountId, now, accountId],
    );
  await member("m-owner", "ws-owner", "owner-1");
  await member("m-owner-shared", "ws-owner", "member-1");
  await member("m-member", "ws-member", "member-1");

  const page = (id: string, workspaceId: string) =>
    db.run(
      "INSERT INTO pages (id, title, position, created_at, updated_at, workspace_id) VALUES (?, ?, '00000000', ?, ?, ?)",
      [id, id, now, now, workspaceId],
    );
  await page("p-owner", "ws-owner");
  await page("p-member", "ws-member");

  await db.run(
    "INSERT INTO page_fts (page_id, title, body) VALUES ('p-member', 'm', 'm')",
  );
  await db.run(
    "INSERT INTO page_fts (page_id, title, body) VALUES ('p-owner', 'o', 'o')",
  );

  const comment = (id: string, author: string) =>
    db.run(
      "INSERT INTO comments (id, page_id, body, created_at, author_id) VALUES (?, 'p-owner', 'c', ?, ?)",
      [id, now, author],
    );
  await comment("c-member", "member-1");
  await comment("c-owner", "owner-1");
  await db.run(
    "INSERT INTO comment_notifications (id, account_id, page_id, comment_id, kind, actor_id, created_at) VALUES ('cn-1', 'owner-1', 'p-owner', 'c-member', 'mention', 'member-1', ?)",
    [now],
  );

  await db.run(
    "INSERT INTO inbox_items (id, account_id, content, created_at) VALUES ('i-1', 'member-1', 'note', ?)",
    [now],
  );
  await db.run(
    "INSERT INTO account_recovery_codes (id, account_id, code_hash, salt, created_at) VALUES ('r-1', 'member-1', 'h', 's', ?)",
    [now],
  );
  await db.run(
    "INSERT INTO auth_sessions (id, created_at, last_seen_at, expires_at, user_agent, ip, account_id) VALUES ('s-1', ?, ?, ?, '', '', 'member-1')",
    [now, now, now],
  );
  await db.run(
    "INSERT INTO file_permissions (name, account_id, allow_download, updated_at) VALUES ('f.bin', 'member-1', 1, ?)",
    [now],
  );
  await db.run(
    "INSERT INTO account_settings (account_id, key, value, updated_at) VALUES ('member-1', 'theme', 'dark', ?)",
    [now],
  );
  await db.run(
    "INSERT INTO notifications (id, title, body, due_at, created_at, account_id) VALUES ('n-1', 't', '', ?, ?, 'member-1')",
    [now, now],
  );
});

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* windows file locks are best effort */
  }
});

describe("account deletion", () => {
  it("purges the account without deleting workspaces owned by others", async () => {
    const { purgeDueAccountsAsync } = await import("@/lib/account-deletion");
    expect(await purgeDueAccountsAsync()).toBe(1);

    const member = await db.get("SELECT id FROM accounts WHERE id = 'member-1'");
    expect(member).toBeNull();
    expect(await db.get("SELECT id FROM accounts WHERE id = 'owner-1'")).not.toBeNull();

    expect(await db.get("SELECT id FROM workspaces WHERE id = 'ws-member'")).toBeNull();
    expect(await db.get("SELECT id FROM workspaces WHERE id = 'ws-owner'")).not.toBeNull();
    expect(await db.get("SELECT id FROM pages WHERE id = 'p-member'")).toBeNull();
    expect(await db.get("SELECT id FROM pages WHERE id = 'p-owner'")).not.toBeNull();

    expect(await db.get("SELECT id FROM workspace_members WHERE id = 'm-member'")).toBeNull();
    expect(await db.get("SELECT id FROM workspace_members WHERE id = 'm-owner-shared'")).toBeNull();
    expect(await db.get("SELECT id FROM workspace_members WHERE id = 'm-owner'")).not.toBeNull();

    expect(await db.get("SELECT id FROM comments WHERE id = 'c-member'")).toBeNull();
    expect(await db.get("SELECT id FROM comments WHERE id = 'c-owner'")).not.toBeNull();
    expect(await db.get("SELECT id FROM comment_notifications WHERE id = 'cn-1'")).toBeNull();

    const fts = await db.all("SELECT page_id FROM page_fts WHERE page_id = 'p-member'");
    expect(fts).toHaveLength(0);

    for (const table of [
      "inbox_items",
      "account_recovery_codes",
      "auth_sessions",
      "file_permissions",
      "account_settings",
      "notifications",
    ]) {
      const rows = await db.all(`SELECT 1 FROM ${table} WHERE account_id = 'member-1'`);
      expect(rows).toHaveLength(0);
    }
  });
});
