import crypto from "node:crypto";
import { getDb, newId, nowIso } from "./db";
import { readAuthAsync, sessionIdFromToken, verifySession, verifySessionAsync } from "./auth";
import { getAsyncDbAdapter } from "@/lib/db/client";
import { createWorkspace } from "./workspaces";
import { addMember } from "./members";

export type Account = {
  id: string;
  username: string;
  displayName: string;
  role: "owner" | "member";
  createdAt: string;
  deletionRequestedAt: string | null;
  disabledAt: string | null;
};

type Row = Record<string, unknown>;

function asIso(value: unknown): string | null {
  return value ? new Date(String(value)).toISOString() : null;
}

function asAccount(row: Row): Account {
  return {
    id: String(row.id),
    username: String(row.username),
    displayName: String(row.display_name ?? ""),
    role: String(row.role) === "owner" ? "owner" : "member",
    createdAt: asIso(row.created_at) ?? nowIso(),
    deletionRequestedAt: asIso(row.deletion_requested_at),
    disabledAt: asIso(row.disabled_at),
  };
}

function hash(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 32).toString("hex");
}

export function listAccounts(): Account[] {
  const rows = getDb()
    .prepare("SELECT * FROM accounts ORDER BY created_at ASC")
    .all() as Row[];
  return rows.map(asAccount);
}

export function findAccountByUsername(username: string): Account | null {
  const row = getDb()
    .prepare("SELECT * FROM accounts WHERE lower(username) = lower(?)")
    .get(username.trim()) as Row | undefined;
  return row ? asAccount(row) : null;
}

export function getAccount(id: string): Account | null {
  const row = getDb()
    .prepare("SELECT * FROM accounts WHERE id = ?")
    .get(id) as Row | undefined;
  return row ? asAccount(row) : null;
}

export function createAccount(input: {
  username: string;
  password: string;
  displayName?: string;
  role?: "owner" | "member";
}): Account {
  const salt = crypto.randomBytes(16).toString("hex");
  const id = newId();
  getDb()
    .prepare(
      "INSERT INTO accounts (id, username, display_name, password_hash, salt, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .run(
      id,
      input.username.trim(),
      input.displayName?.trim() ?? input.username.trim(),
      hash(input.password, salt),
      salt,
      input.role === "owner" ? "owner" : "member",
      nowIso(),
    );
  return getAccount(id)!;
}

export function resetOwnerPassword(
  username: string,
  password: string,
  displayName?: string,
): Account | null {
  const owner = getDb()
    .prepare("SELECT * FROM accounts WHERE role = 'owner' LIMIT 1")
    .get() as Row | undefined;
  if (!owner) return null;
  const salt = crypto.randomBytes(16).toString("hex");
  getDb()
    .prepare(
      "UPDATE accounts SET username = ?, display_name = ?, password_hash = ?, salt = ?, disabled_at = NULL WHERE id = ?",
    )
    .run(
      username.trim(),
      displayName?.trim() || username.trim(),
      hash(password, salt),
      salt,
      String(owner.id),
    );
  return getAccount(String(owner.id));
}

export function verifyAccount(
  username: string,
  password: string,
): Account | null {
  const row = getDb()
    .prepare("SELECT * FROM accounts WHERE lower(username) = lower(?)")
    .get(username.trim()) as
    | (Row & { password_hash?: string; salt?: string })
    | undefined;
  if (!row?.password_hash || !row.salt || row.disabled_at) return null;
  const expected = Buffer.from(row.password_hash, "hex");
  const actual = Buffer.from(hash(password, row.salt), "hex");
  if (
    expected.length !== actual.length ||
    !crypto.timingSafeEqual(expected, actual)
  ) {
    return null;
  }
  return asAccount(row);
}

