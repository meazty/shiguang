import { NextResponse } from "next/server";
import { denyAdminAsync } from "@/lib/permissions";
import { getAsyncDbAdapter } from "@/lib/db/client";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ accountId: string }> };

export async function DELETE(request: Request, { params }: Params) {
  const denied = await denyAdminAsync(request);
  if (denied) return denied;
  const { accountId } = await params;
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
      { error: "请在账号安全中管理自己的登录设备" },
      { status: 400 },
    );
  }
  await db.run("DELETE FROM auth_sessions WHERE account_id = ?", [accountId]);
  return NextResponse.json({ ok: true });
}
