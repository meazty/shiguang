import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { denyAdminAsync } from "@/lib/permissions";
import { getAsyncDbAdapter } from "@/lib/db/client";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ accountId: string }> };

function hash(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 32).toString("hex");
}

export async function POST(request: Request, { params }: Params) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const { accountId } = await params;
  const body = (await request.json().catch(() => ({}))) as {
    password?: string;
  };
  if (!body.password || body.password.length < 6) {
    return NextResponse.json({ error: "新密码至少 6 位" }, { status: 400 });
  }
  const db = getAsyncDbAdapter();
  const account = await db.get<{ role?: string }>(
    "SELECT role FROM accounts WHERE id = ?",
    [accountId],
  );
  if (!account) {
    return NextResponse.json({ error: "账号不存在" }, { status: 404 });
  }
  if (account.role === "owner") {
    return NextResponse.json(
      { error: "管理员请在账号安全中修改自己的密码" },
      { status: 400 },
    );
  }
  const salt = crypto.randomBytes(16).toString("hex");
  await db.run(
    "UPDATE accounts SET password_hash = ?, salt = ?, disabled_at = NULL WHERE id = ?",
    [hash(body.password, salt), salt, accountId],
  );
  await db.run("DELETE FROM auth_sessions WHERE account_id = ?", [accountId]);
  return NextResponse.json({ ok: true });
}