/** Create the owner account from the existing access key, once. */
export function ensureOwnerAccount(): Account {
  const existing = getDb()
    .prepare("SELECT * FROM accounts WHERE role = 'owner' LIMIT 1")
    .get() as Row | undefined;
  if (existing) {
    const account = asAccount(existing);
    bootstrapOwnerSettings(account.id);
    return account;
  }
  const auth = getDb()
    .prepare("SELECT value FROM meta WHERE key = 'auth'")
    .get() as { value?: string } | undefined;
  let hashValue = "";
  let salt = "";
  try {
    const config = JSON.parse(auth?.value ?? "{}") as {
      hash?: string;
      salt?: string;
    };
    hashValue = config.hash ?? "";
    salt = config.salt ?? "";
  } catch {
    /* no auth config */
  }
  const id = newId();
  getDb()
    .prepare(
      "INSERT INTO accounts (id, username, display_name, password_hash, salt, role, created_at) VALUES (?, ?, ?, ?, ?, 'owner', ?)",
    )
    .run(id, "admin", "管理员", hashValue, salt, nowIso());
  const account = getAccount(id)!;
  bootstrapOwnerSettings(account.id);
  return account;
}

function bootstrapOwnerSettings(accountId: string): void {
  try {
    const db = getDb();
    db.prepare(
      "UPDATE workspaces SET owner_account_id = ? WHERE owner_account_id IS NULL",
    ).run(accountId);
    const keys = [
      "ai_config",
      "app_identity",
      "storage",
      "backup_retention",
      "sync_device_id",
      "sync_last_report",
      "active_workspace",
    ];
    const rows = db
      .prepare(
        `SELECT key, value FROM meta WHERE key IN (${keys.map(() => "?").join(",")})`,
      )
      .all(...keys) as Array<{ key: string; value: string }>;
    for (const row of rows) {
      db.prepare(
        "INSERT INTO account_settings (account_id, key, value, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(account_id, key) DO NOTHING",
      ).run(accountId, row.key, row.value, nowIso());
    }
  } catch {
    /* best effort */
  }
}

export function accountForToken(token: string | undefined): Account | null {
  if (!token || !verifySession(token)) return null;
  const id = sessionIdFromToken(token);
  if (!id) return null;
  const row = getDb()
    .prepare("SELECT account_id FROM auth_sessions WHERE id = ?")
    .get(id) as { account_id?: string | null } | undefined;
  if (row?.account_id) return getAccount(row.account_id);
  return ensureOwnerAccount();
}

export function accountForRequest(request: Request): Account | null {
  return accountForToken(
    request.headers
      .get("cookie")
      ?.match(/(?:^|;\s*)sg_session=([^;]+)/)?.[1],
  );
}
export async function getAccountAsync(id: string): Promise<Account | null> {
  const row = await getAsyncDbAdapter().get<Row>(
    "SELECT * FROM accounts WHERE id = ?",
    [id],
  );
  return row ? asAccount(row) : null;
}

export async function accountForTokenAsync(
  token: string | undefined,
): Promise<Account | null> {
  if (!token || !(await verifySessionAsync(token))) return null;
  const id = sessionIdFromToken(token);
  if (!id) return null;
  const row = await getAsyncDbAdapter().get<{ account_id?: string | null }>(
    "SELECT account_id FROM auth_sessions WHERE id = ?",
    [id],
  );
  if (row?.account_id) return getAccountAsync(row.account_id);
  return ensureOwnerAccountAsync();
}

export async function accountForRequestAsync(
  request: Request,
): Promise<Account | null> {
  const token = request.headers
    .get("cookie")
    ?.match(/(?:^|;\s*)sg_session=([^;]+)/)?.[1];
  const account = await accountForTokenAsync(token);
  if (account) return account;
  const config = await readAuthAsync();
  return config.enabled ? null : ensureOwnerAccountAsync();
}
export async function verifyAccountAsync(
  username: string,
  password: string,
): Promise<Account | null> {
  const row = await getAsyncDbAdapter().get<
    Row & { password_hash?: string; salt?: string }
  >("SELECT * FROM accounts WHERE lower(username) = lower(?)", [
    username.trim(),
  ]);
  if (!row?.password_hash || !row.salt || row.disabled_at) return null;
  const expected = Buffer.from(row.password_hash, "hex");
  const actual = Buffer.from(hash(password, row.salt), "hex");
  if (
    expected.length !== actual.length ||
    !crypto.timingSafeEqual(expected, actual)
  ) {
    return null;
  }
  return asAccount(row);
}

