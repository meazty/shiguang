import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
export const dynamic = "force-dynamic";
type Params = { params: Promise<{ accountId: string }> };
export async function DELETE(_request: Request, { params }: Params) {
  const { accountId } = await params;
  const row = getDb().prepare("SELECT role FROM accounts WHERE id = ?").get(accountId) as { role?: string } | undefined;
  if (!row) return NextResponse.json({ error: "账号不存在" }, { status: 404 });
  if (row.role === "owner") return NextResponse.json({ error: "不能删除管理员账号" }, { status: 400 });
  getDb().prepare("DELETE FROM accounts WHERE id = ?").run(accountId);
  return NextResponse.json({ ok: true });
}
