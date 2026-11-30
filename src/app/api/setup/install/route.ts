import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { Pool } from "pg";
import { createAccount, resetOwnerPassword } from "@/lib/accounts";
import { newId, nowIso } from "@/lib/db";
import { readAuth, saveAuth } from "@/lib/auth";
import { databaseProvider, writeInstallConfig } from "@/lib/database-config";
import { hasInstallConfig, hasOwnerAccount } from "@/lib/install-status";

export const dynamic = "force-dynamic";

function ownerPassword(password: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString("hex");
  return {
    salt,
    hash: crypto.scryptSync(password, salt, 32).toString("hex"),
  };
}

async function installPostgres(
  url: string,
  username: string,
  password: string,
  displayName: string,
): Promise<void> {
  const schemaPath = path.join(process.cwd(), "db", "postgres", "schema.sql");
  if (!fs.existsSync(schemaPath)) {
    throw new Error("安装包缺少 PostgreSQL schema，请重新安装。");
  }
  const schema = fs.readFileSync(schemaPath, "utf8");
  const pool = new Pool({
    connectionString: url,
    connectionTimeoutMillis: 10_000,
    max: 1,
  });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT 1");
    await client.query(schema);
    const { hash, salt } = ownerPassword(password);
    const id = newId();
    const now = nowIso();
    const workspaceId = newId();
    const auth = readAuth();
    await client.query(
      `INSERT INTO accounts
        (id, username, display_name, password_hash, salt, role, created_at)
       VALUES ($1, $2, $3, $4, $5, 'owner', $6)`,
      [id, username, displayName || username, hash, salt, now],
    );
    await client.query(
      `INSERT INTO workspaces
        (id, name, description, owner_account_id, created_at)
       VALUES ($1, $2, '', $3, $4)`,
      [workspaceId, "我的空间", id, now],
    );
    await client.query(
      `INSERT INTO workspace_members
        (id, workspace_id, account_id, name, email, role, created_at)
       VALUES ($1, $2, $3, $4, '', 'manager', $5)`,
      [newId(), workspaceId, id, displayName || username, now],
    );
    await client.query(
      "INSERT INTO meta (key, value) VALUES ('active_workspace', $1) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
      [workspaceId],
    );
    await client.query(
      "INSERT INTO meta (key, value) VALUES ('auth', $1) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
      [
        JSON.stringify({
          enabled: true,
          salt: auth.salt || "",
          hash: auth.hash || "",
          secret: auth.secret || crypto.randomBytes(32).toString("hex"),
        }),
      ],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

export async function POST(request: Request) {
  const ownerExists = hasOwnerAccount();
  if (ownerExists && hasInstallConfig()) {
    return NextResponse.json(
      { error: "拾光已经完成初始化" },
      { status: 409 },
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    provider?: "sqlite" | "postgres";
    databaseUrl?: string;
    username?: string;
    password?: string;
    displayName?: string;
  };
  const username = body.username?.trim() ?? "";
  const password = body.password ?? "";
  if (username.length < 2) {
    return NextResponse.json({ error: "用户名至少 2 个字符" }, { status: 400 });
  }
  if (password.length < 6) {
    return NextResponse.json({ error: "密码至少 6 个字符" }, { status: 400 });
  }

  if (body.provider === "postgres") {
    const url = body.databaseUrl?.trim();
    if (!url) {
      return NextResponse.json(
        { error: "请填写 PostgreSQL 连接串" },
        { status: 400 },
      );
    }
    try {
      await installPostgres(
        url,
        username,
        password,
        body.displayName?.trim() || username,
      );
      writeInstallConfig({
        provider: "postgres",
        databaseUrl: url,
        pgEnabled: true,
      });
      return NextResponse.json({
        ok: true,
        provider: "postgres",
        restartRequired: true,
      });
    } catch (error) {
      return NextResponse.json(
        { error: (error as Error).message || "PostgreSQL 初始化失败" },
        { status: 400 },
      );
    }
  }

  if (body.provider && body.provider !== "sqlite") {
    return NextResponse.json({ error: "未知数据库类型" }, { status: 400 });
  }

  writeInstallConfig({ provider: "sqlite" });
  const currentAuth = readAuth();
  saveAuth({
    ...currentAuth,
    enabled: true,
    secret: currentAuth.secret || crypto.randomBytes(32).toString("hex"),
  });
  const owner = ownerExists
    ? resetOwnerPassword(
        username,
        password,
        body.displayName?.trim() || username,
      )
    : createAccount({
        username,
        password,
        displayName: body.displayName?.trim() || username,
        role: "owner",
      });
  if (!owner) {
    return NextResponse.json(
      { error: "管理员账号初始化失败" },
      { status: 500 },
    );
  }

  return NextResponse.json({
    ok: true,
    provider: databaseProvider(),
    accountId: owner.id,
  });
}
