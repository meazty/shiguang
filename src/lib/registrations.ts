import crypto from "node:crypto";
import { getAsyncDbAdapter } from "@/lib/db/client";

export type RegistrationRequest = {
  id: string;
  username: string;
  displayName: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
};

type Row = {
  id: string;
  username: string;
  display_name: string;
  status: string;
  created_at: string;
};

const USERNAME = /^[a-zA-Z0-9_-]{3,32}$/;

function hash(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 32).toString("hex");
}

function asRequest(row: Row): RegistrationRequest {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    status:
      row.status === "approved" || row.status === "rejected"
        ? row.status
        : "pending",
    createdAt: row.created_at,
  };
}

export async function createRegistrationAsync(input: {
  username: string;
  password: string;
  displayName?: string;
}): Promise<RegistrationRequest> {
  const username = input.username.trim();
  if (!USERNAME.test(username)) {
    throw new Error("用户名需为 3–32 位字母、数字、下划线或短横线");
  }
  if (input.password.length < 6) {
    throw new Error("密码至少 6 位");
  }
  const db = getAsyncDbAdapter();
  const exists = await db.get<{ id: string }>(
    "SELECT id FROM accounts WHERE lower(username) = lower(?)",
    [username],
  );
  if (exists) throw new Error("该用户名已被使用");
  const pending = await db.get<{ id: string }>(
    "SELECT id FROM account_requests WHERE lower(username) = lower(?) AND status = 'pending'",
    [username],
  );
  if (pending) throw new Error("该用户名已有待审核申请");

  const salt = crypto.randomBytes(16).toString("hex");
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  await db.run(
    `INSERT INTO account_requests
      (id, username, display_name, password_hash, salt, status, created_at)
     VALUES (?, ?, ?, ?, ?, 'pending', ?)`,
    [
      id,
      username,
      input.displayName?.trim() || username,
      hash(input.password, salt),
      salt,
      createdAt,
    ],
  );
  return {
    id,
    username,
    displayName: input.displayName?.trim() || username,
    status: "pending",
    createdAt,
  };
}

export async function listRegistrationsAsync(): Promise<RegistrationRequest[]> {
  const rows = await getAsyncDbAdapter().all<Row>(
    "SELECT * FROM account_requests WHERE status = 'pending' ORDER BY created_at ASC",
  );
  return rows.map(asRequest);
}

export async function reviewRegistrationAsync(input: {
  id: string;
  action: "approve" | "reject";
  reviewerId: string;
}): Promise<RegistrationRequest> {
  const db = getAsyncDbAdapter();
  const request = await db.get<
    Row & { password_hash: string; salt: string; display_name: string }
  >("SELECT * FROM account_requests WHERE id = ? AND status = 'pending'", [
    input.id,
  ]);
  if (!request) throw new Error("申请不存在或已处理");

  if (input.action === "approve") {
    const exists = await db.get<{ id: string }>(
      "SELECT id FROM accounts WHERE lower(username) = lower(?)",
      [request.username],
    );
    if (exists) throw new Error("用户名已被使用，无法通过");
    await db.run(
      `INSERT INTO accounts
        (id, username, display_name, password_hash, salt, role, created_at)
       VALUES (?, ?, ?, ?, ?, 'member', ?)`,
      [
        crypto.randomUUID(),
        request.username,
        request.display_name || request.username,
        request.password_hash,
        request.salt,
        new Date().toISOString(),
      ],
    );
  }

  const status = input.action === "approve" ? "approved" : "rejected";
  await db.run(
    "UPDATE account_requests SET status = ?, reviewed_at = ?, reviewed_by = ? WHERE id = ?",
    [status, new Date().toISOString(), input.reviewerId, input.id],
  );
  return { ...asRequest({ ...request, status }), status };
}
