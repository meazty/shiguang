import crypto from "node:crypto";
import { getDb, newId, nowIso } from "./db";
import { sessionIdFromToken, verifySession } from "./auth";
import { createWorkspace } from "./workspaces";
import { addMember } from "./members";

export type Account = {
  id: string;
  username: string;
  displayName: string;
  role: "owner" | "member";
  createdAt: string;
};

type Row = Record<string, unknown>;

function asAccount(row: Row): Account {
  return {
    id: String(row.id),
    username: String(row.username),
    displayName: String(row.display_name ?? ""),
    role: String(row.role) === "owner" ? "owner" : "member",
    createdAt: String(row.created_at),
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

export function verifyAccount(
  username: string,
  password: string,
): Account | null {
  const row = getDb()
    .prepare("SELECT * FROM accounts WHERE lower(username) = lower(?)")
    .get(username.trim()) as
    | (Row & { password_hash?: string; salt?: string })
    | undefined;
  if (!row?.password_hash || !row.salt) return null;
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
  if (existing) return asAccount(existing);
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
  return getAccount(id)!;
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