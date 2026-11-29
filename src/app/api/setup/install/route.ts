import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { createAccount, resetOwnerPassword } from "@/lib/accounts";
import { readAuth, saveAuth } from "@/lib/auth";
import { databaseProvider, writeInstallConfig } from "@/lib/database-config";
import { hasInstallConfig, hasOwnerAccount } from "@/lib/install-status";

export const dynamic = "force-dynamic";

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
  if (body.provider && body.provider !== "sqlite") {
    return NextResponse.json(
      {
        error:
          "当前安装向导仅支持 SQLite 本地数据库。PostgreSQL 请在安装完成后于设置中配置。",
      },
      { status: 400 },
    );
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