async function bootstrapOwnerSettingsAsync(accountId: string): Promise<void> {
  try {
    const db = getAsyncDbAdapter();
    await db.run(
      "UPDATE workspaces SET owner_account_id = ? WHERE owner_account_id IS NULL",
      [accountId],
    );
    const keys = [
      "ai_config",
      "app_identity",
      "storage",
      "backup_retention",
      "sync_device_id",
      "sync_last_report",
      "active_workspace",
    ];
    const rows = await db.all<{ key: string; value: string }>(
      `SELECT key, value FROM meta WHERE key IN (${keys.map(() => "?").join(",")})`,
      keys,
    );
    for (const row of rows) {
      await db.run(
        "INSERT INTO account_settings (account_id, key, value, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(account_id, key) DO NOTHING",
        [accountId, row.key, row.value, nowIso()],
      );
    }
  } catch {
    /* best effort */
  }
}

export async function ensureOwnerAccountAsync(): Promise<Account> {
  const db = getAsyncDbAdapter();
  const existing = await db.get<Row>(
    "SELECT * FROM accounts WHERE role = 'owner' LIMIT 1",
  );
  if (existing) {
    const account = asAccount(existing);
    await bootstrapOwnerSettingsAsync(account.id);
    return account;
  }
  const auth = await db.get<{ value?: string }>(
    "SELECT value FROM meta WHERE key = 'auth'",
  );
  let hashValue = "";
  let salt = "";
  try {
    const config = JSON.parse(auth?.value ?? "{}") as {
      hash?: string;
      salt?: string;
    };
    hashValue = config.hash ?? "";
    salt = config.salt ?? "";
  } catch {
    /* no auth config */
  }
  const id = newId();
  await db.run(
    "INSERT INTO accounts (id, username, display_name, password_hash, salt, role, created_at) VALUES (?, ?, ?, ?, ?, 'owner', ?)",
    [id, "admin", "管理员", hashValue, salt, nowIso()],
  );
  const account = (await getAccountAsync(id))!;
  await bootstrapOwnerSettingsAsync(account.id);
  return account;
}

export async function createAccountAsync(input: {
  username: string;
  password: string;
  displayName?: string;
  role?: "owner" | "member";
}): Promise<Account> {
  const salt = crypto.randomBytes(16).toString("hex");
  const id = newId();
  await getAsyncDbAdapter().run(
    "INSERT INTO accounts (id, username, display_name, password_hash, salt, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [
      id,
      input.username.trim(),
      input.displayName?.trim() ?? input.username.trim(),
      hash(input.password, salt),
      salt,
      input.role === "owner" ? "owner" : "member",
      nowIso(),
    ],
  );
  return (await getAccountAsync(id))!;
}
export async function listAccountsAsync(): Promise<Account[]> {
  const rows = await getAsyncDbAdapter().all<Row>(
    "SELECT * FROM accounts ORDER BY created_at ASC",
  );
  return rows.map(asAccount);
}

export type AccountSuggestion = {
  accountId: string;
  username: string;
  name: string;
};

export async function searchAccountsAsync(
  query: string,
  excludeId: string | null,
  limit = 8,
): Promise<AccountSuggestion[]> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const escape = (value: string) => value.replace(/[\\%_]/g, (c) => `\\${c}`);
  const contains = `%${escape(q)}%`;
  const prefix = `${escape(q)}%`;
  const exclude = excludeId ? " AND id <> ?" : "";
  const params: (string | number)[] = [];
  if (excludeId) params.push(excludeId);
  params.push(contains, contains, prefix, limit);
  return getAsyncDbAdapter().all<AccountSuggestion>(
    `SELECT id AS "accountId", username,
            COALESCE(NULLIF(display_name, ''), username) AS name
     FROM accounts
     WHERE disabled_at IS NULL${exclude}
       AND (lower(username) LIKE ? ESCAPE '\\' OR lower(display_name) LIKE ? ESCAPE '\\')
     ORDER BY CASE WHEN lower(username) LIKE ? ESCAPE '\\' THEN 0 ELSE 1 END,
              lower(username)
     LIMIT ?`,
    params,
  );
}