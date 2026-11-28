import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { accountForRequestAsync, verifyAccountAsync } from "@/lib/accounts";
import { getAsyncDbAdapter } from "@/lib/db/client";

export const dynamic = "force-dynamic";

function hash(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 32).toString("hex");
}

export async function POST(request: Request) {
  const account = await accountForRequestAsync(request);
  if (!account) {
    return NextResponse.json({ error: "需要登录" }, { status: 401 });
  }
  const body = (await request.json().catch(() => ({}))) as {
    currentPassword?: string;
    newPassword?: string;
  };
  if (!body.currentPassword || !body.newPassword) {
    return NextResponse.json({ error: "请填写当前密码和新密码" }, { status: 400 });
  }
  if (body.newPassword.length < 6) {
    return NextResponse.json({ error: "新密码至少 6 位" }, { status: 400 });
  }
  const verified = await verifyAccountAsync(account.username, body.currentPassword);
  if (!verified) {
    return NextResponse.json({ error: "当前密码不正确" }, { status: 400 });
  }
  const salt = crypto.randomBytes(16).toString("hex");
  await getAsyncDbAdapter().run(
    "UPDATE accounts SET password_hash = ?, salt = ? WHERE id = ?",
    [hash(body.newPassword, salt), salt, account.id],
  );
  return NextResponse.json({ ok: true });
}
